import { readJson, scenarioFrom, json, fail } from '@/application/twin-http';
import { planRoute, resolveLocation } from '@/mobility/engine';
import { MODES, type Mode } from '@/mobility/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function location(v: unknown): string | [number, number] | undefined {
  if (typeof v === 'string' && v.length <= 80) return v;
  if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) return [v[0], v[1]];
  return undefined;
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if ('error' in parsed) return parsed.error;
  const checked = scenarioFrom(parsed.body);
  if ('error' in checked) return checked.error;
  const from = location(parsed.body.from);
  const to = location(parsed.body.to);
  const mode = (parsed.body.mode ?? 'drive') as Mode;
  if (!from || !to || !resolveLocation(from) || !resolveLocation(to)) return fail('UNKNOWN_PLACE', 'Choose a known Leeds place or a point on the map.', 400);
  if (!MODES.includes(mode)) return fail('INVALID_MODE', `Mode must be one of ${MODES.join(', ')}.`, 400);
  try {
    return json({ ok: true, route: planRoute(checked.scenario, from, to, mode) });
  } catch (error) {
    return fail('NO_ROUTE', error instanceof Error ? error.message : 'No route found.', 422);
  }
}
