import { expect, test, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { SimulationApiResponse, SimulationCommand, SnapshotResponse } from '../src/contracts';

async function openLeeds(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const started = Date.now();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'City command centre', exact: true })).toBeVisible();
  await Promise.race([
    expect(page.locator('.leeds-geography')).toHaveAttribute('data-map-ready', 'true', { timeout: 60_000 }),
    page.locator('.leeds-map-message[role=alert]').waitFor({ state: 'visible', timeout: 60_000 }).then(async () => {
      throw new Error(`Actual Leeds renderer error: ${await page.locator('.leeds-map-message[role=alert]').textContent()}`);
    }),
  ]);
  await expect(page.getByRole('region', { name: 'Interactive 3D map of Leeds', exact: true }).locator('canvas')).toBeVisible();
  await expect(page.getByLabel('Map camera position')).toContainText(/Ground -?\d[\d,.]* m/, { timeout: 60_000 });
  const ground = await page.getByLabel('Map camera position').textContent();
  const elevation = Number(ground!.match(/Ground (-?[\d,.]+) m/)![1].replaceAll(',', ''));
  expect(elevation).toBeGreaterThan(10);
  expect(elevation).toBeLessThan(200);
  const readinessMs = Date.now() - started;
  console.log(`Leeds QA local renderer readiness: ${readinessMs}ms (single-run observation, not benchmark)`);
  expect(readinessMs).toBeLessThan(60_000);
}
async function send(page: Page, type: SimulationCommand['type'], button: Locator): Promise<SnapshotResponse> {
  const pending = page.waitForResponse((response) => response.url().includes('/api/simulation') && response.request().method() === 'POST' && response.request().postDataJSON().type === type);
  await button.click();
  const response = await pending;
  const body = await response.json() as SimulationApiResponse;
  expect(response.status()).toBe(200);
  if (!body.ok) throw new Error(body.error.message);
  await expect(page.getByRole('button', { name: 'Reset city', exact: true })).toBeEnabled();
  return body;
}

