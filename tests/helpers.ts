import assert from 'node:assert/strict';
import type { ActionProposal, CityState, CommandContext, SimulationCommand, SimulationApiResponse } from '../src/contracts';
import { applyCommand, createCity } from '../src/simulation';

export type CommandInput = {
  [Kind in SimulationCommand['type']]: Omit<Extract<SimulationCommand, { type: Kind }>, keyof CommandContext>
}[SimulationCommand['type']];

export function command(state: CityState, input: CommandInput, id = `qa-${state.commandRecords.length}-${input.type}`): SimulationCommand {
  return { ...input, id, runId: state.runId, expectedRevision: state.revision } as SimulationCommand;
}

export function advance(state: CityState, input: CommandInput, id?: string): CityState {
  const result = applyCommand(state, command(state, input, id));
  assert.equal(result.error, undefined, JSON.stringify(result.error));
  return result.state;
}

export function flooded(severity: 1 | 2 | 3 = 2): CityState {
  const running = advance(createCity(42, 'qa-city'), { type: 'start' });
  return advance(running, { type: 'flood', districtId: 'northbank', severity });
}

export function proposal(state: CityState, overrides: Partial<ActionProposal> = {}): ActionProposal {
  return {
    id: 'qa-action', runId: state.runId, expectedRevision: state.revision,
    agentId: 'emergency', kind: 'evacuate', targetId: 'northbank',
    resourceIds: [state.resources.find((unit) => unit.kind === 'response_team')!.id],
    priority: 2, reason: 'Protect residents exposed to the flood.',
    expectedImpact: 'Residents leave the affected district using a finite response team.',
    ...overrides,
  };
}

export function domain(state: CityState) {
  return structuredClone({ districts: state.districts, roads: state.roads,
    facilities: state.facilities, resources: state.resources, incidents: state.incidents });
}

export function snapshot(response: SimulationApiResponse): CityState {
  if (!response.ok) throw new Error(response.error.message);
  return response.state;
}

export function assertInvariants(state: CityState) {
  const percent = (value: number) => assert.ok(Number.isFinite(value) && value >= 0 && value <= 100, `Invalid percentage: ${value}`);
  for (const district of state.districts) {
    [district.floodLevel, district.power, district.water, district.healthcare].forEach(percent);
    assert.ok(district.evacuated >= 0 && district.evacuated <= district.population);
  }
  for (const facility of state.facilities) {
    percent(facility.health);
    assert.ok(facility.load >= 0 && facility.load <= facility.capacity);
    assert.ok(facility.dependencyIds.every((id) => state.facilities.some((upstream) => upstream.id === id)));
  }
  for (const road of state.roads) {
    percent(road.congestion);
    assert.ok(road.load >= 0 && road.load <= road.capacity);
    assert.ok(road.travelTime >= 1);
  }
  for (const unit of state.resources) {
    if (unit.status === 'available') {
      assert.equal(unit.assignedTo, null);
      assert.equal(unit.releaseTick, null);
    } else {
      assert.ok(unit.assignedTo);
      assert.ok(unit.releaseTick !== null && unit.releaseTick > state.tick);
      assert.ok(state.actionRecords.some((record) => record.proposal.id === unit.assignedTo && record.outcome.status === 'applied'));
    }
  }
}
