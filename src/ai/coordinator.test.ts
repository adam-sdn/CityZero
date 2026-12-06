import assert from "node:assert/strict";
import test from "node:test";
import { RUNTIME_AGENT_KINDS, validateActionProposal, type CityResource, type CityState } from "../contracts";
import { coordinateAgents, type AgentDecisionProvider } from "./index";

function fixture(stressed = false): CityState {
  const resource = (id: string, kind: CityResource["kind"]): CityResource => ({
    id, name: id, kind, districtId: "district-1", status: "available", assignedTo: null, releaseTick: null,
  });
  return {
    schemaVersion: "1.0", runId: "ai-test-run", seed: 42, tick: 3, revision: 5, status: "running",
    scenario: { id: "ai-test", name: "AI test", description: "Isolated coordinator fixture", version: "1.0", mapWidth: 1000, mapHeight: 700 },
    districts: [
      { id: "district-1", name: "District 1", position: { x: 1, y: 1 }, polygon: [], population: 2000, evacuated: 0, floodLevel: stressed ? 60 : 0, power: 70, water: 70, healthcare: 80 },
      { id: "district-2", name: "District 2", position: { x: 2, y: 2 }, polygon: [], population: 1000, evacuated: 0, floodLevel: 0, power: 100, water: 100, healthcare: 100 },
    ],
    roads: [
      { id: "road-1", name: "Road 1", fromDistrictId: "district-1", toDistrictId: "district-2", points: [], status: stressed ? "restricted" : "open", capacity: 100, load: 50, travelTime: 1, congestion: 50 },
      { id: "road-2", name: "Road 2", fromDistrictId: "district-1", toDistrictId: "district-2", points: [], status: "open", capacity: 100, load: 20, travelTime: 1, congestion: 20 },
    ],
    facilities: [
      { id: "substation-1", name: "Substation", kind: "substation", districtId: "district-1", position: { x: 1, y: 1 }, status: stressed ? "degraded" : "operational", health: stressed ? 50 : 100, capacity: 100, load: 50, dependencyIds: [] },
      { id: "hospital-1", name: "Hospital", kind: "hospital", districtId: "district-2", position: { x: 2, y: 2 }, status: stressed ? "degraded" : "operational", health: 100, capacity: 100, load: stressed ? 90 : 40, dependencyIds: ["substation-1"] },
      { id: "pump-1", name: "Water works", kind: "pump", districtId: "district-1", position: { x: 1, y: 1 }, status: stressed ? "degraded" : "operational", health: stressed ? 50 : 100, capacity: 100, load: 50, dependencyIds: ["substation-1"] },
    ],
    resources: [resource("response-1", "response_team"), resource("ambulance-1", "ambulance"),
      resource("repair-1", "repair_crew"), resource("repair-2", "repair_crew"),
      resource("pump-crew-1", "pump_crew"), resource("pump-crew-2", "pump_crew")],
    incidents: stressed ? [{ id: "flood-1", kind: "flood", districtId: "district-1", severity: 1, startedAtTick: 2, status: "active", description: "Test flood", affectedIds: ["district-1"] }] : [],
    events: [], agentActivity: [], agentReports: [], actionOutcomes: [], commandRecords: [], actionRecords: [],
  };
}

