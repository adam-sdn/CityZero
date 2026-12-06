import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, POST } from '../src/app/api/simulation/route';
import type { SimulationApiResponse } from '../src/contracts';
import { command, snapshot } from './helpers';

const endpoint = 'http://127.0.0.1:3000/api/simulation';

test('real API handlers reject malformed, wrong-origin and unsupported requests without mutating a run', async () => {
  const initial = await GET(new Request(`${endpoint}?seed=42`));
  assert.equal(initial.status, 200);
  assert.match(initial.headers.get('cache-control')!, /no-store/);
  const state = snapshot(await initial.json() as SimulationApiResponse);
  const valid = command(state, { type: 'start' });
  for (const [body, headers, status] of [
    [JSON.stringify(valid), { 'content-type': 'text/plain' }, 415],
    [JSON.stringify(valid), { 'content-type': 'application/json', origin: 'https://unrelated.invalid' }, 403],
    ['{', { 'content-type': 'application/json' }, 400],
    [JSON.stringify({ ...valid, type: 'run-arbitrary-code' }), { 'content-type': 'application/json' }, 400],
    [JSON.stringify({ ...valid, unknown: true }), { 'content-type': 'application/json' }, 400],
    [' '.repeat(17000), { 'content-type': 'application/json' }, 413],
  ] as const) {
    const rejected = await POST(new Request(endpoint, { method: 'POST', headers, body }));
    assert.equal(rejected.status, status);
    assert.equal((await rejected.json()).ok, false);
  }
  const unchanged = snapshot(await (await GET(new Request(`${endpoint}?runId=${state.runId}`))).json() as SimulationApiResponse);
  assert.deepEqual(unchanged, state);
});

test('API exposes authoritative conflict snapshots and missing/invalid run input distinctly', async () => {
  const invalidSeed = await GET(new Request(`${endpoint}?seed=-1`));
  assert.equal(invalidSeed.status, 400);
  const missing = await GET(new Request(`${endpoint}?runId=qa-missing`));
  assert.equal(missing.status, 404);
  const state = snapshot(await (await GET(new Request(endpoint))).json() as SimulationApiResponse);
  const send = (value: unknown) => POST(new Request(endpoint, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3000' }, body: JSON.stringify(value) }));
  assert.equal((await send(command(state, { type: 'start' }, 'api-start'))).status, 200);
  const stale = await send(command(state, { type: 'step' }, 'api-stale'));
  assert.equal(stale.status, 409);
  const body = await stale.json() as SimulationApiResponse;
  assert.equal(body.ok, false);
  if (!body.ok) {
    assert.equal(body.error.code, 'STALE_REVISION');
    assert.equal(body.state?.status, 'running');
    assert.ok(body.state!.revision > state.revision);
  }
});
