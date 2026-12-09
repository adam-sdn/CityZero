import { CityzeroCoordinator } from '@/application';
import type { SimulationApiResponse } from '@/contracts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const host = globalThis as typeof globalThis & { cityzeroCoordinator?: CityzeroCoordinator };
const coordinator = host.cityzeroCoordinator ??= new CityzeroCoordinator();
const headers = { 'Cache-Control': 'no-store, max-age=0' };
const MAX_COMMAND_BYTES = 16_384;

/** Bound bytes while reading, before decoding or parsing untrusted JSON. */
async function readCommand(request: Request): Promise<string | Response> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_COMMAND_BYTES) {
        void reader.cancel().catch(() => undefined);
        return json({ ok: false, error: { code: 'BODY_TOO_LARGE', message: 'Command exceeds the size limit.' } }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return json({ ok: false, error: { code: 'BODY_READ_FAILED', message: 'Command body could not be read as UTF-8. Retry with a complete JSON command.' } }, 400);
  } finally {
    reader.releaseLock();
  }
}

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
  const geography = url.searchParams.get('geography') ?? 'schematic';
  if (geography !== 'schematic' && geography !== 'leeds') {
    return json({ ok: false, error: { code: 'INVALID_GEOGRAPHY', message: 'Geography must be leeds or schematic.' } }, 400);
  }
  return json({ ok: true, state: coordinator.create(seed, undefined, geography), outcomes: [] });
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
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return json({ ok: false, error: { code: 'CONTENT_TYPE', message: 'Send an application/json command.' } }, 415);
  }
  const body = await readCommand(request);
  if (body instanceof Response) return body;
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
