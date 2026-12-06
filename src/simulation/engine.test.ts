import assert from "node:assert/strict";
import test from "node:test";
import type { ActionProposal, CityState, SimulationCommand } from "../contracts";
import { applyCommand, applyProposals, createCity } from "./index";

function command(state: CityState, detail: Record<string, unknown>): CityState {
  const result = applyCommand(state, { id: `command-${state.revision}-${state.commandRecords.length}`, runId: state.runId, expectedRevision: state.revision, ...detail } as SimulationCommand);
  assert.equal(result.error, undefined);
  return result.state;
}

function flood(state: CityState = createCity()): CityState {
  return command(state, { type: "flood", districtId: "northbank", severity: 1 });
}

function action(state: CityState, values: Partial<ActionProposal> = {}): ActionProposal {
  return {
    id: "evacuation-one", runId: state.runId, expectedRevision: state.revision,
    agentId: "emergency", kind: "evacuate", targetId: "northbank",
    resourceIds: ["response-team-1"], priority: 1,
    reason: "Floodwater threatens residents.", expectedImpact: "Move residents to safety.",
    ...values,
  };
}

function domain(state: CityState): unknown {
  return { districts: state.districts, roads: state.roads, facilities: state.facilities, resources: state.resources, incidents: state.incidents, tick: state.tick, status: state.status };
}

function freeze(value: unknown): void {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
}

function invariants(state: CityState): void {
  assert.equal(new Set(state.resources.map((resource) => resource.id)).size, state.resources.length);
  for (const district of state.districts) {
    for (const percent of [district.floodLevel, district.power, district.water, district.healthcare]) assert.ok(Number.isFinite(percent) && percent >= 0 && percent <= 100);
    assert.ok(district.evacuated >= 0 && district.evacuated <= district.population);
  }
  for (const road of state.roads) assert.ok(road.load >= 0 && road.load <= road.capacity);
  for (const facility of state.facilities) {
    assert.ok(facility.health >= 0 && facility.health <= 100);
    assert.ok(facility.load >= 0 && facility.load <= facility.capacity);
    for (const dependency of facility.dependencyIds) assert.ok(state.facilities.some((item) => item.id === dependency));
  }
  for (const resource of state.resources) {
    if (resource.status === "available") {
      assert.equal(resource.assignedTo, null);
      assert.equal(resource.releaseTick, null);
    } else {
      assert.ok(resource.assignedTo);
      assert.ok(resource.releaseTick !== null && resource.releaseTick > state.tick);
    }
  }
}

test("seeded creation is deterministic, has coherent topology and no shared references", () => {
  const first = createCity(19, "same-run");
  const second = createCity(19, "same-run");
  assert.deepEqual(first, second);
  assert.notDeepEqual(first.districts, createCity(20, "same-run").districts);
  assert.equal(first.districts.length, 6);
  assert.equal(first.roads.length, 15);
  assert.equal(first.facilities.filter((facility) => facility.kind === "hospital").length, 2);
  assert.equal(first.facilities.filter((facility) => facility.kind === "substation").length, 2);
  assert.equal(first.facilities.filter((facility) => facility.kind === "pump").length, 2);
  first.districts[0].floodLevel = 99;
  assert.equal(second.districts[0].floodLevel, 0);
  invariants(second);
});

test("start and pause do not advance time; explicit steps do and preserve frozen inputs", () => {
  const original = createCity();
  freeze(original);
  const running = command(original, { type: "start" });
  assert.equal(original.status, "ready");
  assert.equal(running.tick, 0);
  const paused = command(running, { type: "pause" });
  assert.equal(paused.tick, 0);
  const stepped = command(paused, { type: "step", ticks: 3 });
  assert.equal(stepped.tick, 3);
  assert.equal(stepped.status, "paused");
  invariants(stepped);
});

