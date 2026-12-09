import { expect, test, type Locator, type Page } from '@playwright/test';
import { RUNTIME_AGENT_KINDS, type CityState, type SimulationApiResponse, type SimulationCommand, type SnapshotResponse } from '../src/contracts';

async function openCity(page: Page) {
  // Preserve the original laboratory acceptance cases explicitly. Leeds has its
  // own real-renderer tests; this fixture does not masquerade as geographic data.
  const fixture = await (await page.request.get('/api/simulation?geography=schematic')).json() as SnapshotResponse;
  expect(fixture.ok).toBe(true);
  await page.addInitScript((runId) => sessionStorage.setItem('cityzero:run-id', runId), fixture.state.runId);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'City command centre', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Simulation schematic', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Run simulation', exact: true })).toBeEnabled();
}

async function clickCommand(page: Page, type: SimulationCommand['type'], button: Locator): Promise<SnapshotResponse> {
  const received = page.waitForResponse((response) => {
    if (!response.url().includes('/api/simulation') || response.request().method() !== 'POST') return false;
    try { return JSON.parse(response.request().postData() ?? '{}').type === type; } catch { return false; }
  });
  await button.click();
  const response = await received;
  const body = await response.json() as SimulationApiResponse;
  expect(response.status(), JSON.stringify(body)).toBe(200);
  expect(body.ok, JSON.stringify(body)).toBe(true);
  if (!body.ok) throw new Error(body.error.message);
  await expect(page.getByRole('button', { name: 'Reset city', exact: true })).toBeEnabled();
  return body;
}

test('nine-step gate: real controls, all five agents, authoritative map/panels, recovery and isolated reset', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openCity(page);
  await page.screenshot({ path: testInfo.outputPath('baseline-desktop.png'), fullPage: true });
  const started = await clickCommand(page, 'start', page.getByRole('button', { name: 'Run simulation', exact: true }));
  expect(started.state.status).toBe('running');
  await expect(page.getByText('Simulation running', { exact: true })).toBeVisible();
  await page.getByLabel('Target district').selectOption('northbank');
  const flooded = await clickCommand(page, 'flood', page.getByRole('button', { name: 'Trigger flood event', exact: true }));
  const paused = await clickCommand(page, 'pause', page.getByRole('button', { name: 'Pause', exact: true }));
  expect(flooded.state.incidents.some((incident) => incident.districtId === 'northbank')).toBe(true);
  expect(flooded.state.agentReports.map((report) => report.agentId)).toEqual([...RUNTIME_AGENT_KINDS]);
  expect([...new Set(flooded.outcomes.filter((outcome) => outcome.status === 'applied').map((outcome) => outcome.agentId))].sort()).toEqual([...RUNTIME_AGENT_KINDS].sort());
  expect(flooded.state.roads.some((road) => road.status !== 'open')).toBe(true);
  expect(flooded.state.facilities.some((facility) => facility.status !== 'operational')).toBe(true);
  expect(flooded.state.resources.some((resource) => resource.status === 'deployed')).toBe(true);
  await expect(page.getByText(/active flood incident/)).toBeVisible();
  const north = paused.state.districts.find((district) => district.id === 'northbank')!;
  await expect(page.getByRole('button', { name: new RegExp(`^Northbank, flood ${Math.round(north.floodLevel)} percent`) })).toBeVisible();
  for (const outcome of flooded.outcomes.filter((value) => value.status === 'applied')) {
    const index = RUNTIME_AGENT_KINDS.indexOf(outcome.agentId);
    await expect(page.locator('#agents .agent-row-button').nth(index).locator('.agent-state')).toHaveText('Applied');
  }
  for (const facility of paused.state.facilities) {
    const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: facility.name, exact: true }) });
    await expect(row.getByText(facility.status, { exact: true })).toBeVisible();
  }
  const available = paused.state.resources.filter((resource) => resource.status === 'available').length;
  await expect(page.getByRole('region', { name: 'Response resources', exact: true }).locator('.metric-value')).toHaveText(String(available));
  await page.locator('#agents .agent-row-button').first().click();
  await expect(page.locator('#agents .agent-report')).toContainText('deterministic');
  await expect(page.locator('#agents .agent-report .dependency-note').first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('flood-desktop.png'), fullPage: true });
  let recovered = (await clickCommand(page, 'recover', page.getByRole('button', { name: 'Advance recovery', exact: true }))).state;
  const needsRecovery = (state: CityState) => state.incidents.some((incident) => incident.status !== 'resolved')
    || state.facilities.some((facility) => facility.status !== 'operational') || state.resources.some((resource) => resource.status !== 'available');
  for (let tick = 0; tick < 15 && needsRecovery(recovered); tick++) {
    recovered = (await clickCommand(page, 'step', page.getByRole('button', { name: 'Step', exact: true }))).state;
  }
  expect(needsRecovery(recovered)).toBe(false);
  expect(recovered.districts.every((district) => district.floodLevel === 0)).toBe(true);
  await expect(page.getByText(/active flood incident/)).toHaveCount(0);
  const reset = await clickCommand(page, 'reset', page.getByRole('button', { name: 'Reset city', exact: true }));
  expect(reset.state.runId).not.toBe(recovered.runId);
  expect(reset.state.status).toBe('ready');
  expect(reset.state.incidents).toEqual([]);
  expect(reset.state.actionOutcomes).toEqual([]);
  await expect(page.getByText('City ready', { exact: true })).toBeVisible();
  await expect(page.locator('#agents .agent-state')).toHaveText(['Standby', 'Standby', 'Standby', 'Standby', 'Standby']);
  expect(errors).toEqual([]);
});

