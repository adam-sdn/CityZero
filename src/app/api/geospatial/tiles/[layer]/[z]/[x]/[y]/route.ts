import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

export const runtime = 'nodejs';
const layers = new Set(['buildings', 'roads', 'railways', 'water', 'parks', 'facilities']);
type TileParams = { layer: string; z: string; x: string; y: string };

/** Serve only generated local tiles: no proxying, arbitrary paths or paid service. */
export async function GET(request: Request, context: { params: Promise<TileParams> }) {
  const { layer, z, x, y } = await context.params;
  if (!layers.has(layer) || ![z, x, y].every(value => /^\d{1,5}$/.test(value))) {
    return Response.json({ error: 'Invalid tile coordinates or layer.' }, { status: 400 });
  }
  const zoom = Number(z), column = Number(x), row = Number(y);
  if (zoom < 10 || zoom > 14 || column >= 2 ** zoom || row >= 2 ** zoom) {
    return Response.json({ error: 'Tile coordinates are outside the supported range.' }, { status: 400 });
  }
  const version = new URL(request.url).searchParams.get('v');
  if (version !== null && !/^[a-f0-9]{16}$/.test(version)) return Response.json({ error: 'Invalid tile version.' }, { status: 400 });
  // Keep the compatibility endpoint aligned with the same deployable versioned
  // asset set used directly by MapLibre. Clean deployments do not have ignored
  // `data/geospatial/tiles` build output.
  const base = join(process.cwd(), 'public/geospatial/tiles');
  const path = join(version ? join(base, version) : base, layer, String(zoom), String(column), `${row}.pbf.gz`);
  try {
    // Cached tiles are compressed on disk. Send protobuf bytes and let the HTTP
    // server own transport compression; a manually encoded Response loses its
    // encoding header at this framework boundary while retaining the gzip body.
    const bytes = gunzipSync(await readFile(path), { maxOutputLength: 16 * 1024 * 1024 });
    return new Response(bytes, { headers: { 'Content-Type': 'application/vnd.mapbox-vector-tile',
      'Cache-Control': 'public, max-age=3600',
      'X-Data-Source': 'OpenStreetMap contributors; ODbL-1.0' } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 204 });
    return Response.json({ error: 'Local geographical tile could not be read.' }, { status: 500 });
  }
}
