import assert from "node:assert/strict";
import test from "node:test";
import type { AgentReport, CityState, RuntimeAgentKind } from "../src/contracts";
import { attachLeedsGeography } from "../src/geospatial";
import { buildAgentMapAssignments, groupAgentMapAssignments } from "../src/geospatial/agent-markers";
import { createCity } from "../src/simulation";
import { CityzeroCoordinator } from "../src/application";
import { command, snapshot } from "./helpers";

function proposal(state: CityState, agentId: RuntimeAgentKind, targetId: string, id = "task-" + agentId) {
  return {
    id, runId: state.runId, expectedRevision: state.revision, agentId,
    kind: "evacuate" as const, targetId, resourceIds: [], priority: 1 as const,
    reason: "Protect residents exposed to the exercise.", expectedImpact: "Response is directed to the mapped exercise target.",
  };
}

test("Leeds agent markers use synthetic sector anchors and reflect authoritative outcome status", () => {
  const state = attachLeedsGeography(createCity(42, "agent-markers-sector"));
  const action = proposal(state, "emergency", "northbank");
  state.agentReports = [{ agentId: "emergency", tick: state.tick, observations: [], dependencies: [], proposals: [action], summary: "Response proposed." }];
  state.actionOutcomes = [{
    id: "outcome-1", actionId: action.id, agentId: "emergency", targetId: action.targetId,
    resourceIds: [], status: "rejected", code: "PRECONDITION_FAILED", message: "Rejected safely.",
    tick: state.tick, revision: state.revision,
  }];

  const [assignment] = buildAgentMapAssignments(state);
  assert.equal(assignment.agentName, "Emergency response");
  assert.equal(assignment.status, "rejected");
  assert.equal(assignment.targetProvenance, "Synthetic response-sector anchor; not a tracked agent position");
  assert.deepEqual(assignment.coordinates, state.geography!.responseZones.find((zone) => zone.simulationDistrictId === "northbank")!.anchor);
  assert.match(groupAgentMapAssignments([assignment])[0].accessibleLabel, /not agent tracking/);
});

test("Leeds agent markers resolve verified facility and source-derived road targets", () => {
  const state = attachLeedsGeography(createCity(42, "agent-markers-mapped"));
  const hospital = state.geography!.facilityLinks.find((link) => link.verified)!;
  const mappedRoad = state.geography!.roadLinks.find((link) => link.coverage === "mapped" && link.geometry.length)!;
  state.agentReports = [
    { agentId: "healthcare", tick: state.tick, observations: [], dependencies: [], proposals: [proposal(state, "healthcare", hospital.simulationFacilityId)], summary: "Hospital target." },
    { agentId: "transport", tick: state.tick, observations: [], dependencies: [], proposals: [proposal(state, "transport", mappedRoad.simulationRoadId)], summary: "Road target." },
  ];
  const assignments = buildAgentMapAssignments(state);
  assert.equal(assignments.length, 2);
  assert.deepEqual(assignments.find((entry) => entry.agentId === "healthcare")!.coordinates, hospital.position);
  assert.match(assignments.find((entry) => entry.agentId === "healthcare")!.targetProvenance, /operational state is simulated/);
  const roadAssignment = assignments.find((entry) => entry.agentId === "transport")!;
  assert.ok(Number.isFinite(roadAssignment.coordinates[0]) && Number.isFinite(roadAssignment.coordinates[1]));
  assert.match(roadAssignment.targetProvenance, /road segment midpoint/);
});

test("unmapped, future-tick and stale-run proposals create no fabricated map dots", () => {
  const state = attachLeedsGeography(createCity(42, "agent-markers-empty"));
  const staleRunProposal = proposal({ ...state, runId: "old-run" }, "energy", "northbank", "old-run-task");
  state.agentReports = [
    { agentId: "emergency", tick: state.tick, observations: [], dependencies: [], proposals: [proposal(state, "emergency", "unknown-target")], summary: "Unmapped." },
    { agentId: "transport", tick: state.tick + 1, observations: [], dependencies: [], proposals: [proposal(state, "transport", "northbank")], summary: "Future report." },
    { agentId: "energy", tick: state.tick, observations: [], dependencies: [], proposals: [staleRunProposal], summary: "Stale run." },
  ];
  assert.deepEqual(buildAgentMapAssignments(state), []);
  state.geography = undefined;
  assert.deepEqual(buildAgentMapAssignments(state), []);
});

test("coincident response agents share a dot with an accessible group description", () => {
  const state = attachLeedsGeography(createCity(42, "agent-markers-group"));
  state.agentReports = (["emergency", "energy"] as RuntimeAgentKind[]).map((agentId) => ({
    agentId, tick: state.tick, observations: [], dependencies: [],
    proposals: [proposal(state, agentId, "northbank", "task-" + agentId)],
    summary: "Shared target.",
  } satisfies AgentReport));
  const assignments = buildAgentMapAssignments(state);
  const groups = groupAgentMapAssignments(assignments);
  assert.equal(assignments.length, 2);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].markerLabel, "2");
  assert.match(groups[0].accessibleLabel, /Emergency response, Energy/);
});

test("a real Leeds cascade produces map assignments for current runtime agent proposals", async () => {
  const coordinator = new CityzeroCoordinator();
  let state = coordinator.create(42, "agent-markers-live", "leeds");
  state = snapshot(await coordinator.execute(command(state, { type: "start" })));
  state = snapshot(await coordinator.execute(command(state, { type: "cascade" })));
  const assignments = buildAgentMapAssignments(state);
  const currentProposals = new Set(state.agentReports.flatMap((report) => report.proposals.map((item) => item.id)));

  assert.equal(state.agentReports.length, 5);
  assert.ok(assignments.length > 0, "the cascade should produce at least one geographically resolvable proposal");
  assert.ok(assignments.every((assignment) => currentProposals.has(assignment.id)));
  assert.ok(assignments.every((assignment) => assignment.coordinates.every(Number.isFinite)));
});