test('origin enforcement and a failed command do not create optimistic incident success; refresh and retry recover', async ({ page }) => {
  await openCity(page);
  const runId = await page.evaluate(() => sessionStorage.getItem('cityzero:run-id'));
  expect(runId).toBeTruthy();
  const initial = await (await page.request.get(`/api/simulation?runId=${runId}`)).json() as SnapshotResponse;
  const forbidden = await page.request.post('/api/simulation', {
    headers: { origin: 'https://unrelated.invalid' },
    data: { id: 'browser-cross-origin', runId, expectedRevision: initial.state.revision, type: 'start' },
  });
  expect(forbidden.status()).toBe(403);
  expect((await forbidden.json()).error.code).toBe('ORIGIN_MISMATCH');
  await page.route('**/api/simulation', async (route) => {
    if (route.request().method() === 'POST' && route.request().postDataJSON().type === 'flood') {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'INDEPENDENT_FAILURE', message: 'Independent failure fixture: flood was not applied.' } }) });
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Trigger flood event', exact: true }).click();
  await expect(page.locator('.error-banner[role="alert"]')).toContainText('Independent failure fixture');
  await expect(page.getByText(/active flood incident/)).toHaveCount(0);
  const unchanged = await (await page.request.get(`/api/simulation?runId=${runId}`)).json() as SnapshotResponse;
  expect(unchanged.state).toEqual(initial.state);
  await page.unroute('**/api/simulation');
  await page.getByRole('button', { name: 'Refresh state', exact: true }).click();
  await expect(page.locator('.error-banner[role="alert"]')).toHaveCount(0);
  const retry = await clickCommand(page, 'flood', page.getByRole('button', { name: 'Trigger flood event', exact: true }));
  expect(retry.state.incidents.length).toBeGreaterThan(0);
  await expect(page.getByText(/active flood incident/)).toBeVisible();
});

