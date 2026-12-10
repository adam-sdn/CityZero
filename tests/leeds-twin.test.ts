import assert from 'node:assert/strict';
import test from 'node:test';
import { runAssistant, withRules } from '../src/agents/assistant';
import { ruleBriefing } from '../src/agents/briefing';
import { chat, llmConfig, LlmError, probeModel, type LlmConfig } from '../src/agents/llm';
import { planFromText } from '../src/agents/rules';
import { parseTime, runTool, type ToolContext } from '../src/agents/tools';
import { POST as assistantPost } from '../src/app/api/twin/assistant/route';
import { POST as routePost } from '../src/app/api/twin/route/route';
import { POST as snapshotPost } from '../src/app/api/twin/snapshot/route';
import { planRoute, snapshot, suggestInterventions } from '../src/mobility/engine';
import { getPreset, validateScenario } from '../src/mobility/scenario';
import type { Scenario } from '../src/mobility/types';

const base: Scenario = { minute: 495, day: 'weekday', events: [], interventions: [] };
const preset = (id: string) => structuredClone(getPreset(id)!.scenario);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ---- Engine -----------------------------------------------------------------

test('snapshots are deterministic and shaped to the grid', () => {
  const a = snapshot(preset('match-day'));
  const b = snapshot(preset('match-day'));
  assert.deepEqual(a, b);
  const cells = a.grid.cols * a.grid.rows;
  for (const layer of [a.people, a.vehicles, a.flood]) {
    assert.equal(layer.length, cells);
    assert.ok(layer.every((v) => Number.isFinite(v) && v >= 0));
  }
  assert.ok(a.agents.length === 5, 'all five agents report');
});

test('events change the heat maps where they happen', () => {
  const quiet = snapshot({ ...base, minute: 1020, day: 'saturday' });
  const match = snapshot(preset('match-day'));
  assert.ok(match.scorecard.peakCrowdPerHectare > quiet.scorecard.peakCrowdPerHectare * 1.5, 'match crowds raise the peak');
  assert.ok(sum(match.vehicles) > sum(quiet.vehicles), 'match traffic adds vehicles');
  assert.ok(match.hotspots.some((h) => /Elland Road/.test(h.title + h.detail)), 'a hotspot names Elland Road');
  const openDay = snapshot(preset('open-day'));
  // The Precinct is the University of Leeds' main campus street.
  assert.ok(openDay.hotspots.some((h) => /University|Woodhouse|Leeds Beckett|Precinct/i.test(h.title + h.detail)));
});

test('the time of day matters: night is quieter than the morning peak', () => {
  const night = snapshot({ ...base, minute: 180 });
  const peak = snapshot({ ...base, minute: 495 });
  assert.ok(sum(night.vehicles) < sum(peak.vehicles) / 2);
  assert.ok(night.scorecard.averageDelayPercent <= peak.scorecard.averageDelayPercent);
});

test('roadworks close the named street and slow trips', () => {
  const works = snapshot(preset('roadworks'));
  const normal = snapshot({ ...preset('roadworks'), events: [] });
  assert.ok(works.closed.length > 0);
  assert.ok(works.scorecard.closedRoadKm > 0);
  assert.ok(works.scorecard.averageDelayPercent > normal.scorecard.averageDelayPercent);
});

test('Storm Eva floods buildings and cuts ambulance cover; flood defences measurably help', () => {
  const storm = preset('storm-eva');
  const flooded = snapshot(storm);
  assert.ok(flooded.scorecard.floodedBuildings > 100);
  assert.ok(flooded.scorecard.hospitalAccessPercent < 100);
  assert.ok(flooded.flood.some((d) => d > 0));
  const defended = snapshot({ ...storm, interventions: [{ id: 'flood-wall', kind: 'flood-wall' }] });
  assert.ok(defended.scorecard.floodedBuildings < flooded.scorecard.floodedBuildings);
  const fixes = suggestInterventions(storm);
  assert.ok(fixes.length > 0);
  assert.equal(fixes[0].kind, 'flood-wall', 'the biggest measured gain comes first');
  assert.ok(fixes[0].gains > 0);
});

