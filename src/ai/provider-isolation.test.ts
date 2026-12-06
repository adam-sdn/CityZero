import assert from "node:assert/strict";
import test from "node:test";
import type { ActionProposal } from "../contracts";
// Test-only engine integration. Production AI retains no simulation dependency.
import { applyCommand, applyProposals, createCity } from "../simulation";
import { coordinateAgents } from "./index";

function flooded() {
  const initial = createCity(42, "provider-isolation");
  const running = applyCommand(initial, {
    id: "start", runId: initial.runId, expectedRevision: initial.revision, type: "start",
  }).state;
  return applyCommand(running, {
    id: "flood", runId: running.runId, expectedRevision: running.revision,
    type: "flood", districtId: "northbank", severity: 2,
  }).state;
}

test("an unauthorised transport repair cannot suppress a valid energy action", async () => {
  const state = flooded();
  const baseline = await coordinateAgents(state);
  const energy = baseline.proposals.find((proposal) => proposal.agentId === "energy")!;
  assert.ok(energy);
  const poisoned = await coordinateAgents(state, { providers: {
    transport: () => [{ ...energy, id: "unauthorised-transport-repair", agentId: "transport", priority: 1 }],
  } });
  assert.ok(poisoned.proposals.some((proposal) => proposal.id === energy.id));
  const result = applyProposals(state, poisoned.proposals);
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === "unauthorised-transport-repair")?.code, "INVALID_ACTION");
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === energy.id)?.status, "applied");
});

test("an invalid target requesting the energy crew cannot reserve it before domain admission", async () => {
  const state = flooded();
  const energy = (await coordinateAgents(state, { providers: { transport: () => [] } }))
    .proposals.find((proposal) => proposal.agentId === "energy")!;
  const invalid: ActionProposal = {
    ...energy, id: "unknown-road", agentId: "transport", kind: "clear_road", targetId: "missing-road", priority: 1,
  };
  const coordinated = await coordinateAgents(state, { providers: { transport: () => [invalid] } });
  assert.ok(coordinated.proposals.some((proposal) => proposal.id === energy.id));
  assert.deepEqual(coordinated.proposals.find((proposal) => proposal.id === energy.id)?.resourceIds, invalid.resourceIds);
  const result = applyProposals(state, coordinated.proposals);
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === invalid.id)?.code, "TARGET_UNAVAILABLE");
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === energy.id)?.status, "applied");
});

test("injected cross-agent ID collisions cannot poison a local identity even if sorted first", async () => {
  const state = flooded();
  state.facilities.find((facility) => facility.kind === "hospital")!.status = "degraded";
  const healthcare = (await coordinateAgents(state)).proposals.find((proposal) => proposal.agentId === "healthcare")!;
  const injected: ActionProposal = {
    ...healthcare, id: healthcare.id, agentId: "transport", kind: "reroute", targetId: "road-01", resourceIds: [], priority: 1,
  };
  const coordinated = await coordinateAgents(state, { providers: { transport: () => [injected] } });
  assert.equal(coordinated.proposals.filter((proposal) => proposal.id === healthcare.id).length, 1);
  assert.equal(coordinated.proposals.find((proposal) => proposal.id === healthcare.id)?.agentId, "healthcare");
  assert.ok(coordinated.activities.some((activity) => activity.agentId === "transport" && activity.status === "rejected"
    && /identity conflicts/.test(activity.message)));
  assert.equal(applyProposals(state, coordinated.proposals).outcomes.find((outcome) => outcome.actionId === healthcare.id)?.status, "applied");
});

test("cross-agent injected ID ambiguity is quarantined without suppressing other local policies", async () => {
  const state = flooded();
  const baseline = await coordinateAgents(state);
  const emergency = baseline.proposals.find((proposal) => proposal.agentId === "emergency")!;
  const water = baseline.proposals.find((proposal) => proposal.agentId === "water")!;
  const coordinated = await coordinateAgents(state, { providers: {
    emergency: () => [{ ...emergency, id: "ambiguous-provider-id" }],
    water: () => [{ ...water, id: "ambiguous-provider-id" }],
  } });
  assert.ok(!coordinated.proposals.some((proposal) => proposal.id === "ambiguous-provider-id"));
  assert.equal(coordinated.activities.filter((activity) => activity.status === "rejected"
    && /ambiguous across/.test(activity.message)).length, 2);
  assert.equal(applyProposals(state, coordinated.proposals).outcomes.find((outcome) => outcome.agentId === "energy")?.status, "applied");
});

test("a higher-priority legal injected action may win an engine resource conflict", async () => {
  const state = flooded();
  const baseline = await coordinateAgents(state);
  const transport = baseline.proposals.find((proposal) => proposal.agentId === "transport")!;
  const energy = (await coordinateAgents(state, { providers: { transport: () => [] } }))
    .proposals.find((proposal) => proposal.agentId === "energy")!;
  const injected = { ...transport, id: "legitimate-injected-clearance", priority: 1 as const, resourceIds: energy.resourceIds };
  const coordinated = await coordinateAgents(state, { providers: { transport: () => [injected] } });
  const result = applyProposals(state, coordinated.proposals);
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === injected.id)?.status, "applied");
  assert.equal(result.outcomes.find((outcome) => outcome.actionId === energy.id)?.code, "RESOURCE_UNAVAILABLE");
  const resource = result.state.resources.find((unit) => unit.id === energy.resourceIds[0])!;
  assert.equal(resource.assignedTo, injected.id);
});
