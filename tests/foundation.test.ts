import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActionProposal, SimulationCommand } from '../src/contracts';
import { applyCommand, applyProposals, createCity } from '../src/simulation';
import { coordinateAgents } from '../src/ai';
import { advance, assertInvariants, command, domain, flooded, proposal } from './helpers';

test('critical flooding disables upstream power and degrades an unflooded hospital through its dependency', () => {
  const state = flooded(1);
  const hospital = state.facilities.find((facility) => facility.id === 'hospital-central')!;
  assert.equal(state.facilities.find((facility) => facility.id === 'substation-north')!.status, 'offline');
  assert.equal(state.facilities.find((facility) => facility.id === 'pump-north')!.status, 'offline');
  assert.equal(hospital.health, 100, 'The downstream hospital must not need direct flood damage to lose service.');
  assert.equal(hospital.status, 'degraded');
  assert.equal(state.districts.find((district) => district.id === hospital.districtId)!.floodLevel, 0);
  assert.ok(state.districts.find((district) => district.id === hospital.districtId)!.healthcare < 100);
  assert.equal(state.facilities.find((facility) => facility.id === 'substation-south')!.status, 'operational');
  const affectedRoads = state.roads.filter((road) => road.fromDistrictId === 'northbank' || road.toDistrictId === 'northbank');
  assert.ok(affectedRoads.every((road) => road.status === 'blocked' && road.load === 0));
  assert.ok(state.events.some((event) => event.entityIds.includes(hospital.id) && /upstream/.test(event.message)));
  assertInvariants(state);
});

test('flood propagation crosses one boundary per tick and cannot instantly reach a second-hop district', () => {
  const initial = flooded(2);
  const before = structuredClone(initial);
  const next = advance(initial, { type: 'step', ticks: 1 });
  assert.deepEqual(initial, before);
  for (const id of ['old-town', 'west-end']) assert.ok(next.districts.find((district) => district.id === id)!.floodLevel > 0);
  for (const id of ['east-market', 'southbank', 'civic-centre']) assert.equal(next.districts.find((district) => district.id === id)!.floodLevel, 0);
  const longRun = advance(next, { type: 'step', ticks: 100 });
  assertInvariants(longRun);
  assert.ok(longRun.incidents.length <= longRun.districts.length);
});

test('priority beats input order when two domains compete for the same real repair crew', () => {
  const state = flooded();
  const crew = state.resources.find((unit) => unit.kind === 'repair_crew')!.id;
  const low = proposal(state, { id: 'low-transport', agentId: 'transport', kind: 'clear_road', targetId: 'road-03', resourceIds: [crew], priority: 3 });
  const high = proposal(state, { id: 'high-energy', agentId: 'energy', kind: 'restore_power', targetId: 'substation-north', resourceIds: [crew], priority: 1 });
  const result = applyProposals(state, [low, high]);
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === high.id)!.status, 'applied');
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === low.id)!.code, 'RESOURCE_UNAVAILABLE');
  assert.deepEqual(result, applyProposals(state, [high, low]));
  assert.equal(result.state.resources.find((unit) => unit.id === crew)!.assignedTo, high.id);
  assertInvariants(result.state);
});

test('conflicting evacuation proposals reserve one target and cannot spend two teams on the same batch target', () => {
  const state = flooded();
  const teams = state.resources.filter((unit) => unit.kind === 'response_team');
  const high = proposal(state, { id: 'priority-one', priority: 1, resourceIds: [teams[0].id] });
  const low = proposal(state, { id: 'priority-three', priority: 3, resourceIds: [teams[1].id] });
  const result = applyProposals(state, [low, high]);
  assert.equal(result.outcomes.filter((outcome) => outcome.status === 'applied').length, 1);
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === low.id)!.code, 'CONFLICT');
  assert.equal(result.state.resources.find((unit) => unit.id === teams[1].id)!.status, 'available');
  const retry = applyProposals(result.state, [high]);
  assert.deepEqual(retry.state, result.state);
  assert.deepEqual(retry.outcomes, [result.outcomes.find((outcome) => outcome.actionId === high.id)]);
});

test('untrusted, forbidden, stale and wrong-run proposals never alter domain entities', () => {
  const state = flooded();
  const invalid: unknown[] = [
    { ...proposal(state), agentId: 'invented-agent' },
    { ...proposal(state), priority: 0 },
    { ...proposal(state), resourceIds: ['missing-resource'] },
    { ...proposal(state), expectedRevision: state.revision - 1 },
    { ...proposal(state), runId: 'obsolete-run' },
    { ...proposal(state), agentId: 'energy' },
    { ...proposal(state), resourceIds: ['response-team-1', 'response-team-1'] },
    { ...proposal(state), execute: 'arbitrary-tool' },
  ];
  for (const candidate of invalid) {
    const result = applyProposals(state, [candidate]);
    assert.equal(result.outcomes.length, 1);
    assert.equal(result.outcomes[0].status, 'rejected');
    assert.deepEqual(domain(result.state), domain(state));
  }
});

test('recovery converges after coordinated actions and releases all finite resources', async () => {
  let state = flooded();
  const coordinated = await coordinateAgents(state);
  state = applyProposals(state, coordinated.proposals).state;
  assert.ok(state.resources.some((unit) => unit.status === 'deployed'));
  state = advance(state, { type: 'recover' });
  state = advance(state, { type: 'step', ticks: 15 });
  assert.ok(state.incidents.every((incident) => incident.status === 'resolved'));
  assert.ok(state.districts.every((district) => district.floodLevel === 0 && district.power === 100 && district.water === 100));
  assert.ok(state.facilities.every((facility) => facility.health === 100 && facility.status === 'operational'));
  assert.ok(state.roads.every((road) => road.status === 'open'));
  assert.ok(state.resources.every((unit) => unit.status === 'available'));
  const stable = advance(state, { type: 'step', ticks: 3 });
  assert.ok(stable.facilities.every((facility) => facility.status === 'operational'));
  assertInvariants(stable);
});

test('recorded mixed operator and agent inputs replay exactly without regenerating decisions', async () => {
  type Recorded = { kind: 'command'; input: SimulationCommand } | { kind: 'actions'; input: ActionProposal[] };
  const recording: Recorded[] = [];
  let state = createCity(318, 'qa-replay');
  const send = (input: Parameters<typeof command>[1]) => {
    const value = command(state, input);
    recording.push({ kind: 'command', input: value });
    const result = applyCommand(state, value);
    assert.equal(result.error, undefined);
    state = result.state;
  };
  send({ type: 'start' });
  send({ type: 'flood', districtId: 'northbank', severity: 1 });
  send({ type: 'step', ticks: 3 });
  const decisions = await coordinateAgents(state);
  recording.push({ kind: 'actions', input: structuredClone(decisions.proposals) });
  state = applyProposals(state, decisions.proposals).state;
  send({ type: 'recover' });
  send({ type: 'step', ticks: 10 });
  let replay = createCity(318, 'qa-replay');
  for (const record of JSON.parse(JSON.stringify(recording)) as Recorded[]) {
    replay = record.kind === 'command' ? applyCommand(replay, record.input).state : applyProposals(replay, record.input).state;
  }
  assert.deepEqual(replay, state);
  assertInvariants(replay);
});