// ---- Routing ----------------------------------------------------------------

test('smart routes avoid roadworks and are never slower than the usual route', () => {
  // From Kirkgate Market to the University the usual drive is along The Headrow.
  const r = planRoute(preset('roadworks'), 'kirkgate-market', 'uni-leeds', 'drive');
  assert.ok(r.smart.minutes <= r.naive.minutes);
  assert.ok(r.minutesSaved >= 3, `expected a real saving, got ${r.minutesSaved}`);
  assert.ok(!r.smart.streets.includes('The Headrow'));
  assert.ok(r.smart.path.length >= 2);
  assert.match(r.explanation, /min/);
});

test('ambulance routes go round flooded roads', () => {
  // From the Kirkstall Road floodplain the usual run to the LGI crosses flooded streets.
  const r = planRoute(preset('storm-eva'), 'kirkstall-road', 'lgi', 'emergency');
  assert.ok(r.minutesSaved > 5);
  assert.match(r.explanation, /flood/i);
});

test('every mode returns a route between two city places, and step-free avoids steps', () => {
  for (const mode of ['drive', 'bus', 'cycle', 'walk', 'step-free', 'emergency'] as const) {
    const r = planRoute(base, 'leeds-station', 'uni-leeds', mode);
    assert.equal(r.mode, mode);
    assert.ok(r.smart.minutes > 0 && Number.isFinite(r.smart.minutes));
  }
  const walk = planRoute(base, 'leeds-station', 'uni-leeds', 'walk');
  const stepFree = planRoute(base, 'leeds-station', 'uni-leeds', 'step-free');
  assert.ok(stepFree.smart.minutes >= walk.smart.minutes);
});

test('routes accept map coordinates and reject unknown places', () => {
  const r = planRoute(base, [-1.548, 53.7955], [-1.5521, 53.8017], 'walk');
  assert.ok(r.smart.metres > 200);
  assert.throws(() => planRoute(base, 'atlantis', 'lgi', 'drive'));
});

// ---- Validation -----------------------------------------------------------------

test('scenario validation rejects malformed or out-of-range input', () => {
  assert.equal(validateScenario(base).ok, true);
  for (const bad of [
    null, 'x', { ...base, minute: -5 }, { ...base, minute: 2000 }, { ...base, day: 'friday' },
    { ...base, events: [{ id: 'e', kind: 'riot', placeId: 'arena', start: 0, end: 60, intensity: 2 }] },
    { ...base, events: [{ id: 'e', kind: 'concert', placeId: 'nowhere', start: 0, end: 60, intensity: 2 }] },
    { ...base, events: [{ id: 'e', kind: 'concert', placeId: 'arena', start: 0, end: 60, intensity: 9 }] },
    { ...base, interventions: [{ id: 'x', kind: 'teleporter' }] },
    { ...base, extra: true },
    { ...base, events: Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, kind: 'concert', placeId: 'arena', start: 0, end: 60, intensity: 2 })) },
  ]) assert.equal(validateScenario(bad).ok, false, JSON.stringify(bad)?.slice(0, 80));
});

test('every preset is a valid scenario', () => {
  for (const id of ['weekday', 'open-day', 'match-day', 'roadworks', 'christmas', 'storm-eva', 'perfect-storm']) {
    const p = getPreset(id);
    assert.ok(p, id);
    assert.equal(validateScenario(p.scenario).ok, true, id);
  }
});

// ---- Agent tools ----------------------------------------------------------------

