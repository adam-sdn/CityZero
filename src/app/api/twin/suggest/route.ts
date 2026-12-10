import { readJson, scenarioFrom, json, fail } from '@/application/twin-http';
import { suggestInterventions } from '@/mobility/engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if ('error' in parsed) return parsed.error;
  const checked = scenarioFrom(parsed.body);
  if ('error' in checked) return checked.error;
  try {
    return json({ ok: true, suggestions: suggestInterventions(checked.scenario) });
  } catch {
    return fail('INTERNAL_ERROR', 'The what-if model failed safely.', 500);
  }
}