test("critical northbank flooding visibly cascades into roads, electricity, water and healthcare", () => {
  const city = flood();
  assert.equal(city.facilities.find((facility) => facility.id === "substation-north")!.status, "offline");
  assert.equal(city.facilities.find((facility) => facility.id === "pump-north")!.status, "offline");
  assert.equal(city.facilities.find((facility) => facility.id === "hospital-central")!.status, "degraded");
  assert.ok(city.roads.some((road) => road.status === "blocked"));
  const next = command(city, { type: "step" });
  assert.ok(next.districts.find((district) => district.id === "west-end")!.floodLevel > 0);
  assert.ok(next.districts.find((district) => district.id === "old-town")!.floodLevel > 0);
  assert.ok(next.events.some((event) => event.message.includes("spreads into")));
  invariants(command(next, { type: "step", ticks: 100 }));
});

test("recovery contains sources and converges without immediate hidden re-failure", () => {
  let city = command(flood(), { type: "step", ticks: 12 });
  city = command(city, { type: "recover" });
  assert.ok(city.incidents.every((incident) => incident.status !== "active"));
  city = command(city, { type: "step", ticks: 12 });
  assert.ok(city.districts.every((district) => district.floodLevel === 0));
  assert.ok(city.facilities.every((facility) => facility.status === "operational" && facility.health === 100));
  assert.ok(city.roads.every((road) => road.status === "open"));
  const stable = command(city, { type: "step", ticks: 10 });
  assert.ok(stable.incidents.every((incident) => incident.status === "resolved"));
  assert.ok(stable.facilities.every((facility) => facility.status === "operational"));
  invariants(stable);
});

test("multiple valid same-revision proposals apply atomically and resources release after three ticks", () => {
  const city = flood();
  freeze(city);
  const result = applyProposals(city, [
    action(city),
    action(city, { id: "repair-north", agentId: "energy", kind: "restore_power", targetId: "substation-north", resourceIds: ["repair-crew-1"] }),
    action(city, { id: "pump-northbank", agentId: "water", kind: "deploy_pump", resourceIds: ["pump-crew-1"] }),
    action(city, { id: "medical-north", agentId: "healthcare", kind: "dispatch", targetId: "hospital-central", resourceIds: ["ambulance-1"] }),
  ]);
  assert.equal(result.error, undefined);
  assert.ok(result.outcomes.every((outcome) => outcome.status === "applied"));
  assert.equal(result.state.revision, city.revision + 1);
  assert.equal(result.state.resources.filter((resource) => resource.status === "deployed").length, 4);
  assert.equal(city.resources.filter((resource) => resource.status === "deployed").length, 0);
  assert.ok(result.outcomes.every((outcome) => outcome.revision === result.state.revision));
  const released = command(result.state, { type: "step", ticks: 3 });
  assert.ok(released.resources.every((resource) => resource.status === "available"));
  invariants(released);
});

test("priority and deterministic ties decide conflicts regardless of input order", () => {
  const city = flood();
  const low = action(city, { id: "low", priority: 3 });
  const high = action(city, { id: "high", priority: 1, resourceIds: ["response-team-2"] });
  const first = applyProposals(city, [low, high]);
  const second = applyProposals(city, [high, low]);
  assert.deepEqual(first, second);
  assert.equal(first.outcomes.find((outcome) => outcome.actionId === "high")!.status, "applied");
  assert.equal(first.outcomes.find((outcome) => outcome.actionId === "low")!.code, "CONFLICT");
  assert.equal(first.state.districts[0].evacuated, 500);
  assert.equal(first.state.resources.filter((resource) => resource.status === "deployed").length, 1);
});

test("a unit cannot be allocated twice to different targets in the same batch", () => {
  const city = command(flood(), { type: "step" });
  const result = applyProposals(city, [
    action(city, { id: "first" }),
    action(city, { id: "second", targetId: "west-end", priority: 2 }),
  ]);
  assert.equal(result.outcomes[0].status, "applied");
  assert.equal(result.outcomes[1].code, "RESOURCE_UNAVAILABLE");
  assert.equal(result.state.resources.filter((resource) => resource.status === "deployed").length, 1);
});

