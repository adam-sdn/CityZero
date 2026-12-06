import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { RUNTIME_AGENT_KINDS } from '../src/contracts';
import { coordinateAgents, type AgentDecisionProvider } from '../src/ai';
import { applyProposals } from '../src/simulation';
import { assertInvariants, domain, flooded } from './helpers';

test('five real-city policies produce finite, inspectable decisions that the engine independently applies', async () => {
  const state = flooded();
  const before = structuredClone(state);
  const result = await coordinateAgents(state);
  assert.deepEqual(state, before);
  assert.deepEqual(result.reports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  for (const report of result.reports) {
    assert.ok(report.observations.length > 0 && report.dependencies.length > 0);
    assert.ok(report.proposals.every((value) => value.reason.trim() && value.expectedImpact.trim()));
  }
  const assigned = result.proposals.flatMap((value) => value.resourceIds);
  assert.equal(new Set(assigned).size, assigned.length);
  assert.ok(result.activities.every((activity) => activity.status !== 'applied'));
  const applied = applyProposals(state, result.proposals);
  assert.deepEqual([...new Set(applied.outcomes.filter((outcome) => outcome.status === 'applied').map((outcome) => outcome.agentId))].sort(), [...RUNTIME_AGENT_KINDS].sort());
  assertInvariants(applied.state);
});

test('failed and timed-out providers are isolated, abort visibly and allow a later retry', async () => {
  const state = flooded();
  const before = domain(state);
  let signal: AbortSignal | undefined;
  const result = await coordinateAgents(state, {
    providers: {
      emergency: async () => { throw new Error('independent failure fixture'); },
      water: ({ signal: current }) => { signal = current; return new Promise(() => {}); },
    },
    timeoutMs: 10,
  });
  assert.equal(signal?.aborted, true);
  for (const agent of ['emergency', 'water']) {
    assert.ok(result.activities.some((activity) => activity.agentId === agent && activity.status === 'rejected'));
    assert.ok(!result.proposals.some((value) => value.agentId === agent));
  }
  assert.ok(result.proposals.some((value) => value.agentId === 'energy'));
  assert.deepEqual(domain(state), before);
  const applied = applyProposals(state, result.proposals);
  assert.ok(applied.outcomes.some((outcome) => outcome.status === 'applied'));
  const retry = await coordinateAgents(applied.state);
  assert.ok(retry.proposals.some((value) => value.agentId === 'emergency'));
  assert.ok(retry.proposals.some((value) => value.agentId === 'water'));
});

test('untrusted provider identities, context and payloads cannot reach the simulation as valid proposals', async () => {
  const state = flooded();
  for (const change of [
    { agentId: 'energy' }, { runId: 'other-run' }, { expectedRevision: state.revision - 1 },
    { resourceIds: ['response-team-1', 'response-team-1'] }, { extraTool: 'execute-code' },
  ]) {
    const result = await coordinateAgents(state, { providers: {
      emergency: ({ suggestedReport }) => suggestedReport.proposals.map((value) => ({ ...value, ...change })),
    } });
    assert.equal(result.proposals.some((value) => value.agentId === 'emergency'), false);
    assert.ok(result.activities.some((activity) => activity.agentId === 'emergency' && activity.status === 'rejected'));
  }
});

test('provider completion order cannot change conflict resolution or consume a shared unit twice', async () => {
  const state = flooded();
  const provider = (reverse: boolean): AgentDecisionProvider => async ({ agentId, suggestedReport }) => {
    const position = RUNTIME_AGENT_KINDS.indexOf(agentId);
    await delay(reverse ? position : 4 - position);
    return structuredClone(suggestedReport);
  };
  const first = await coordinateAgents(state, { provider: provider(false) });
  const second = await coordinateAgents(state, { provider: provider(true) });
  assert.deepEqual(first, second);
  // Injected proposals request units; they do not allocate them before domain
  // admission. Only actual accepted outcomes may claim an exclusive resource.
  const applied = applyProposals(state, first.proposals);
  assert.deepEqual(applied, applyProposals(state, second.proposals));
  const resourceIds = applied.outcomes.filter((outcome) => outcome.status === 'applied').flatMap((outcome) => outcome.resourceIds);
  assert.equal(new Set(resourceIds).size, resourceIds.length);
  assert.ok(applied.outcomes.some((outcome) => outcome.status === 'applied'));
  assert.deepEqual(applyProposals(applied.state, first.proposals).state, applied.state);
  assertInvariants(applied.state);
});
