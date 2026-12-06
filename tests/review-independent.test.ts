import assert from 'node:assert/strict';
import test from 'node:test';
import { createCoordinator, type Coordination } from '../src/application';
import { coordinateAgents } from '../src/ai';
import { applyProposals } from '../src/simulation';
import { advance, assertInvariants, command, flooded, proposal, snapshot } from './helpers';

test('independent: failed decision then multiple application commands retain unique causal event identities', async () => {
  let calls = 0;
  const host = createCoordinator(async () => {
    if (++calls % 2) throw new Error('independent alternating failure');
    return { reports: [], proposals: [], activities: [] };
  });
  let city = host.create(52, 'independent-mixed-events');
  city = snapshot(await host.execute(command(city, { type: 'start' })));
  city = snapshot(await host.execute(command(city, { type: 'flood', districtId: 'northbank', severity: 1 })));
  assert.ok(city.events.some((event) => event.id.startsWith('coordination-failed-')));
  for (let index = 0; index < 12; index++) {
    city = snapshot(await host.execute(command(city, { type: 'step', ticks: 1 })));
    const ids = city.events.map((event) => event.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(city.events.some((event) => event.message.includes('T+')));
    assertInvariants(city);
  }
  city = snapshot(await host.execute(command(city, { type: 'pause' })));
  assert.ok(city.events.at(-1)!.message.includes('paused'));
  assert.equal(new Set(city.events.map((event) => event.id)).size, city.events.length);
});

test('independent: application recurrence creates a distinct flood wave with resolved history preserved', async () => {
  const host = createCoordinator(async () => ({ reports: [], proposals: [], activities: [] }));
  let city = host.create(77, 'independent-waves');
  const run = async (input: Parameters<typeof command>[1]) => {
    city = snapshot(await host.execute(command(city, input)));
    return city;
  };
  await run({ type: 'start' });
  await run({ type: 'flood', districtId: 'northbank', severity: 1 });
  await run({ type: 'step' });
  const oldWave = city.incidents.find((incident) => incident.districtId === 'old-town')!.waveId;
  assert.ok(oldWave);
  await run({ type: 'recover' });
  await run({ type: 'step', ticks: 10 });
  assert.ok(city.incidents.every((incident) => incident.status === 'resolved'));
  await run({ type: 'flood', districtId: 'northbank', severity: 1 });
  await run({ type: 'step' });
  for (const id of ['old-town', 'west-end']) {
    const occurrences = city.incidents.filter((incident) => incident.districtId === id);
    const current = occurrences.filter((incident) => incident.status === 'active');
    assert.equal(current.length, 1);
    assert.notEqual(current[0].waveId, oldWave);
    assert.ok(occurrences.some((incident) => incident.status === 'resolved' && incident.waveId === oldWave));
  }
  assertInvariants(city);
});

test('independent: containing a neighbour resists an active old wave but not a later wave before global recovery', () => {
  let city = advance(flooded(1), { type: 'step' });
  const oldWave = city.incidents.find((incident) => incident.districtId === 'old-town')!.waveId;
  city = applyProposals(city, [proposal(city, {
    id: 'independent-contain-old-town', agentId: 'water', kind: 'deploy_pump',
    targetId: 'old-town', resourceIds: ['pump-crew-1'],
  })]).state;
  city = advance(city, { type: 'step', ticks: 4 });
  assert.equal(city.districts.find((district) => district.id === 'old-town')!.floodLevel, 0);
  assert.ok(city.incidents.some((incident) => incident.districtId === 'northbank' && incident.status === 'active'));
  assert.equal(city.incidents.filter((incident) => incident.districtId === 'old-town').length, 1);
  city = advance(city, { type: 'flood', districtId: 'northbank', severity: 1 });
  city = advance(city, { type: 'step' });
  const affected = city.incidents.find((incident) => incident.districtId === 'old-town' && incident.status === 'active');
  assert.ok(affected);
  assert.notEqual(affected.waveId, oldWave);
  assert.ok(city.districts.find((district) => district.id === 'old-town')!.floodLevel > 0);
  assertInvariants(city);
});

test('independent: forbidden capability and invalid target cannot steal the last crew from a valid energy action', async () => {
  const city = flooded();
  city.resources = city.resources.filter((unit) => unit.kind !== 'repair_crew' || unit.id === 'repair-crew-1');
  for (const mutation of [
    { kind: 'restore_power' as const, targetId: 'substation-north', expectedCode: 'INVALID_ACTION' },
    { kind: 'clear_road' as const, targetId: 'nonexistent-road', expectedCode: 'TARGET_UNAVAILABLE' },
  ]) {
    const candidate = proposal(city, { id: `independent-invalid-${mutation.kind}`, agentId: 'transport',
      kind: mutation.kind, targetId: mutation.targetId, resourceIds: ['repair-crew-1'], priority: 1 });
    const coordinated = await coordinateAgents(city, { providers: { transport: () => [candidate] } });
    assert.ok(coordinated.proposals.some((action) => action.agentId === 'energy'));
    const admitted = applyProposals(city, coordinated.proposals);
    assert.equal(admitted.outcomes.find((outcome) => outcome.actionId === candidate.id)!.code, mutation.expectedCode);
    const energy = admitted.outcomes.find((outcome) => outcome.agentId === 'energy')!;
    assert.equal(energy.status, 'applied');
    assert.deepEqual(energy.resourceIds, ['repair-crew-1']);
    const used = admitted.outcomes.filter((outcome) => outcome.status === 'applied').flatMap((outcome) => outcome.resourceIds);
    assert.equal(new Set(used).size, used.length);
    assertInvariants(admitted.state);
  }
});

test('independent: a queued request owns its admitted identity and cached failure remains original across later state changes', async () => {
  let entered!: () => void;
  let release!: (value: Coordination) => void;
  const waiting = new Promise<void>((resolve) => { entered = resolve; });
  const host = createCoordinator(async () => { entered(); return new Promise((resolve) => { release = resolve; }); });
  let city = host.create(42, 'independent-queue-isolation');
  const initial = structuredClone(city);
  city = snapshot(await host.execute(command(city, { type: 'start' })));
  const flood = host.execute(command(city, { type: 'flood', districtId: 'northbank', severity: 2 }));
  await waiting;
  const admitted = command(host.get(city.runId)!, { type: 'pause' }, 'independent-admitted-pause');
  const mutable: Record<string, unknown> = { ...admitted };
  const queued = host.execute(mutable);
  mutable.type = 'reset';
  mutable.seed = 900;
  release({ reports: [], proposals: [], activities: [] });
  await flood;
  city = snapshot(await queued);
  assert.equal(city.status, 'paused');
  assert.equal(city.runId, initial.runId);
  assert.ok(city.incidents.length > 0);
  const stale = command(initial, { type: 'step' }, 'independent-stale');
  const failed = await host.execute(stale);
  assert.equal(failed.ok, false);
  if (failed.ok) return;
  const original = structuredClone(failed.error);
  failed.error.code = 'CALLER_MUTATION';
  failed.error.message = 'caller mutation';
  city = snapshot(await host.execute(command(city, { type: 'step', ticks: 2 })));
  const retry = await host.execute(stale);
  assert.equal(retry.ok, false);
  if (retry.ok) return;
  assert.deepEqual(retry.error, original);
  assert.deepEqual(retry.state, city);
  assert.deepEqual(snapshot(await host.execute(admitted)), city);
});
