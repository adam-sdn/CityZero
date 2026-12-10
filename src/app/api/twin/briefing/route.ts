import { readJson, scenarioFrom, json, fail } from '@/application/twin-http';
import { makeBriefing } from '@/agents/briefing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if ('error' in parsed) return parsed.error;
  const checked = scenarioFrom(parsed.body);
  if ('error' in checked) return checked.error;
  try {
    return json({ ok: true, briefing: await makeBriefing(checked.scenario) });
  } catch {
    return fail('INTERNAL_ERROR', 'The briefing could not be written safely.', 500);
  }
}
