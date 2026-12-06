import assert from 'node:assert/strict';
import test from 'node:test';
import { createCoordinator } from '../src/application';
import { command, snapshot } from './helpers';

// The retention regression intentionally inspects private storage: observable retry
// behaviour alone would also pass while retaining a full city for every command.
function cachedResponses(host: ReturnType<typeof createCoordinator>) {
  const storage = host as unknown as {
    sessions: Map<string, { commands: Map<string, { response: Record<string, unknown> }> }>;
  };
  return [...new Set(storage.sessions.values())]
    .flatMap((session) => [...session.commands.values()].map((entry) => entry.response));
}

test('retry retention does not keep a historical city snapshot for each growing command ledger', async () => {
  const host = createCoordinator();
  let state = host.create(42, 'review-compact-cache');
  state = snapshot(await host.execute(command(state, { type: 'start' })));
  const flood = command(state, { type: 'flood', districtId: 'northbank', severity: 2 });
  const first = await host.execute(flood);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  state = first.state;
  const expectedOutcomes = structuredClone(first.outcomes);
  assert.ok(expectedOutcomes.some((outcome) => outcome.status === 'applied'));

  for (let index = 0; index < 25; index++) {
    state = snapshot(await host.execute(command(state, { type: index % 2 ? 'start' : 'pause' })));
  }
  assert.ok(state.commandRecords.length >= 27);
  const retained = cachedResponses(host);
  assert.equal(retained.length, 27);
  for (const entry of retained) {
    assert.equal(Object.hasOwn(entry, 'state'), false, 'A retry must not retain an old full city snapshot.');
    assert.equal(Object.hasOwn(entry, 'commandRecords'), false);
  }

  first.state.resources.length = 0;
  first.outcomes[0].message = 'caller mutation';
  const retry = await host.execute(flood);
  assert.equal(retry.ok, true);
  if (!retry.ok) return;
  assert.deepEqual(retry.state, state, 'Retries return the fresh canonical city, never a cached old one.');
  assert.deepEqual(retry.outcomes, expectedOutcomes, 'Original outcomes remain isolated from caller mutations.');
});

test('compact cached failures preserve error evidence while returning the fresh city', async () => {
  const host = createCoordinator();
  const initial = host.create(42, 'review-error-cache');
  let state = snapshot(await host.execute(command(initial, { type: 'start' })));
  const staleCommand = command(initial, { type: 'pause' });
  const failed = await host.execute(staleCommand);
  assert.equal(failed.ok, false);
  if (failed.ok) return;
  assert.equal(failed.error.code, 'STALE_REVISION');
  const originalError = structuredClone(failed.error);
  failed.error.message = 'caller mutation';
  if (failed.state) failed.state.districts.length = 0;

  state = snapshot(await host.execute(command(state, { type: 'pause' })));
  const retry = await host.execute(staleCommand);
  assert.equal(retry.ok, false);
  if (retry.ok) return;
  assert.deepEqual(retry.error, originalError);
  assert.deepEqual(retry.state, state);
  for (const entry of cachedResponses(host)) assert.equal(Object.hasOwn(entry, 'state'), false);
});

test('queued admission snapshots the validated request before an in-process caller can mutate it', async () => {
  const host = createCoordinator();
  const initial = host.create(42, 'review-command-isolation');
  const admitted = command(initial, { type: 'start' });
  const input: Record<string, unknown> = { ...admitted };
  const pending = host.execute(input);
  input.type = 'flood';
  input.districtId = 'northbank';
  input.severity = 1;

  const result = snapshot(await pending);
  assert.equal(result.status, 'running', 'The originally admitted start command must execute.');
  assert.equal(result.incidents.length, 0, 'Later caller edits must not become a different admitted command.');
  assert.deepEqual(snapshot(await host.execute(admitted)), result);
  const changed = await host.execute(input);
  assert.equal(changed.ok, false);
  if (!changed.ok) assert.equal(changed.error.code, 'DUPLICATE_ID');
  assert.deepEqual(host.get(initial.runId), result);
});
