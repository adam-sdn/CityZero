import assert from "node:assert/strict";
import test from "node:test";
import type { ActionProposal, CityState, SimulationCommand } from "../contracts";
import { applyCommand, applyProposals, CASCADE_SCENARIO, CASCADE_SOURCES, createCity } from "./index";

function command(state: CityState, detail: Record<string, unknown>): CityState {
  const result = applyCommand(state, {
    id: `cascade-test-${state.revision}-${state.commandRecords.length}`,
    runId: state.runId, expectedRevision: state.revision, ...detail,
  } as SimulationCommand);
  assert.equal(result.error, undefined);
  return result.state;
}

test("cascade atomically exposes two source incidents and both dependent infrastructure failures", () => {
  const original = createCity(42, "cascade-unit");
  const city = command(original, { type: "cascade" });
  assert.equal(original.incidents.length, 0);
  assert.equal(original.facilities.every((facility) => facility.health === 100), true);
  assert.equal(city.revision, original.revision + 1);
  assert.equal(city.tick, original.tick);
  assert.equal(city.scenario.id, CASCADE_SCENARIO.id);
  assert.equal(city.incidents.length, CASCADE_SOURCES.length);
  assert.equal(new Set(city.incidents.map((incident) => incident.waveId)).size, 1);
  assert.ok(city.incidents.every((incident) => incident.status === "active" && incident.severity === 1));
  assert.ok(city.facilities.filter((facility) => facility.kind === "substation").every((facility) => facility.status === "offline"));
  assert.ok(city.facilities.filter((facility) => facility.kind === "pump").every((facility) => facility.status === "offline" && facility.health === 100));
  assert.ok(city.facilities.filter((facility) => facility.kind === "hospital").every((facility) => facility.status === "degraded" && facility.health === 100));
  assert.ok(city.roads.filter((road) => road.status === "blocked").length >= 8);
  assert.ok(city.districts.every((district) => district.power === 0 && district.water === 0 && district.healthcare > 0 && district.healthcare <= 50));
  assert.ok(city.events.some((event) => event.message.startsWith("Cascade Mode:")));
});

test("cascade retry is idempotent; stale and malformed command attempts do not mutate the city", () => {
  const original = createCity(9, "cascade-admission");
  const input: SimulationCommand = { id: "cascade-once", type: "cascade", runId: original.runId, expectedRevision: original.revision };
  const first = applyCommand(original, input);
  assert.equal(first.error, undefined);
  assert.strictEqual(applyCommand(first.state, input).state, first.state);
  const stale = applyCommand(first.state, { ...input, id: "cascade-stale" });
  assert.equal(stale.error?.code, "STALE_REVISION");
  assert.strictEqual(stale.state, first.state);
  const malformed = applyCommand(first.state, { ...input, id: "bad-payload", expectedRevision: first.state.revision, districtId: "unknown" } as SimulationCommand);
  assert.equal(malformed.error?.code, "INVALID_COMMAND");
  assert.strictEqual(malformed.state, first.state);
});

test("cascade fronts propagate from pre-tick sources once and remain deterministically replayable", () => {
  function run(): CityState {
    let city = command(createCity(77, "cascade-replay"), { type: "cascade" });
    city = command(city, { type: "step" });
    assert.equal(city.tick, 1);
    assert.equal(city.incidents.length, 6);
    assert.equal(new Set(city.incidents.map((incident) => incident.districtId)).size, 6);
    assert.equal(new Set(city.incidents.map((incident) => incident.waveId)).size, 1);
    for (const district of city.districts.filter((district) => !CASCADE_SOURCES.some((source) => source.districtId === district.id))) {
      assert.equal(district.floodLevel, 24);
    }
    return command(city, { type: "step", ticks: 5 });
  }
  assert.deepEqual(run(), run());
});

test("validated repairs restore cascade dependencies without inventing or double-allocating units", () => {
  const city = command(createCity(), { type: "cascade" });
  const repairs: ActionProposal[] = ["north", "south"].map((bank, index) => ({
    id: `cascade-power-${bank}`, runId: city.runId, expectedRevision: city.revision,
    agentId: "energy", kind: "restore_power", targetId: `substation-${bank}`,
    resourceIds: [`repair-crew-${index + 1}`], priority: 1,
    reason: "Restore the upstream electricity dependency before water service.",
    expectedImpact: "Release dependent pump and hospital backup constraints.",
  }));
  const restored = applyProposals(city, repairs);
  assert.ok(restored.outcomes.every((outcome) => outcome.status === "applied"));
  assert.equal(restored.state.resources.filter((resource) => resource.status === "deployed").length, 2);
  assert.ok(restored.state.facilities.filter((facility) => facility.kind === "substation").every((facility) => facility.status === "recovering"));
  assert.ok(restored.state.facilities.filter((facility) => facility.kind === "pump").every((facility) => facility.status === "operational"));
  assert.ok(restored.state.facilities.filter((facility) => facility.kind === "hospital").every((facility) => facility.status === "operational"));
});

test("cascade recovery converges, releases committed resources and reset restores the baseline scenario", () => {
  let city = command(createCity(), { type: "cascade" });
  city = applyProposals(city, [{
    id: "cascade-evacuation", runId: city.runId, expectedRevision: city.revision,
    agentId: "emergency", kind: "evacuate", targetId: "northbank",
    resourceIds: ["response-team-1"], priority: 1,
    reason: "Move residents out of the inundated source district.",
    expectedImpact: "Evacuate 500 synthetic residents.",
  }]).state;
  assert.equal(city.resources.find((resource) => resource.id === "response-team-1")!.status, "deployed");
  city = command(city, { type: "step", ticks: 12 });
  city = command(city, { type: "recover" });
  city = command(city, { type: "step", ticks: 12 });
  assert.ok(city.incidents.every((incident) => incident.status === "resolved"));
  assert.ok(city.districts.every((district) => district.floodLevel === 0));
  assert.ok(city.roads.every((road) => road.status === "open"));
  assert.ok(city.facilities.every((facility) => facility.status === "operational" && facility.health === 100));
  assert.ok(city.resources.every((resource) => resource.status === "available"));
  const reset = command(city, { type: "reset", seed: 42 });
  assert.equal(reset.scenario.id, "riverfront-flood");
  assert.equal(reset.incidents.length, 0);
});