test('narrow viewport keeps controls usable and map assets support keyboard inspection', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCity(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  const map = page.getByRole('group', { name: 'Interactive city infrastructure map' });
  await expect(map).toBeVisible();
  const district = page.getByRole('button', { name: /^Northbank, flood 0 percent/ });
  await district.focus();
  await district.press('Enter');
  await expect(page.locator('.asset-detail')).toContainText('Northbank');
  await page.getByRole('button', { name: 'Close district details', exact: true }).click();
  const facility = page.getByRole('button', { name: /^Northbank Substation, operational/ });
  await facility.focus();
  await facility.press('Space');
  await expect(page.locator('.asset-detail')).toContainText('Northbank Substation');
  const before = await map.getAttribute('viewBox');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(map).not.toHaveAttribute('viewBox', before!);
  await page.getByRole('button', { name: 'Fit city to map', exact: true }).click();
  await expect(map).toHaveAttribute('viewBox', before!);
  await page.getByRole('button', { name: 'Close facility details', exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath('narrow-keyboard.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('a hanging initial snapshot reaches its deadline, releases reconnect and then loads successfully', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-06T17:00:00Z') });
  let held = 0;
  await page.route('**/api/simulation**', () => { held++; });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bringing the city online', exact: true })).toBeVisible();
  await expect.poll(() => held).toBeGreaterThan(0);
  const aborted = page.waitForEvent('requestfailed', (request) => request.url().includes('/api/simulation'));
  await page.clock.fastForward(12_001);
  await aborted;
  await expect(page.getByRole('heading', { name: 'Connection interrupted', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnect to city', exact: true })).toBeEnabled();
  await page.unroute('**/api/simulation**');
  await page.getByRole('button', { name: 'Reconnect to city', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'City command centre', exact: true })).toBeVisible();
});

test('a hanging mutation aborts at its deadline and dismissal cannot bypass reconciliation or resume autoplay', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-06T17:00:00Z') });
  await openCity(page);
  await page.clock.pauseAt(new Date('2026-12-06T17:01:00Z'));
  await clickCommand(page, 'start', page.getByRole('button', { name: 'Run simulation', exact: true }));
  let held = false;
  let stepRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/simulation') && request.postDataJSON().type === 'step') stepRequests++;
  });
  await page.route('**/api/simulation', async (route) => {
    if (route.request().method() === 'POST' && route.request().postDataJSON().type === 'flood') held = true;
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Trigger flood event', exact: true }).click();
  await expect.poll(() => held).toBe(true);
  await expect(page.getByRole('button', { name: 'Reset city', exact: true })).toBeDisabled();
  const aborted = page.waitForEvent('requestfailed', (request) => request.method() === 'POST' && request.url().includes('/api/simulation'));
  await page.clock.runFor(12_001);
  await aborted;
  const banner = page.locator('.error-banner[role="alert"]');
  await expect(banner).toContainText('did not confirm');
  await expect(page.getByRole('button', { name: 'Reset city', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Refresh state', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Step', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Dismiss error', exact: true }).click();
  await expect(banner).toContainText('Refresh');
  await page.clock.runFor(5_500);
  expect(stepRequests).toBe(0);
  await expect(page.getByRole('button', { name: 'Trigger flood event', exact: true })).toBeDisabled();
  await page.unroute('**/api/simulation');
  await page.getByRole('button', { name: 'Refresh state', exact: true }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Step', exact: true })).toBeEnabled();
  await clickCommand(page, 'pause', page.getByRole('button', { name: 'Pause', exact: true }));
  expect(stepRequests).toBe(0);
});

test('a committed command with a lost response is reconciled without replaying the mutation', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-06T17:00:00Z') });
  await openCity(page);
  await page.clock.pauseAt(new Date('2026-12-06T17:01:00Z'));
  await clickCommand(page, 'start', page.getByRole('button', { name: 'Run simulation', exact: true }));
  let floodRequests = 0;
  let stepRequests = 0;
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().includes('/api/simulation')) return;
    const type = request.postDataJSON().type;
    if (type === 'flood') floodRequests++;
    if (type === 'step') stepRequests++;
  });
  let record!: (value: SnapshotResponse) => void;
  const committed = new Promise<SnapshotResponse>((resolve) => { record = resolve; });
  await page.route('**/api/simulation', async (route) => {
    if (route.request().method() === 'POST' && route.request().postDataJSON().type === 'flood') {
      const response = await route.fetch();
      record(await response.json() as SnapshotResponse);
      await route.abort('failed');
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Trigger flood event', exact: true }).click();
  const actual = await committed;
  expect(actual.ok).toBe(true);
  expect(actual.state.incidents.length).toBeGreaterThan(0);
  const banner = page.locator('.error-banner[role="alert"]');
  await expect(banner).toContainText('did not confirm');
  await expect(page.getByText(/active flood incident/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Dismiss error', exact: true }).click();
  await page.clock.runFor(5_500);
  expect(stepRequests).toBe(0);
  expect(floodRequests).toBe(1);
  await page.unroute('**/api/simulation');
  await page.getByRole('button', { name: 'Refresh state', exact: true }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.getByText(/active flood incident/)).toBeVisible();
  await page.clock.runFor(1_900);
  await expect.poll(() => stepRequests).toBe(1);
  await clickCommand(page, 'pause', page.getByRole('button', { name: 'Pause', exact: true }));
  expect(floodRequests).toBe(1);
});
