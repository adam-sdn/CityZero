import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, POST } from '../src/app/api/simulation/route';
import { CityzeroCoordinator } from '../src/application';
import { coordinateAgents } from '../src/ai';
import { RUNTIME_AGENT_KINDS, type CityState, type SimulationApiResponse } from '../src/contracts';
import { applyCommand, applyProposals, createCity } from '../src/simulation';
import { assertInvariants, command, domain, snapshot } from './helpers';

const endpoint = 'http://127.0.0.1:3000/api/simulation';
const jsonHeaders = { 'content-type': 'application/json' };

function streamed(body: ReadableStream<Uint8Array>): Request {
  return new Request(endpoint, { method: 'POST', headers: jsonHeaders, body, duplex: 'half' } as RequestInit);
}

test('independent V2: exact JSON media type rejects lookalikes but accepts case and charset', async () => {
  const state = snapshot(await (await GET(new Request(endpoint))).json() as SimulationApiResponse);
  for (const contentType of ['text/application/json', 'application/json-patch+json', 'application/json-malicious']) {
    const response = await POST(new Request(endpoint, { method: 'POST', headers: { 'content-type': contentType }, body: JSON.stringify(command(state, { type: 'cascade' })) }));
    assert.equal(response.status, 415, contentType);
  }
  const unchanged = snapshot(await (await GET(new Request(`${endpoint}?runId=${state.runId}`))).json() as SimulationApiResponse);
  assert.deepEqual(unchanged, state);
  const accepted = await POST(new Request(endpoint, { method: 'POST', headers: { 'content-type': 'Application/JSON; charset=utf-8' }, body: JSON.stringify(command(state, { type: 'cascade' })) }));
  assert.equal(accepted.status, 200);
  assert.equal(snapshot(await accepted.json()).incidents.length, 2);
});

test('independent V2: streamed UTF-8 byte overflow cancels input before draining or JSON parsing', async () => {
  let pulls = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      controller.enqueue(new TextEncoder().encode('界'.repeat(3000)));
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const response = await POST(streamed(stream));
  assert.equal(response.status, 413);
  assert.equal((await response.json()).error.code, 'BODY_TOO_LARGE');
  assert.equal(cancelled, true);
  assert.ok(pulls <= 3, `unbounded reading: ${pulls} chunks`);
});

test('independent V2: unreadable stream and malformed UTF-8 return structured errors', async () => {
  for (const stream of [
    new ReadableStream<Uint8Array>({ start(controller) { controller.error(new Error('injected read failure')); } }),
    new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array([0xc3, 0x28])); controller.close(); } }),
  ]) {
    const response = await POST(streamed(stream));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'BODY_READ_FAILED');
  }
});

test('independent V2: valid JSON crossing byte/chunk boundaries is parsed once', async () => {
  const state = snapshot(await (await GET(new Request(endpoint))).json() as SimulationApiResponse);
  const bytes = new TextEncoder().encode(JSON.stringify(command(state, { type: 'cascade' })));
  let index = 0;
  const response = await POST(streamed(new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= bytes.length) { controller.close(); return; }
      controller.enqueue(bytes.slice(index, ++index));
    },
  })));
  assert.equal(response.status, 200);
  const city = snapshot(await response.json());
  assert.equal(city.incidents.length, 2);
  assert.equal(city.revision, state.revision + 1);
});