test('Leeds QA: actual MapLibre worker, terrain, camera, local tiles and borough coverage', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  const requests: string[] = [];
  const assets: string[] = [];
  const failedTiles: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => requests.push(request.url()));
  page.on('response', (response) => {
    if (response.ok()) assets.push(response.url());
    if (!response.ok() && /\/(geospatial\/tiles|geospatial\/terrain)\//.test(response.url())) failedTiles.push(`${response.status()} ${response.url()}`);
  });
  const overviewLoaded = page.waitForResponse((response) => response.url().endsWith('/geospatial/overview.geojson') && response.ok());
  await openLeeds(page);
  expect(assets.some((url) => /\/vendor\/maplibre\/[\d.]+\/maplibre-gl-worker\.mjs$/.test(url))).toBe(true);
  expect(assets.some((url) => /\/geospatial\/tiles\/[a-f0-9]{16}\/buildings\/\d+\/\d+\/\d+\.pbf\.gz$/.test(url))).toBe(true);
  expect(assets.some((url) => /\/geospatial\/terrain\/.+\.png$/.test(url))).toBe(true);
  const metadata = await (await page.request.get('/geospatial/vector-tiles.json')).json();
  const tileUrl = (layer: string, z: number, x: number, y: number) => metadata.tiles[0]
    .replace('{layer}', layer).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  const actualTile = await page.request.get(tileUrl('buildings', 14, 8121, 5275));
  expect(actualTile.status()).toBe(200);
  expect(actualTile.headers()['content-encoding']).toBe('gzip');
  expect(actualTile.headers()['content-type']).toContain('application/vnd.mapbox-vector-tile');
  const decoded = new VectorTile(new PbfReader(await actualTile.body()));
  expect(decoded.layers.buildings.length).toBeGreaterThan(0);
  const largeResponse = await page.request.get(tileUrl('buildings', 11, 1015, 659));
  expect(largeResponse.status()).toBe(200);
  const largeBody = await largeResponse.body();
  const expectedBody = gunzipSync(readFileSync(`public/geospatial/tiles/${metadata.data_version}/buildings/11/1015/659.pbf.gz`));
  const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  expect(largeBody.length).toBeGreaterThan(8 * 1024 * 1024);
  expect(largeBody.length).toBeLessThanOrEqual(16 * 1024 * 1024);
  expect(sha(largeBody)).toBe(sha(expectedBody));
  expect(new VectorTile(new PbfReader(largeBody)).layers.buildings.length).toBeGreaterThan(0);
  await expect(page.getByLabel('Map camera position')).toContainText('Tilt 55°');
  await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-initial-3d.png') });
  const camera = page.getByLabel('Map camera position');
  const before = await camera.textContent();
  await page.getByRole('button', { name: 'Rotate map right', exact: true }).click();
  await expect(camera).not.toHaveText(before!);
  await expect(camera).toContainText('Bearing 5°');
  const zoomBefore = await camera.textContent();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(camera).not.toHaveText(zoomBefore!);
  await page.getByRole('button', { name: 'Top-down view', exact: true }).click();
  await expect(camera).toContainText('Tilt 0°');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath('leeds-centre-3d.png'), fullPage: true });
  await page.getByRole('button', { name: 'Leeds boundary', exact: true }).click();
  await expect(camera).toContainText('Tilt 0°');
  await expect.poll(async () => parseFloat((await camera.textContent())!.match(/Zoom ([\d.]+)/)![1])).toBeLessThan(12);
  expect((await overviewLoaded).status()).toBe(200);
  await (await overviewLoaded).finished();
  await page.waitForTimeout(500); // paint the low-zoom generalized source after framing
  await expect(page.locator('#leeds-map-summary')).toContainText('generalized source roads');
  await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-borough.png') });
  await expect(page.getByLabel('Geographic data attribution')).toContainText('OpenStreetMap contributors');
  await expect(page.getByLabel('Geographic data attribution')).toContainText('Environment Agency');
  await expect(page.locator('#leeds-map-summary')).toContainText('synthetic');
  expect(requests.filter((url) => /^https?:/.test(url) && !url.startsWith('http://127.0.0.1:3000/'))).toEqual([]);
  expect(failedTiles).toEqual([]);
  expect(errors).toEqual([]);
});

