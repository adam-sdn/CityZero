import assert from 'node:assert/strict';
import test from 'node:test';
import { createCoordinator, type Coordination } from '../src/application';
import { coordinateAgents } from '../src/ai';
import { RUNTIME_AGENT_KINDS } from '../src/contracts';
import { command, domain, snapshot } from './helpers';

test('real coordinator connects a flood, five reports, applied actions, infrastructure and resource outcomes', async () => {
  const host = createCoordinator();
  let state = host.create(42, 'qa-flow');
  state = snapshot(await host.execute(command(state, { type: 'start' })));
  const response = await host.execute(command(state, { type: 'flood', districtId: 'northbank', severity: 2 }));
  state = snapshot(response);
  assert.deepEqual(state.agentReports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  assert.ok(state.incidents.some((incident) => incident.districtId === 'northbank'));
  assert.ok(state.districts.some((district) => district.evacuated > 0));
  assert.ok(state.resources.some((unit) => unit.status === 'deployed'));
  assert.ok(state.events.some((event) => event.type === 'action' && event.actionId));
  if (!response.ok) return;
  assert.deepEqual([...new Set(response.outcomes.filter((outcome) => outcome.status === 'applied').map((outcome) => outcome.agentId))].sort(), [...RUNTIME_AGENT_KINDS].sort());
  assert.deepEqual(host.get(state.runId), state);
});

test('mobility scenario selection refreshes agent advice without applying its proposals', async () => {
  let calls = 0;
  const host = createCoordinator(async (state) => {
    calls += 1;
    const proposal = {
      id: `advice-${state.revision}`,
      runId: state.runId,
      expectedRevision: state.revision,
      agentId: 'transport' as const,
      kind: 'reroute' as const,
      targetId: state.roads[0].id,
      resourceIds: [],
      priority: 2 as const,
      reason: 'Review corridor pressure after the selected scenario.',
      expectedImpact: 'A candidate only; wait for explicit operator coordination.',
    };
    return {
      reports: [{ agentId: 'transport', tick: state.tick, observations: [], dependencies: [], proposals: [proposal], summary: 'Fresh transport advice.' }],
      proposals: [proposal],
      activities: [],
    };
  });
  const initial = host.create(18, 'mobility-advice');
  const response = await host.execute(command(initial, { type: 'set_mobility_scenario', scenarioId: 'university-induction' }));
  const state = snapshot(response);
  assert.equal(calls, 1);
  assert.equal(state.mobility?.scenarioId, 'university-induction');
  assert.equal(state.agentReports.find((report) => report.agentId === 'transport')?.proposals.length, 1);
  assert.equal(state.actionOutcomes.length, 0);
  assert.equal(state.actionRecords.length, 0);
  if (response.ok) assert.equal(response.outcomes.length, 0);
});

test('concurrent same-revision commands serialize, reject stale work and do not poison subsequent commands', async () => {
  const host = createCoordinator();
  const initial = host.create(42, 'qa-concurrency');
  const [start, stale] = await Promise.all([
    host.execute(command(initial, { type: 'start' }, 'qa-start')),
    host.execute(command(initial, { type: 'flood', districtId: 'northbank', severity: 2 }, 'qa-stale-flood')),
  ]);
  assert.equal(start.ok, true);
  assert.equal(stale.ok, false);
  if (stale.ok) return;
  assert.equal(stale.error.code, 'STALE_REVISION');
  const current = host.get(initial.runId)!;
  assert.equal(current.incidents.length, 0);
  const fresh = snapshot(await host.execute(command(current, { type: 'flood', districtId: 'northbank', severity: 2 }, 'qa-fresh-flood')));
  assert.equal(fresh.incidents.length, 1);
});

test('exact command retry returns fresh state and original outcomes without double allocation or rewind', async () => {
  const host = createCoordinator();
  let state = host.create(42, 'qa-retry');
  state = snapshot(await host.execute(command(state, { type: 'start' })));
  const request = command(state, { type: 'flood', districtId: 'northbank', severity: 2 });
  const first = await host.execute(request);
  state = snapshot(first);
  state = snapshot(await host.execute(command(state, { type: 'step', ticks: 1 })));
  const before = structuredClone(state);
  const repeated = await host.execute(request);
  assert.deepEqual(snapshot(repeated), before);
  if (!first.ok || !repeated.ok) return;
  assert.deepEqual(repeated.outcomes, first.outcomes);
  const reused = await host.execute({ ...request, severity: 1 });
  assert.equal(reused.ok, false);
  if (!reused.ok) assert.equal(reused.error.code, 'DUPLICATE_ID');
  assert.deepEqual(host.get(state.runId), before);
});

test('returned snapshots and outcomes cannot mutate internal state or cached retry evidence', async () => {
  const host = createCoordinator();
  const initial = host.create(42, 'qa-isolation');
  initial.districts[0].floodLevel = 100;
  assert.equal(host.get(initial.runId)!.districts[0].floodLevel, 0);
  let state = snapshot(await host.execute(command(host.get(initial.runId)!, { type: 'start' })));
  const request = command(state, { type: 'flood', districtId: 'northbank', severity: 2 });
  const first = await host.execute(request);
  state = snapshot(first);
  const authoritative = host.get(state.runId)!;
  const outcomes = first.ok ? structuredClone(first.outcomes) : [];
  assert.ok(outcomes.length > 0);
  state.districts[0].population = -1;
  state.resources.length = 0;
  if (first.ok) first.outcomes[0].status = 'rejected';
  assert.deepEqual(host.get(authoritative.runId), authoritative);
  const repeated = await host.execute(request);
  assert.equal(repeated.ok, true);
  if (repeated.ok) assert.deepEqual(repeated.outcomes, outcomes);
});

test('reset waits for pending mutation, creates a new generation and isolates all later old-run work', async () => {
  let release!: (value: Coordination) => void;
  let observed!: () => void;
  const entered = new Promise<void>((resolve) => { observed = resolve; });
  const host = createCoordinator(async () => {
    observed();
    return new Promise<Coordination>((resolve) => { release = resolve; });
  });
  let state = host.create(42, 'qa-reset');
  state = snapshot(await host.execute(command(state, { type: 'start' })));
  const flood = host.execute(command(state, { type: 'flood', districtId: 'northbank', severity: 2 }));
  await entered;
  const during = host.get(state.runId)!;
  const resetCommand = command(during, { type: 'reset', seed: 99 });
  const reset = host.execute(resetCommand);
  release({ reports: [], proposals: [], activities: [] });
  await flood;
  const fresh = snapshot(await reset);
  assert.notEqual(fresh.runId, state.runId);
  assert.equal(fresh.seed, 99);
  assert.equal(fresh.status, 'ready');
  assert.equal(fresh.incidents.length, 0);
  assert.equal(fresh.actionOutcomes.length, 0);
  assert.equal(host.get(state.runId), undefined);
  const obsolete = await host.execute(command(during, { type: 'step' }, 'qa-late-old-run'));
  assert.equal(obsolete.ok, false);
  assert.deepEqual(host.get(fresh.runId), fresh);
  assert.deepEqual(snapshot(await host.execute(resetCommand)), fresh, 'An exact reset retry must not create another generation.');
});

test('failed coordination preserves the incident, visibly reports failure and permits a successful later response', async () => {
  let fail = true;
  const host = createCoordinator(async (state) => {
    if (fail) { fail = false; throw new Error('independent coordinator failure'); }
    return coordinateAgents(state);
  });
  let state = host.create(42, 'qa-failed-decisions');
  state = snapshot(await host.execute(command(state, { type: 'start' })));
  state = snapshot(await host.execute(command(state, { type: 'flood', districtId: 'northbank', severity: 2 })));
  assert.equal(state.incidents.length, 1);
  assert.equal(state.actionOutcomes.length, 0);
  assert.ok(state.events.some((event) => /coordination failed/i.test(event.message)));
  const before = domain(state);
  const coordinated = await host.execute(command(state, { type: 'coordinate' }));
  const recovered = snapshot(coordinated);
  assert.ok(recovered.actionOutcomes.some((outcome) => outcome.status === 'applied'));
  assert.notDeepEqual(domain(recovered), before);
});
