import assert from "node:assert/strict";
import test from "node:test";
import { createCity } from "../simulation";
import { coordinateAgents, hasAlternateCorridor } from "./index";

test("transport feasibility excludes a restricted alternate whose usable capacity is full", () => {
  const state = createCity(7, "restricted-alternate-test");
  const [target, alternate] = state.roads;
  for (const road of state.roads.slice(1)) road.status = "blocked";
  alternate.status = "restricted";
  alternate.load = alternate.capacity * 0.5;

  assert.equal(hasAlternateCorridor(state, target), false,
    "50% nominal load exceeds the 45% capacity available to restricted traffic");

  alternate.load = alternate.capacity * 0.4;
  assert.equal(hasAlternateCorridor(state, target), true,
    "the same corridor is feasible when its load is below restricted effective capacity");
});

test("transport separates synthetic pedestrian and vehicle estimates and qualifies its reroute", async () => {
  const state = createCity(42, "mobility-ai-test");
  const target = state.roads[0];
  target.load = target.capacity * 0.95;
  target.congestion = 95;
  state.mobility = {
    scenarioId: "university-induction",
    startedAtTick: state.tick,
    assessedAtTick: state.tick,
    phase: "arrival",
    provenance: "synthetic-scenario-estimate",
    flows: state.roads.map((road) => ({
      roadId: road.id,
      baselineVehicleDemandPerTick: road.load,
      vehicleDemandPerTick: road.load,
      vehicleCapacityPerTick: road.capacity,
      vehicleCongestion: road.congestion,
      vehicleServedPerTick: road.load,
      vehicleRoutingAdjustmentPerTick: 0,
      pedestrianDemandPerTick: 120,
      pedestrianCapacityPerTick: 180,
      pedestrianCongestion: 67,
      pedestrianServedPerTick: 120,
      pedestrianUnservedPerTick: 0,
    })),
  };

  const result = await coordinateAgents(state);
  const report = result.reports.find((item) => item.agentId === "transport")!;
  assert.ok(report.observations.some((line) => /synthetic scenario estimate/.test(line)));
  assert.ok(report.observations.some((line) => /Vehicle demand estimate:.*vehicles\/tick/.test(line)));
  assert.ok(report.observations.some((line) => /Pedestrian demand estimate:.*pedestrians\/tick/.test(line)));
  assert.ok(report.observations.some((line) => /not observed live traffic or attendance/.test(line)));

  const reroute = report.proposals.find((proposal) => proposal.kind === "reroute");
  assert.ok(reroute, "the stressed, open corridor has a connected alternate route");
  assert.match(reroute.reason, /corridor-level heuristic for operator review/);
  assert.match(reroute.expectedImpact, /leaves pedestrian flows unchanged/);
  assert.match(reroute.expectedImpact, /review emergency access/);
  assert.doesNotMatch(reroute.expectedImpact, /globally optimal route|live traffic forecast/);
});
