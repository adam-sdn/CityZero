import { readJson, scenarioFrom, json, fail } from '@/application/twin-http';
import { runAssistant } from '@/agents/assistant';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await readJson(request, 24_000);
  if ('error' in parsed) return parsed.error;
  const checked = scenarioFrom(parsed.body);
  if ('error' in checked) return checked.error;
  const message = typeof parsed.body.message === 'string' ? parsed.body.message.trim() : '';
  if (!message || message.length > 600) return fail('INVALID_MESSAGE', 'Ask a question of up to 600 characters.', 400);
  const history = Array.isArray(parsed.body.history)
    ? parsed.body.history.filter((m): m is { role: 'user' | 'assistant'; content: string } =>
      typeof m === 'object' && m !== null && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-6)
    : [];
  try {
    return json({ ok: true, ...(await runAssistant({ message, scenario: checked.scenario, history })) });
  } catch {
    return fail('INTERNAL_ERROR', 'The agents could not answer safely.', 500);
  }
}