test('agent tools validate their arguments and never corrupt the scenario', () => {
  const ctx: ToolContext = { scenario: structuredClone(base), actions: [] };
  assert.equal(runTool(ctx, 'add_event', { kind: 'concert', place: 'First Direct Arena' }).ok, true);
  runTool(ctx, 'add_event', { kind: 'concert', place: 'First Direct Arena' });
  assert.equal(runTool(ctx, 'add_event', { kind: 'roadworks', street: 'Imaginary Avenue' }).ok, false);
  assert.equal(runTool(ctx, 'add_event', { kind: 'volcano', place: 'Arena' }).ok, false);
  assert.equal(runTool(ctx, 'set_time', { time: '25:99' }).ok, false);
  assert.equal(runTool(ctx, 'apply_intervention', { kind: 'teleporter' }).ok, false);
  assert.equal(runTool(ctx, 'delete_city', {}).ok, false);
  assert.equal(runTool(ctx, 'plan_route', { from: 'Atlantis', to: 'LGI' }).ok, false);
  assert.equal(validateScenario(ctx.scenario).ok, true);
  assert.equal(ctx.scenario.events.length, 1, 'a repeated event is not duplicated');
  assert.ok(ctx.actions.some((a) => !a.ok));
});

test('times are parsed in several everyday formats', () => {
  assert.equal(parseTime('17:30'), 1050);
  assert.equal(parseTime('5pm'), 1020);
  assert.equal(parseTime('9.15am'), 555);
  assert.equal(parseTime('noon'), 720);
  assert.equal(parseTime('later'), undefined);
});

test('rule-based agents turn plain English into engine actions', () => {
  const plan = planFromText('What happens if Leeds United play at home on Saturday and the Headrow is closed?');
  assert.ok(plan.some((c) => c.name === 'add_event' && c.args.kind === 'match-day'));
  assert.ok(plan.some((c) => c.name === 'add_event' && c.args.kind === 'roadworks' && c.args.street === 'The Headrow'));
  const reply = withRules({ message: 'Fastest ambulance route from Leeds Station to St James', scenario: base });
  assert.equal(reply.source, 'rules');
  assert.equal(reply.route?.mode, 'emergency');
  assert.match(reply.reply, /Healthcare/);
  const storm = withRules({ message: 'Storm Eva hits the River Aire. What should we do?', scenario: base });
  assert.ok(storm.scenario.events.some((e) => e.kind === 'flood'));
  assert.ok(storm.suggestions?.length);
});

// ---- Model path (stubbed transport) ---------------------------------------------

const fakeConfig: LlmConfig = { baseUrl: 'https://models.example.invalid', model: 'test-model', apiKey: 'test' };