test("stale, wrong-run, incapable, wrong-resource and malformed actions never mutate domain state", () => {
  const city = flood();
  const cases: unknown[] = [
    action(city, { expectedRevision: city.revision - 1 }),
    action(city, { runId: "obsolete-run" }),
    action(city, { agentId: "water" }),
    action(city, { resourceIds: ["ambulance-1"] }),
    action(city, { resourceIds: ["response-team-1", "response-team-1"] }),
    { ...action(city), unapprovedTool: "execute" },
    null,
  ];
  for (const candidate of cases) {
    const result = applyProposals(city, [candidate]);
    assert.equal(result.outcomes[0].status, "rejected");
    assert.deepEqual(domain(result.state), domain(city));
  }
});

test("proposal retries are idempotent and changed content cannot reuse an identity", () => {
  const city = flood();
  const proposal = action(city);
  const first = applyProposals(city, [proposal]);
  const retry = applyProposals(first.state, [proposal]);
  assert.strictEqual(retry.state, first.state);
  assert.deepEqual(retry.outcomes, first.outcomes);
  const changed = applyProposals(first.state, [{ ...proposal, resourceIds: ["response-team-2"] }]);
  assert.equal(changed.outcomes[0].code, "DUPLICATE_ID");
  assert.deepEqual(domain(changed.state), domain(first.state));
});

test("operator command retries are idempotent; invalid contexts return the exact original state", () => {
  const city = createCity();
  const input: SimulationCommand = { id: "start-once", runId: city.runId, expectedRevision: city.revision, type: "start" };
  const first = applyCommand(city, input);
  assert.strictEqual(applyCommand(first.state, input).state, first.state);
  for (const invalid of [
    { ...input, id: "stale" },
    { ...input, id: "other-run", runId: "other-run" },
    { ...input, type: "pause" },
    { ...input, id: "huge-step", expectedRevision: first.state.revision, type: "step", ticks: 101 },
  ]) {
    const rejected = applyCommand(first.state, invalid as SimulationCommand);
    assert.ok(rejected.error);
    assert.strictEqual(rejected.state, first.state);
  }
});

test("reset creates a fresh generation, ignores late old-run actions and is retry-safe", () => {
  const city = flood();
  const input: SimulationCommand = { id: "reset-once", runId: city.runId, expectedRevision: city.revision, type: "reset", seed: 42 };
  const reset = applyCommand(city, input).state;
  assert.notEqual(reset.runId, city.runId);
  assert.equal(reset.revision, 0);
  assert.equal(reset.tick, 0);
  assert.equal(reset.incidents.length, 0);
  assert.strictEqual(applyCommand(reset, input).state, reset);
  const late = applyProposals(reset, [action(city)]);
  assert.equal(late.outcomes[0].code, "WRONG_RUN");
  assert.deepEqual(domain(late.state), domain(reset));
});

test("recorded commands and actions deterministically replay", () => {
  function run(): CityState {
    let city = flood(createCity(77, "replay"));
    city = applyProposals(city, [action(city)]).state;
    city = command(city, { type: "step", ticks: 5 });
    city = command(city, { type: "recover" });
    return command(city, { type: "step", ticks: 10 });
  }
  assert.deepEqual(run(), run());
});

test("traffic rerouting uses a connected alternate corridor and rejects disconnected spare capacity", () => {
  const city = createCity();
  city.roads[0].status = "restricted";
  city.roads[0].congestion = 90;
  city.roads[0].load = city.roads[0].capacity * 0.8;
  const proposal = action(city, { id: "traffic-route", agentId: "transport", kind: "reroute", targetId: city.roads[0].id, resourceIds: [] });
  const routed = applyProposals(city, [proposal]);
  assert.equal(routed.outcomes[0].status, "applied");
  assert.ok(routed.state.roads[0].load < city.roads[0].load);
  assert.ok(routed.outcomes[0].message.includes("via"));
  invariants(routed.state);

  const disconnected = structuredClone(city);
  for (const road of disconnected.roads) road.status = "blocked";
  disconnected.roads[0].status = "restricted";
  disconnected.roads[14].status = "open";
  const rejected = applyProposals(disconnected, [proposal]);
  assert.equal(rejected.outcomes[0].code, "PRECONDITION_FAILED");
  assert.deepEqual(domain(rejected.state), domain(disconnected));
});

