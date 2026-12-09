import assert from 'node:assert/strict';
import test from 'node:test';
import { RUNTIME_AGENT_KINDS, validateActionProposal, type CityState, type Road } from '../contracts';
import { applyCommand, applyProposals, createCity } from '../simulation';
import { coordinateAgents } from './index';

function cascade(): CityState {
  const state = createCity(42, 'ai-cascade');
  const result = applyCommand(state, { id: 'ai-cascade-start', type: 'cascade', runId: state.runId, expectedRevision: state.revision });
  assert.equal(result.error, undefined);
  return result.state;
}

function corridor(): CityState {
  const state = createCity(42, 'ai-corridor');
  const [from, via, to] = state.districts;
  const road = (id: string, a: string, b: string): Road => ({ id, name: id, fromDistrictId: a, toDistrictId: b, points: [], status: 'open', capacity: 100, load: 20, travelTime: 1, congestion: 0 });
  state.roads = [road('stressed', from.id, to.id), road('via-a', from.id, via.id), road('via-b', via.id, to.id)];
  state.roads[0].status = 'restricted';
  state.roads[0].congestion = 90;
  state.resources = state.resources.filter((unit) => unit.kind !== 'repair_crew');
  return state;
}

test('transport discovers a feasible multi-hop corridor and engine validates its proposal', async () => {
  const state = corridor();
  const before = structuredClone(state);
  const coordination = await coordinateAgents(state);
  const proposal = coordination.proposals.find((value) => value.kind === 'reroute');
  assert.ok(proposal, 'The two-hop spare-capacity corridor must be discoverable without a parallel road.');
  const applied = applyProposals(state, [proposal]);
  assert.equal(applied.outcomes[0].status, 'applied');
  assert.ok(applied.state.roads.find((road) => road.id === 'stressed')!.load < 20);
  assert.ok(applied.state.roads.filter((road) => road.id !== 'stressed').every((road) => road.load > 20));
  assert.deepEqual(state, before);
});

test('transport does not advertise a disconnected or exhausted alternate corridor', async () => {
  for (const failure of ['blocked', 'capacity'] as const) {
    const state = corridor();
    if (failure === 'blocked') state.roads[2].status = 'blocked';
    else state.roads[2].load = state.roads[2].capacity;
    assert.equal((await coordinateAgents(state)).proposals.some((value) => value.kind === 'reroute'), false);
  }
});

test('five policies inspect simultaneous cascade failures deterministically with exclusive resources', async () => {
  const state = cascade();
  const before = structuredClone(state);
  const first = await coordinateAgents(state);
  assert.deepEqual(first, await coordinateAgents(state));
  assert.deepEqual(state, before);
  assert.deepEqual(first.reports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  assert.ok(first.reports.every((report) => report.observations.length > 0 && report.dependencies.length > 0));
  assert.ok(first.proposals.every((proposal) => validateActionProposal(proposal).valid));
  const units = first.proposals.flatMap((proposal) => proposal.resourceIds);
  assert.equal(new Set(units).size, units.length);
  const applied = applyProposals(state, first.proposals);
  assert.ok(applied.outcomes.some((outcome) => outcome.status === 'applied'));
  assert.ok(applied.outcomes.every((outcome) => outcome.status === 'applied'), JSON.stringify(applied.outcomes));
});

test('cascade policies re-observe committed repairs and adapt targets without repeating unavailable allocations', async () => {
  const state = cascade();
  const first = await coordinateAgents(state);
  const energy = first.proposals.filter((proposal) => proposal.kind === 'restore_power');
  assert.equal(energy.length, 1);
  const repaired = applyProposals(state, energy).state;
  const next = await coordinateAgents(repaired);
  assert.ok(next.proposals.every((proposal) => proposal.expectedRevision === repaired.revision));
  assert.ok(next.proposals.every((proposal) => proposal.resourceIds.every((id) => repaired.resources.some((unit) => unit.id === id && unit.status === 'available'))));
  const firstEnergy = first.proposals.find((proposal) => proposal.kind === 'restore_power');
  const nextEnergy = next.proposals.find((proposal) => proposal.kind === 'restore_power');
  assert.ok(firstEnergy && nextEnergy);
  assert.notEqual(nextEnergy.targetId, firstEnergy.targetId, 'Repair the other broken feed after observing the first committed repair.');
  assert.ok(next.reports.every((report) => report.summary.includes('No language model is configured')));
});
