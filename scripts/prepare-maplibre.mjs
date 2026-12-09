/** Preserve MapLibre's worker as a same-origin, version-matched module. */
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const source = join(root, 'node_modules/maplibre-gl');
const { version } = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Unsupported MapLibre version path');
const target = join(root, 'public/vendor/maplibre', version);
await mkdir(target, { recursive: true });
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  await copyFile(join(source, 'dist', file), join(target, file));
}
await copyFile(join(source, 'LICENSE.txt'), join(target, 'LICENSE.txt'));
console.log(`Prepared same-origin MapLibre ${version} worker and licence.`);
