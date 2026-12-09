import assert from "node:assert/strict";
import test from "node:test";
import type { ActionProposal, CityState, SimulationCommand } from "../contracts";
import { applyCommand, applyProposals, createCity, refreshMobility } from "./index";

function run(state: CityState, detail: Record<string, unknown>): CityState {
  const result = applyCommand(state, {
    id: `mobility-${state.revision}-${state.commandRecords.length}`,
    runId: state.runId,
    expectedRevision: state.revision,
    ...detail,
  } as SimulationCommand);
  assert.equal(result.error, undefined);
  return result.state;
}

test("mobility scenario is deterministic and keeps pedestrian and vehicle units separate", () => {
  const configure = (runId: string) => run(createCity(74, runId), {
    type: "set_mobility_scenario", scenarioId: "university-induction",
  });
  const first = configure("mobility-replay");
  const replay = configure("mobility-replay");
  assert.deepEqual(first.mobility, replay.mobility);
  assert.deepEqual(first.roads, replay.roads);
  assert.equal(first.mobility?.provenance, "synthetic-scenario-estimate");
  assert.equal(first.mobility?.scenarioId, "university-induction");
  assert.ok(first.mobility?.flows.every((flow) =>
    flow.vehicleCapacityPerTick > 0 && flow.pedestrianCapacityPerTick > 0
      && flow.vehicleDemandPerTick >= 0 && flow.pedestrianDemandPerTick >= 0
      && flow.vehicleCongestion >= 0 && flow.pedestrianCongestion >= 0));
  assert.ok(first.mobility!.flows.some((flow) => flow.pedestrianDemandPerTick > 0));
  assert.ok(first.roads.every((road) => road.load >= 0 && road.load <= road.capacity));
  assert.ok(first.mobility!.flows.every((flow) => flow.vehicleCapacityPerTick === first.roads.find((road) => road.id === flow.roadId)?.capacity));
});

test("event demand follows logical phases and replays from the same seed and commands", () => {
  const initial = run(createCity(21, "timed-event"), {
    type: "set_mobility_scenario", scenarioId: "arena-event",
  });
  const peak = run(initial, { type: "step", ticks: 2 });
  const replayPeak = run(run(createCity(21, "timed-event"), {
    type: "set_mobility_scenario", scenarioId: "arena-event",
  }), { type: "step", ticks: 2 });
  assert.deepEqual(peak.mobility, replayPeak.mobility);
  assert.equal(peak.mobility?.phase, "peak arrival");
  assert.notDeepEqual(peak.mobility?.flows, initial.mobility?.flows);
});

test("Otley Run uses an explicitly assumed phased corridor and returns to baseline when cleared", () => {
  const base = createCity(9, "otley-replay");
  const event = run(base, { type: "set_mobility_scenario", scenarioId: "otley-run" });
  assert.match(event.mobility?.phase ?? "", /arrivals/);
  assert.ok(event.mobility?.flows.some((flow) => flow.pedestrianDemandPerTick > 0));
  const cleared = run(event, { type: "set_mobility_scenario", scenarioId: null });
  assert.equal(cleared.mobility?.scenarioId, null);
  assert.equal(cleared.mobility?.phase, "baseline");
  assert.ok(cleared.mobility?.flows.every((flow) => flow.pedestrianDemandPerTick === 0));
  assert.deepEqual(cleared.roads.map((road) => road.load), base.roads.map((road) => road.load));
});

test("unsupported, malformed and stale mobility commands are rejected without mutation", () => {
  const city = createCity(3, "invalid-mobility");
  const invalid = applyCommand(city, {
    id: "invalid-scenario", runId: city.runId, expectedRevision: city.revision,
    type: "set_mobility_scenario", scenarioId: "festival" as never,
  } as SimulationCommand);
  assert.equal(invalid.error?.code, "INVALID_COMMAND");
  assert.equal(city.mobility?.scenarioId, null);

  const stale = applyCommand(city, {
    id: "stale-scenario", runId: city.runId, expectedRevision: 1,
    type: "set_mobility_scenario", scenarioId: "arena-event",
  });
  assert.equal(stale.error?.code, "STALE_REVISION");
  assert.equal(city.mobility?.scenarioId, null);
});