test("an explicit flood can reopen a contained district without a conflicting old recovery transition", () => {
  let city = command(flood(), { type: "recover" });
  city = command(city, { type: "flood", districtId: "northbank", severity: 1 });
  const level = city.districts[0].floodLevel;
  const next = command(city, { type: "step" });
  assert.ok(next.districts[0].floodLevel > level);
  assert.equal(next.incidents.filter((incident) => incident.districtId === "northbank" && incident.status === "active").length, 1);
});

test("numeric event identities continue after an application-owned failure event", () => {
  const started = command(createCity(), { type: "start" });
  started.events.push({ id: "coordination-failed-1", tick: 0, type: "system", severity: "warning", message: "Injected application failure.", entityIds: [] });
  const paused = command(started, { type: "pause" });
  const ids = paused.events.map((event) => event.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(paused.events.at(-1)!.id, "event-2");
  assert.equal(paused.events.find((event) => event.id === "event-1")!.message.startsWith("Simulation running"), true);
});

test("a new flood wave can reach historically resolved neighbours", () => {
  let city = command(flood(), { type: "step" });
  const firstWave = city.incidents.find((incident) => incident.districtId === "northbank")!.waveId;
  assert.ok(firstWave);
  assert.ok(city.incidents.every((incident) => incident.waveId === firstWave));
  city = command(city, { type: "recover" });
  city = command(city, { type: "step", ticks: 10 });
  assert.ok(city.incidents.every((incident) => incident.status === "resolved"));
  city = command(city, { type: "flood", districtId: "northbank", severity: 1 });
  const secondWave = city.incidents.find((incident) => incident.districtId === "northbank" && incident.status === "active")!.waveId;
  assert.notEqual(secondWave, firstWave);
  city = command(city, { type: "step" });
  for (const districtId of ["old-town", "west-end"]) {
    assert.ok(city.districts.find((district) => district.id === districtId)!.floodLevel > 0);
    const occurrences = city.incidents.filter((incident) => incident.districtId === districtId);
    assert.equal(occurrences.filter((incident) => incident.status === "active").length, 1);
    assert.equal(occurrences.find((incident) => incident.status === "active")!.waveId, secondWave);
    assert.ok(occurrences.some((incident) => incident.status === "resolved" && incident.waveId === firstWave));
  }
  invariants(city);
});

test("same-wave containment remains protected, while a new wave can reopen it", () => {
  let city = command(flood(), { type: "step" });
  const firstWave = city.incidents.find((incident) => incident.districtId === "west-end")!.waveId;
  city = applyProposals(city, [action(city, { id: "contain-west", agentId: "water", kind: "deploy_pump", targetId: "west-end", resourceIds: ["pump-crew-1"] })]).state;
  assert.equal(city.incidents.find((incident) => incident.districtId === "west-end")!.status, "contained");
  const sameWave = command(city, { type: "step" });
  assert.equal(sameWave.districts.find((district) => district.id === "west-end")!.floodLevel, 0);
  assert.equal(sameWave.incidents.filter((incident) => incident.districtId === "west-end").length, 1);

  city = command(city, { type: "flood", districtId: "northbank", severity: 1 });
  const secondWave = city.incidents.find((incident) => incident.districtId === "northbank" && incident.status === "active")!.waveId;
  city = command(city, { type: "step" });
  assert.notEqual(secondWave, firstWave);
  assert.ok(city.districts.find((district) => district.id === "west-end")!.floodLevel > 0);
  assert.equal(city.incidents.filter((incident) => incident.districtId === "west-end" && incident.status === "active").length, 1);
  assert.equal(city.incidents.find((incident) => incident.districtId === "west-end" && incident.status === "active")!.waveId, secondWave);
});