test('independent V2: simultaneous cascade retains cross-domain failures and immutable replay', async () => {
  async function replay() {
    let city = createCity(42, 'v2-independent-replay');
    const original = structuredClone(city);
    city = applyCommand(city, command(city, { type: 'cascade' }, 'v2-cascade')).state;
    assert.deepEqual(original, createCity(42, 'v2-independent-replay'));
    assert.equal(city.incidents.length, 2);
    assert.equal(new Set(city.incidents.map((incident) => incident.waveId)).size, 1);
    assert.equal(city.facilities.filter((facility) => facility.kind === 'substation' && facility.status === 'offline').length, 2);
    assert.equal(city.facilities.filter((facility) => facility.kind === 'pump' && facility.status === 'offline' && facility.health === 100).length, 2);
    assert.equal(city.facilities.filter((facility) => facility.kind === 'hospital' && facility.status === 'degraded' && facility.health === 100).length, 2);
    assert.ok(city.roads.some((road) => road.status === 'blocked'));
    const before = structuredClone(city);
    const result = await coordinateAgents(city);
    assert.deepEqual(city, before);
    assert.deepEqual(result.reports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
    assert.ok(result.reports.some((report) => report.dependencies.length > 0));
    const resources = result.proposals.flatMap((proposal) => proposal.resourceIds);
    assert.equal(new Set(resources).size, resources.length);
    city = applyProposals(city, result.proposals).state;
    assertInvariants(city);
    return city;
  }
  assert.deepEqual(await replay(), await replay());
});

test('independent V2: running cascade coordinates all agents, duplicate is inert and recovery converges', async () => {
  const coordinator = new CityzeroCoordinator();
  let city = coordinator.create(42, 'v2-coordinator');
  city = snapshot(await coordinator.execute(command(city, { type: 'start' }, 'v2-start')));
  const cascade = command(city, { type: 'cascade' }, 'v2-cascade');
  const response = await coordinator.execute(cascade);
  city = snapshot(response);
  assert.deepEqual(city.agentReports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  assert.ok(city.actionOutcomes.some((outcome) => outcome.status === 'applied'));
  assertInvariants(city);
  assert.deepEqual(snapshot(await coordinator.execute(cascade)), city);
  const stale = await coordinator.execute({ ...cascade, id: 'stale-cascade' });
  assert.equal(stale.ok, false);
  assert.deepEqual(coordinator.get(city.runId), city);
  city = snapshot(await coordinator.execute(command(city, { type: 'recover' }, 'v2-recover')));
  for (let index = 0; index < 30; index++) {
    assertInvariants(city);
    if (city.incidents.every((incident) => incident.status === 'resolved') && city.facilities.every((facility) => facility.status === 'operational') && city.resources.every((unit) => unit.status === 'available')) break;
    city = snapshot(await coordinator.execute(command(city, { type: 'step' }, `v2-step-${index}`)));
  }
  assert.ok(city.incidents.every((incident) => incident.status === 'resolved'));
  assert.ok(city.facilities.every((facility) => facility.status === 'operational'));
  assert.ok(city.resources.every((unit) => unit.status === 'available'));
  assert.ok(city.districts.every((district) => district.floodLevel === 0));
  const reset = snapshot(await coordinator.execute(command(city, { type: 'reset', seed: 42 }, 'v2-reset')));
  assert.notEqual(reset.runId, city.runId);
  assert.deepEqual(reset.incidents, []);
  assert.deepEqual(domain(reset), domain(createCity(42, reset.runId)));
});

test('independent V2: failed cascade coordination commits incident without unvalidated actions and retry recovers', async () => {
  let fail = true;
  const coordinator = new CityzeroCoordinator(async (city) => {
    if (fail) throw new Error('injected cascade decision failure');
    return coordinateAgents(city);
  });
  let city = coordinator.create(77, 'v2-failed-agent');
  city = snapshot(await coordinator.execute(command(city, { type: 'start' }, 'failed-start')));
  city = snapshot(await coordinator.execute(command(city, { type: 'cascade' }, 'failed-cascade')));
  assert.equal(city.incidents.length, 2);
  assert.deepEqual(city.actionOutcomes, []);
  assert.ok(city.resources.every((unit) => unit.status === 'available'));
  assert.ok(city.events.some((event) => event.message.includes('coordination failed')));
  fail = false;
  city = snapshot(await coordinator.execute(command(city, { type: 'coordinate' }, 'retry-coordination')));
  assert.deepEqual(city.agentReports.map((report) => report.agentId), [...RUNTIME_AGENT_KINDS]);
  assert.ok(city.actionOutcomes.some((outcome) => outcome.status === 'applied'));
  assert.equal(new Set(city.events.map((event) => event.id)).size, city.events.length);
  assertInvariants(city);
});
