import { validateScenario } from '../mobility/scenario';
import type { Scenario } from '../mobility/types';

const headers = { 'Cache-Control': 'no-store, max-age=0' };

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

export function fail(code: string, message: string, status: number, issues?: string[]) {
  return json({ ok: false, error: { code, message, ...(issues ? { issues } : {}) } }, status);
}

/** Parses a same-origin JSON POST body of at most `limit` bytes, or returns an error response. */
export async function readJson(request: Request, limit = 32_768): Promise<{ body: Record<string, unknown> } | { error: Response }> {
  const origin = request.headers.get('origin');
  const url = new URL(request.url);
  const host = request.headers.get('host') ?? url.host;
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? url.protocol.slice(0, -1);
  if (origin && origin !== `${protocol}://${host}`) return { error: fail('ORIGIN_MISMATCH', 'Requests must come from this application.', 403) };
  if (!request.headers.get('content-type')?.includes('application/json')) return { error: fail('CONTENT_TYPE', 'Send application/json.', 415) };
  const text = await request.text();
  if (text.length > limit) return { error: fail('BODY_TOO_LARGE', 'Request is too large.', 413) };
  try {
    const body = JSON.parse(text);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return { error: fail('INVALID_JSON', 'Body must be a JSON object.', 400) };
    return { body };
  } catch {
    return { error: fail('INVALID_JSON', 'Body must be valid JSON.', 400) };
  }
}

export function scenarioFrom(body: Record<string, unknown>): { scenario: Scenario } | { error: Response } {
  const checked = validateScenario(body.scenario);
  return checked.ok ? { scenario: checked.scenario } : { error: fail('INVALID_SCENARIO', 'The scenario is not valid.', 400, checked.issues) };
}