test('Leeds QA: keyboard building selection, height provenance, layers and official-risk separation', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openLeeds(page);
  await page.locator('.leeds-map-options > summary').click();
  const catalog = JSON.parse(readFileSync('public/geospatial/feature-catalog.json', 'utf8'));
  const feature = catalog.layers.buildings.features[0];
  const sourceId = feature.properties.source_id;
  await page.getByLabel('Find by name or source ID', { exact: true }).fill(sourceId);
  const choice = page.getByRole('list', { name: 'Geographic feature alternative' }).getByRole('button');
  await expect(choice).toHaveCount(1);
  await choice.focus();
  await choice.press('Enter');
  const details = page.getByRole('region', { name: 'Selected geographic feature', exact: true });
  await expect(details).toContainText(sourceId);
  await expect(details).toContainText('Height source');
  await expect(details).toContainText(feature.properties.height_is_estimated ? 'Estimated' : 'not independently surveyed');
  await expect(page.getByLabel('Map camera position')).toContainText('Zoom 16.5');
  // The chosen source polygon contains its bounding-box centre; at this camera
  // scale its nine-metre roof projects just above the centre ground position.
  await page.waitForTimeout(300); // allow new overzoomed source tiles to finish painting
  await page.getByRole('button', { name: 'Close feature details', exact: true }).click();
  const canvas = page.getByRole('region', { name: 'Interactive 3D map of Leeds', exact: true }).locator('canvas');
  const size = await canvas.boundingBox();
  for (const dy of [-8, -4, -12, 0, -16]) {
    await canvas.click({ position: { x: size!.width / 2, y: size!.height / 2 + dy } });
    if (await details.isVisible() && (await details.textContent())!.includes(sourceId)) break;
  }
  await expect(details).toContainText(sourceId);
  await expect(details).toContainText('Building height');
  const buildings = page.getByRole('checkbox', { name: '3D buildings', exact: true });
  const rendered = await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-buildings-visible.png') });
  await buildings.uncheck();
  await expect(buildings).not.toBeChecked();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const hidden = await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-buildings-hidden.png') });
  expect(rendered.equals(hidden), 'hiding buildings must change actual map pixels').toBe(false);
  await buildings.check();
  await expect(buildings).toBeChecked();
  const terrain = page.getByRole('checkbox', { name: 'LiDAR terrain', exact: true });
  await terrain.uncheck();
  await expect(page.getByLabel('Map camera position')).toContainText('Ground off');
  await terrain.check();
  await expect(page.getByLabel('Map camera position')).toContainText(/Ground -?\d[\d,.]* m/);
  const risk = page.getByRole('checkbox', { name: 'Official EA flood planning zones', exact: true });
  const loaded = page.waitForResponse((response) => response.url().endsWith('/geospatial/flood-risk.geojson') && response.ok());
  await risk.check();
  expect((await loaded).status()).toBe(200);
  // Chromium may evict this large response from its inspector cache. Verify
  // the same production bytes via APIRequestContext, without replacing UI data.
  const payload = await (await page.request.get('/geospatial/flood-risk.geojson')).json();
  expect(payload.features).toHaveLength(2409);
  await expect(page.locator('.leeds-data-note').first()).not.toContainText('Loading official EA planning zones');
  await expect(page.locator('.leeds-data-note').first()).toContainText('separate static layer');
  await expect(page.locator('.leeds-data-note').first()).toContainText('not an official flood-risk forecast');
  const heritageLoaded = page.waitForResponse((response) => response.url().endsWith('/geospatial/heritage.geojson') && response.ok());
  await page.getByRole('checkbox', { name: 'Historic England listing points', exact: true }).check();
  expect((await heritageLoaded).status()).toBe(200);
  expect((await (await page.request.get('/geospatial/heritage.geojson')).json()).features).toHaveLength(2369);
  await expect(page.getByLabel('Geographic data attribution')).toContainText('Historic England');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath('leeds-selected-building-risk.png'), fullPage: true });
});

test('Leeds QA: geographic incident integration, authoritative AI source context and mobile usability', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openLeeds(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await send(page, 'start', page.getByRole('button', { name: 'Run simulation', exact: true }));
  const crisis = await send(page, 'cascade', page.getByRole('button', { name: 'Trigger cascade scenario', exact: true }));
  expect(crisis.state.geography?.mode).toBe('leeds');
  expect(crisis.state.agentReports).toHaveLength(5);
  expect(crisis.state.agentReports.every((report) => report.observations.some((text) => text.includes('Verified hospital source identities')))).toBe(true);
  const paused = await send(page, 'pause', page.getByRole('button', { name: 'Pause', exact: true }));
  expect(paused.state.incidents.length).toBeGreaterThanOrEqual(2);
  await page.locator('#agents .agent-row-button').first().click();
  await expect(page.locator('#agents .agent-report')).toContainText('deterministic');
  await expect(page.getByText('Leeds-linked exercise.', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Centre detail', exact: true }).click();
  await expect(page.getByLabel('Map camera position')).not.toContainText('Zoom 14.8');
  await page.waitForTimeout(350); // paint the newly framed study-area tiles
  const footprint = await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-mobile-flood-footprint.png') });
  await page.getByRole('button', { name: 'Infrastructure', exact: true }).click();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const infrastructure = await page.locator('.leeds-map-stage').screenshot({ path: testInfo.outputPath('leeds-mobile-without-flood-fill.png') });
  expect(footprint.equals(infrastructure), 'visible simulated footprint must change actual map pixels').toBe(false);
  await page.getByRole('button', { name: 'Flood overlay', exact: true }).click();
  await page.locator('.leeds-map-options > summary').click();
  await expect(page.locator('.leeds-data-note').first()).toContainText('350m river/canal');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath('leeds-mobile-cascade.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  const reset = await send(page, 'reset', page.getByRole('button', { name: 'Reset city', exact: true }));
  expect(reset.state.geography?.mode).toBe('leeds');
  expect(reset.state.incidents).toEqual([]);
  expect(errors).toEqual([]);
});