async function withFetch<T>(impl: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = impl;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

const reply = (message: unknown) => new Response(JSON.stringify({ model: 'test-model', choices: [{ message }] }), { status: 200, headers: { 'content-type': 'application/json' } });

test('the model path uses validated tools and rejects bad tool calls', async () => {
  let round = 0;
  const result = await withFetch((async () => {
    round++;
    if (round === 1) {
      return reply({ role: 'assistant', content: null, tool_calls: [
        { id: 'a', type: 'function', function: { name: 'add_event', arguments: JSON.stringify({ kind: 'match-day' }) } },
        { id: 'b', type: 'function', function: { name: 'drop_tables', arguments: '{}' } },
        { id: 'c', type: 'function', function: { name: 'set_time', arguments: 'not json' } },
      ] });
    }
    return reply({ role: 'assistant', content: 'Match added.' });
  }) as typeof fetch, () => runAssistant({ message: 'Add a match', scenario: base }, fakeConfig));
  assert.equal(result.source, 'model');
  assert.equal(result.reply, 'Match added.');
  assert.ok(result.scenario.events.some((e) => e.kind === 'match-day'));
  assert.equal(validateScenario(result.scenario).ok, true);
  assert.ok(result.actions.some((a) => a.tool === 'add_event' && a.ok));
});

test('model failures fall back to the rule-based agents with a reason', async () => {
  for (const impl of [
    (async () => new Response('OK', { status: 200, headers: { 'content-type': 'text/plain' } })) as typeof fetch,
    (async () => new Response('{"error":"nope"}', { status: 429 })) as typeof fetch,
    (async () => { throw new TypeError('fetch failed'); }) as typeof fetch,
  ]) {
    const res = await withFetch(impl, () => runAssistant({ message: 'Storm Eva hits the River Aire', scenario: base }, fakeConfig));
    assert.equal(res.source, 'rules');
    assert.ok(res.fallbackReason && res.fallbackReason.length > 10);
    assert.ok(res.scenario.events.some((e) => e.kind === 'flood'));
  }
  await assert.rejects(withFetch((async () => new Response('OK')) as typeof fetch, () => chat(fakeConfig, [{ role: 'user', content: 'hi' }])), LlmError);
});

test('the model probe reports reachability and is cached', async () => {
  let calls = 0;
  const cfg = { ...fakeConfig, model: 'probe-model' };
  const ok = await withFetch((async () => { calls++; return reply({ role: 'assistant', content: 'ready' }); }) as typeof fetch, () => probeModel(cfg, 60_000, 1_000));
  assert.deepEqual(ok, { reachable: true });
  await withFetch((async () => { calls++; throw new TypeError('down'); }) as typeof fetch, () => probeModel(cfg, 60_000, 2_000));
  assert.equal(calls, 1, 'second probe within the TTL is served from cache');
  const down = await withFetch((async () => { throw new TypeError('down'); }) as typeof fetch, () => probeModel(cfg, 60_000, 100_000));
  assert.equal(down.reachable, false);
});

test('model configuration comes from server-side environment only', () => {
  assert.equal(llmConfig({}), undefined);
  assert.equal(llmConfig({ GITHUB_TOKEN: 'x', CITYZERO_AI_DISABLED: '1' }), undefined);
  assert.equal(llmConfig({ GITHUB_TOKEN: 'x' })?.baseUrl, 'https://models.github.ai/inference');
  assert.equal(llmConfig({ OPENAI_API_KEY: 'x' })?.baseUrl, 'https://api.openai.com/v1');
  assert.equal(llmConfig({ CITYZERO_AI_API_KEY: 'x', CITYZERO_AI_MODEL: 'openai/gpt-4.1' })?.model, 'openai/gpt-4.1');
});

test('the council briefing uses engine figures and carries a disclaimer', () => {
  const b = ruleBriefing(preset('storm-eva'));
  assert.match(b.title, /Saturday/);
  for (const heading of ['Situation', 'Impact', 'Hotspots', 'Recommended actions']) assert.match(b.markdown, new RegExp(`## ${heading}`));
  assert.match(b.markdown, new RegExp(snapshot(preset('storm-eva')).scorecard.floodedBuildings.toLocaleString('en-GB')));
  assert.match(b.markdown, /not an official forecast/);
});

// ---- HTTP routes ------------------------------------------------------------------

const post = (body: unknown, headers: Record<string, string> = {}) => new Request('http://127.0.0.1:3000/api/twin/x', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('twin API routes validate requests', async () => {
  const good = await snapshotPost(post({ scenario: base }));
  assert.equal(good.status, 200);
  assert.equal((await good.json()).ok, true);
  for (const [req, status] of [
    [post({ scenario: { ...base, minute: 99999 } }), 400],
    [post('{'), 400],
    [post({ scenario: base }, { origin: 'https://evil.invalid' }), 403],
    [new Request('http://127.0.0.1:3000/api/twin/x', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }), 415],
  ] as const) {
    const res = await snapshotPost(req);
    assert.equal(res.status, status);
    assert.equal((await res.json()).ok, false);
  }
  assert.equal((await routePost(post({ scenario: base, from: 'leeds-station', to: 'lgi', mode: 'hovercraft' }))).status, 400);
  assert.equal((await routePost(post({ scenario: base, from: 'leeds-station', to: 'lgi', mode: 'walk' }))).status, 200);
  assert.equal((await assistantPost(post({ scenario: base, message: 'x'.repeat(601) }))).status, 400);
});
