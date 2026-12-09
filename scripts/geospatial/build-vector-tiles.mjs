/** Local, reproducible borough tiles. Run after ingest.py; no network access. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { gzipSync } from 'node:zlib';
import geojsonvt from 'geojson-vt';
import vtpbf from 'vt-pbf';

const root = resolve(import.meta.dirname, '../..');
const processed = join(root, 'data/geospatial/processed');
const publicDir = join(root, 'public/geospatial');
const boundary = JSON.parse(await readFile(join(publicDir, 'leeds-boundary.geojson'), 'utf8'));
const bounds = boundary.bbox;
if (!Array.isArray(bounds) || bounds.length !== 4) throw new Error('Verified Leeds bounds required');
const names = ['buildings', 'roads', 'railways', 'water', 'parks', 'facilities'];
const sourceHashes = {};
for (const name of names) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(processed, `${name}.geojson`))) hash.update(chunk);
  sourceHashes[name] = hash.digest('hex');
}
// Include the build recipe, so changed processing cannot reuse a stale tile URL.
const recipeHash = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const dataVersion = createHash('sha256').update(JSON.stringify({ sourceHashes, recipeHash })).digest('hex').slice(0, 16);
// Publish versioned static tiles with the application. Previously these lived
// under ignored `data/`, so clean Vercel builds served 204 for every missing tile.
const output = join(publicDir, 'tiles', dataVersion);
const keep = new Set(['source_id', 'name', 'kind', 'source', 'osm_id', 'osm_type', 'verified_geography',
  'height_m', 'height_source', 'height_is_estimated', 'levels', 'ground_elevation_m',
  'ground_elevation_source', 'surface_elevation_m', 'highway', 'railway', 'waterway', 'amenity', 'emergency']);
const manifest = { version: 1, data_version: dataVersion, recipe_sha256: recipeHash, bounds, minzoom: 10, maxzoom: 14,
  tiles: [`/geospatial/tiles/${dataVersion}/{layer}/{z}/{x}/{y}.pbf.gz`],
  attribution: '© OpenStreetMap contributors', licence: 'ODbL-1.0',
  licence_url: 'https://www.openstreetmap.org/copyright',
  coverage: 'OSM features clipped to official Leeds E08000035; source completeness varies', layers: {} };
const catalogue = { coverage: 'Bounded named feature selection; full geography is available through map tiles', layers: {} };
function xy(lon, lat, z) {
  const n = 2 ** z;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)];
}
await mkdir(output, { recursive: true });
for (const name of names) {
  const input = await readFile(join(processed, `${name}.geojson`));
  const sourceHash = createHash('sha256').update(input).digest('hex');
  let data = JSON.parse(input.toString('utf8'));
  if (!data.features?.length) throw new Error(`Missing actual features: ${name}`);
  data.features = data.features.map((f, id) => ({ type: 'Feature', id, geometry: f.geometry,
    properties: Object.fromEntries(Object.entries(f.properties).filter(([key, value]) => keep.has(key) && value !== null && ['number', 'string', 'boolean'].includes(typeof value))) }));
  catalogue.layers[name] = { type: 'FeatureCollection', features: name === 'facilities' ? data.features :
    data.features.filter(f => f.properties.name).slice(0, name === 'buildings' ? 500 : 100) };
  const count = data.features.length;
  let index = new geojsonvt(data, { maxZoom: 14, indexMaxZoom: 5, indexMaxPoints: 100000, tolerance: 1.5, extent: 4096, buffer: 64 });
  let tileCount = 0, bytes = 0;
  for (let z = 10; z <= 14; z++) {
    const [west, north] = xy(bounds[0], bounds[3], z);
    const [east, south] = xy(bounds[2], bounds[1], z);
    for (let x = west; x <= east; x++) {
      const dir = join(output, name, String(z), String(x));
      await mkdir(dir, { recursive: true });
      for (let y = north; y <= south; y++) {
        const tile = index.getTile(z, x, y);
        if (!tile?.features.length) continue;
        const encoded = gzipSync(vtpbf.fromGeojsonVt({ [name]: tile }));
        await writeFile(join(dir, `${y}.pbf.gz`), encoded);
        bytes += encoded.length; tileCount++;
      }
    }
  }
  manifest.layers[name] = { features: count, source_sha256: sourceHash, tiles: tileCount, bytes };
  console.log(JSON.stringify({ layer: name, ...manifest.layers[name] }));
  index = null; data = null;
  global.gc?.();
}
await writeFile(join(publicDir, 'feature-catalog.json'), JSON.stringify(catalogue));
await writeFile(join(publicDir, 'vector-tiles.json'), JSON.stringify(manifest, null, 2));
console.log('Full-borough vector tile delivery ready as versioned, deployable static assets.');