test("nominal state still returns five truthful, meaningful idle reports", async () => {
  const result = await coordinateAgents(fixture());
  assert.deepEqual(result.reports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  assert.equal(result.proposals.length, 0);
  assert.equal(result.activities.filter((activity) => activity.status === "idle").length, 5);
  for (const report of result.reports) {
    assert.ok(report.observations.length > 0);
    assert.ok(report.dependencies.length > 0);
    assert.match(report.summary, /No language model is configured/);
  }
});

test("five policies coordinate deterministic valid actions without mutating a snapshot", async () => {
  const state = fixture(true);
  const before = structuredClone(state);
  const first = await coordinateAgents(state);
  const second = await coordinateAgents(state);
  assert.deepEqual(first, second);
  assert.deepEqual(state, before);
  assert.equal(first.reports.filter((report) => report.proposals.length > 0).length, 5);
  assert.equal(first.proposals.length, 6);
  assert.ok(first.proposals.every((proposal) => validateActionProposal(proposal).valid));
  assert.equal(new Set(first.proposals.map((proposal) => proposal.id)).size, first.proposals.length);
  const resources = first.proposals.flatMap((proposal) => proposal.resourceIds);
  assert.equal(new Set(resources).size, resources.length);
  assert.ok(first.activities.every((activity) => activity.status !== "applied"));
});

test("priority coordination does not double-assign a scarce repair crew", async () => {
  const state = fixture(true);
  state.resources = state.resources.filter((resource) => resource.id !== "repair-2");
  const result = await coordinateAgents(state);
  assert.equal(result.proposals.filter((proposal) => proposal.resourceIds.includes("repair-1")).length, 1);
  assert.equal(result.proposals.find((proposal) => proposal.resourceIds.includes("repair-1"))?.agentId, "energy");
  assert.ok(result.activities.some((activity) => activity.agentId === "transport"
    && activity.status === "rejected" && /unreserved/.test(activity.message)));
});

test("scarce pump crews mitigate an active flood before lower-priority facility repair", async () => {
  const state = fixture(true);
  state.districts[0].floodLevel = 40;
  state.resources = state.resources.filter((resource) => resource.id !== "pump-crew-2");
  const result = await coordinateAgents(state);
  assert.equal(result.proposals.filter((proposal) => proposal.resourceIds.includes("pump-crew-1")).length, 1);
  assert.equal(result.proposals.find((proposal) => proposal.resourceIds.includes("pump-crew-1"))?.kind, "deploy_pump");
});

test("malformed provider output is visible and other agents continue; a later local retry recovers", async () => {
  const state = fixture(true);
  const result = await coordinateAgents(state, { providers: { emergency: () => [{ unknown: true }] } });
  assert.equal(result.reports.find((report) => report.agentId === "emergency")?.proposals.length, 0);
  assert.match(result.reports.find((report) => report.agentId === "emergency")!.summary, /failed visibly/);
  assert.ok(result.activities.some((activity) => activity.agentId === "emergency" && activity.status === "rejected"));
  assert.ok(result.proposals.some((proposal) => proposal.agentId === "energy"));
  assert.ok((await coordinateAgents(state)).proposals.some((proposal) => proposal.agentId === "emergency"));
});

test("a failed injected request cannot become a silently applied action", async () => {
  const result = await coordinateAgents(fixture(true), { providers: { water: async () => { throw new Error("fixture unavailable"); } } });
  assert.ok(result.activities.some((activity) => activity.agentId === "water" && activity.status === "rejected"
    && /fixture unavailable/.test(activity.message)));
  assert.equal(result.proposals.some((proposal) => proposal.agentId === "water"), false);
});

test("a never-resolving asynchronous provider times out and receives an abort signal", async () => {
  let capturedSignal: AbortSignal | undefined;
  const provider: AgentDecisionProvider = ({ signal }) => {
    capturedSignal = signal;
    return new Promise(() => {});
  };
  const result = await coordinateAgents(fixture(true), { providers: { emergency: provider }, timeoutMs: 5 });
  assert.equal(capturedSignal?.aborted, true);
  assert.ok(result.activities.some((activity) => activity.agentId === "emergency"
    && activity.status === "rejected" && /timed out/.test(activity.message)));
  assert.equal(result.reports.length, 5);
});

test("providers cannot mutate nested input state or impersonate another agent", async () => {
  const state = fixture(true);
  const before = structuredClone(state);
  const result = await coordinateAgents(state, {
    providers: { emergency: ({ state: snapshot }) => {
      snapshot.districts[0].floodLevel = 100;
      return [];
    } },
  });
  assert.deepEqual(state, before);
  assert.ok(result.activities.some((activity) => activity.agentId === "emergency" && activity.status === "rejected"));
  const impersonated = await coordinateAgents(state, { providers: {
    emergency: ({ suggestedReport }) => suggestedReport.proposals.map((proposal) => ({ ...proposal, agentId: "water" })),
  } });
  assert.ok(impersonated.activities.some((activity) => /impersonate/.test(activity.message)));
});

test("injected proposals retain context checks and request resources without reserving local units", async () => {
  const state = fixture(true);
  const result = await coordinateAgents(state, { provider: ({ suggestedReport }) => structuredClone(suggestedReport) });
  const units = result.proposals.flatMap((proposal) => proposal.resourceIds);
  assert.ok(new Set(units).size < units.length, "Requested provider units are admitted atomically by the engine, not reserved by AI.");
  assert.ok(result.activities.some((activity) => /await simulation admission/.test(activity.message)));
  const stale = await coordinateAgents(state, { providers: {
    emergency: ({ suggestedReport }) => suggestedReport.proposals.map((proposal) => ({ ...proposal, expectedRevision: 0 })),
  } });
  assert.ok(stale.activities.some((activity) => /stale state revision/.test(activity.message)));
});

test("proposal identifiers stay contract-valid for maximum-length run identities", async () => {
  const state = fixture(true);
  state.runId = "r".repeat(160);
  const result = await coordinateAgents(state);
  assert.ok(result.proposals.length > 0);
  assert.ok(result.proposals.every((proposal) => validateActionProposal(proposal).valid && proposal.id.length <= 160));
});
