import { CityzeroCoordinator } from '@/application';
import type { SimulationApiResponse } from '@/contracts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const host = globalThis as typeof globalThis & { cityzeroCoordinator?: CityzeroCoordinator };
const coordinator = host.cityzeroCoordinator ??= new CityzeroCoordinator();
const headers = { 'Cache-Control': 'no-store, max-age=0' };

function json(data: SimulationApiResponse, status = 200) {
  return Response.json(data, { status, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const runId = url.searchParams.get('runId');
  if (runId) {
    const state = coordinator.get(runId);
    return state ? json({ ok: true, state, outcomes: [] }) :
      json({ ok: false, error: { code: 'RUN_NOT_FOUND', message: 'Local session ended. Start a new simulation.' } }, 404);
  }
  const seed = Number(url.searchParams.get('seed') ?? 42);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) {
    return json({ ok: false, error: { code: 'INVALID_SEED', message: 'Seed must be an unsigned 32-bit integer.' } }, 400);
  }
  return json({ ok: true, state: coordinator.create(seed), outcomes: [] });
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  // Next may canonicalise Request.url to localhost while the browser uses 127.0.0.1.
  // Compare the public Host header, retaining strict protocol/host origin checks.
  const url = new URL(request.url);
  const publicHost = request.headers.get('host') ?? url.host;
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? url.protocol.slice(0, -1);
  if (origin && origin !== `${protocol}://${publicHost}`) {
    return json({ ok: false, error: { code: 'ORIGIN_MISMATCH', message: 'Commands must originate from this application.' } }, 403);
  }
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return json({ ok: false, error: { code: 'CONTENT_TYPE', message: 'Send an application/json command.' } }, 415);
  }
  const body = await request.text();
  if (body.length > 16384) {
    return json({ ok: false, error: { code: 'BODY_TOO_LARGE', message: 'Command exceeds the size limit.' } }, 413);
  }
  let input: unknown;
  try { input = JSON.parse(body); } catch {
    return json({ ok: false, error: { code: 'INVALID_JSON', message: 'Command body must contain valid JSON.' } }, 400);
  }
  try {
    const response = await coordinator.execute(input);
    const status = response.ok ? 200 :
      response.error.code === 'RUN_NOT_FOUND' ? 404 :
      ['STALE_REVISION', 'WRONG_RUN', 'DUPLICATE_ID'].includes(response.error.code) ? 409 : 400;
    return json(response, status);
  } catch {
    return json({ ok: false, error: { code: 'INTERNAL_ERROR', message: 'The local simulation request failed safely.' } }, 500);
  }
}