test("validated transport reroutes persist across the next deterministic tick", () => {
  const original = createCity(12, "reroute-persistence");
  const source = original.roads.find((road) => road.id === "road-01")!;
  const alternate = original.roads.find((road) => road.id === "road-02")!;
  source.load = Math.round(source.capacity * 0.8);
  source.congestion = 80;
  alternate.load = Math.round(alternate.capacity * 0.15);
  alternate.congestion = Math.round(alternate.load / alternate.capacity * 100);
  const sourceFlow = original.mobility!.flows.find((flow) => flow.roadId === source.id)!;
  const alternateFlow = original.mobility!.flows.find((flow) => flow.roadId === alternate.id)!;
  Object.assign(sourceFlow, {
    baselineVehicleDemandPerTick: source.load,
    vehicleDemandPerTick: source.load,
    vehicleServedPerTick: source.load,
    vehicleRoutingAdjustmentPerTick: 0,
  });
  Object.assign(alternateFlow, {
    baselineVehicleDemandPerTick: alternate.load,
    vehicleDemandPerTick: alternate.load,
    vehicleServedPerTick: alternate.load,
    vehicleRoutingAdjustmentPerTick: 0,
  });
  const proposal: ActionProposal = {
    id: "reroute-persistent-test", runId: original.runId, expectedRevision: original.revision,
    agentId: "transport", kind: "reroute", targetId: source.id, resourceIds: [],
    priority: 1, reason: "Reduce peak corridor pressure.",
    expectedImpact: "Redistribute vehicle load onto the connected parallel corridor.",
  };
  const applied = applyProposals(original, [proposal]);
  assert.equal(applied.error, undefined);
  assert.equal(applied.outcomes[0]?.status, "applied");
  const rerouted = applied.state;
  const afterRerouteSource = rerouted.roads.find((road) => road.id === source.id)!;
  const afterRerouteAlternate = rerouted.roads.find((road) => road.id === alternate.id)!;
  assert.ok(afterRerouteSource.load < source.load);
  assert.ok(afterRerouteAlternate.load > alternate.load);
  assert.equal(afterRerouteSource.load + afterRerouteAlternate.load, source.load + alternate.load);

  const ticked = run(rerouted, { type: "step", ticks: 1 });
  const tickedSource = ticked.roads.find((road) => road.id === source.id)!;
  const tickedAlternate = ticked.roads.find((road) => road.id === alternate.id)!;
  assert.ok(tickedSource.load < source.load, "the reduced source load remains below its pre-plan baseline");
  assert.ok(tickedAlternate.load > alternate.load, "the alternate corridor retains the routed load");
  assert.ok(ticked.roads.every((road) => road.load >= 0 && road.load <= road.capacity));
  const persistedSourceFlow = ticked.mobility!.flows.find((flow) => flow.roadId === source.id)!;
  const persistedAlternateFlow = ticked.mobility!.flows.find((flow) => flow.roadId === alternate.id)!;
  assert.ok((persistedSourceFlow.vehicleRoutingAdjustmentPerTick ?? 0) < 0);
  assert.ok((persistedAlternateFlow.vehicleRoutingAdjustmentPerTick ?? 0) > 0);
});

test("reroute rejects a restricted alternate with nominal spare but no usable capacity", () => {
  const city = createCity(37, "restricted-alternate-capacity");
  const source = city.roads.find((road) => road.id === "road-01")!;
  const restrictedAlternate = city.roads.find((road) => road.id === "road-02")!;
  for (const road of city.roads) {
    if (road.id !== source.id && road.id !== restrictedAlternate.id) {
      road.status = "blocked";
      road.load = 0;
    }
  }
  source.status = "open";
  source.load = Math.round(source.capacity * 0.8);
  source.congestion = 80;
  restrictedAlternate.status = "restricted";
  restrictedAlternate.load = Math.ceil(restrictedAlternate.capacity * 0.45);
  restrictedAlternate.congestion = 100;
  assert.ok(restrictedAlternate.load < restrictedAlternate.capacity, "nominal capacity still appears available");
  assert.ok(restrictedAlternate.load >= restrictedAlternate.capacity * 0.45, "restricted effective capacity is exhausted");

  const sourceLoadBefore = source.load;
  const proposal: ActionProposal = {
    id: "reroute-no-restricted-spare", runId: city.runId, expectedRevision: city.revision,
    agentId: "transport", kind: "reroute", targetId: source.id, resourceIds: [],
    priority: 1, reason: "Reduce the loaded corridor.", expectedImpact: "Find an alternate with remaining effective capacity.",
  };
  const result = applyProposals(city, [proposal]);
  assert.equal(result.outcomes[0]?.status, "rejected");
  assert.equal(result.outcomes[0]?.code, "PRECONDITION_FAILED");
  assert.equal(result.state.roads.find((road) => road.id === source.id)?.load, sourceLoadBefore);
});

test("restricted event corridor serves at most 45% capacity while overload remains visible", () => {
  const event = run(createCity(4, "restricted-event-peak"), {
    type: "set_mobility_scenario", scenarioId: "university-induction",
  });
  const road = event.roads.find((item) => item.id === "road-05")!;
  road.status = "restricted";
  event.tick = (event.mobility?.startedAtTick ?? 0) + 2;
  const mobility = refreshMobility(event);
  const flow = mobility.flows.find((item) => item.roadId === road.id)!;
  const effectiveCapacity = road.capacity * 0.45;
  assert.equal(mobility.phase, "peak arrival");
  assert.ok(flow.vehicleDemandPerTick > effectiveCapacity, "peak scenario demand remains above usable restricted capacity");
  assert.ok(road.load <= effectiveCapacity);
  assert.equal(flow.vehicleServedPerTick, road.load);
  assert.ok(flow.vehicleCongestion > 100, "demand pressure remains visible after capacity clamps served flow");
  assert.equal(road.congestion, 100, "served road load reaches but never exceeds its usable capacity");
});
