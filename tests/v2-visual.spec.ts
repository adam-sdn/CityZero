import { expect, test, type Page, type Locator } from '@playwright/test';
import { RUNTIME_AGENT_KINDS, type SimulationApiResponse, type SimulationCommand, type SnapshotResponse } from '../src/contracts';

async function openCity(page: Page) {
  // Preserve the original laboratory acceptance cases explicitly. Leeds has its
  // own real-renderer tests; this fixture does not masquerade as geographic data.
  const fixture = await (await page.request.get('/api/simulation?geography=schematic')).json() as SnapshotResponse;
  expect(fixture.ok).toBe(true);
  await page.addInitScript((runId) => sessionStorage.setItem('cityzero:run-id', runId), fixture.state.runId);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'City command centre', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Simulation schematic', exact: true }).click();
}
async function send(page: Page, type: SimulationCommand['type'], button: Locator): Promise<SnapshotResponse> {
  const pending = page.waitForResponse((response) => response.url().includes('/api/simulation')
    && response.request().method() === 'POST' && response.request().postDataJSON().type === type);
  await button.click();
  const response = await pending;
  const body = await response.json() as SimulationApiResponse;
  expect(response.status()).toBe(200);
  expect(body.ok).toBe(true);
  if (!body.ok) throw new Error(body.error.message);
  await expect(page.getByRole('button', { name: 'Reset city', exact: true })).toBeEnabled();
  return body;
}

function luminance(rgb: number[]) {
  return rgb.map((value) => value / 255).map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((total, value, index) => total + value * [.2126, .7152, .0722][index], 0);
}
function contrast(foreground: number[], background: number[]) {
  const [low, high] = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
  return (high + .05) / (low + .05);
}

test('V2 independent: permanent palette, readable primary controls and desktop map hierarchy', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openCity(page);
  const identity = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return ['--color-primary', '--color-background', '--color-surface', '--color-highlight', '--color-text'].map((name) => style.getPropertyValue(name).trim().toUpperCase());
  });
  expect(identity).toEqual(['#087F8C', '#071522', '#14283A', '#B7E5E5', '#E8F1F5']);
  const colours = await page.locator('.button.primary').first().evaluate((element) => {
    const css = getComputedStyle(element);
    return { fg: css.color.match(/[\d.]+/g)!.slice(0, 3).map(Number), bg: css.backgroundColor.match(/[\d.]+/g)!.slice(0, 3).map(Number) };
  });
  expect(contrast(colours.fg, colours.bg)).toBeGreaterThanOrEqual(4.5);
  const samples = await page.evaluate(() => {
    const parse = (value: string): number[] => value.match(/[\d.]+/g)!.map(Number);
    const blend = (top: number[], bottom: number[]) => top.slice(0, 3).map((value, index) => value * (top[3] ?? 1) + bottom[index] * (1 - (top[3] ?? 1)));
    return ['.app-footer', '.event-source', '.agent-role', '.panel-note', '.field-label', '.asset-name-button', '.button.primary'].map((selector) => {
      const element = document.querySelector(selector)!;
      const chain: Element[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) chain.unshift(node);
      let background = [0, 0, 0];
      for (const node of chain) background = blend(parse(getComputedStyle(node).backgroundColor), background);
      return { selector, background, foreground: blend(parse(getComputedStyle(element).color), background) };
    });
  });
  for (const sample of samples) expect(contrast(sample.foreground, sample.background), `${sample.selector} composited text contrast`).toBeGreaterThanOrEqual(4.5);
  const map = await page.locator('.map-stage').boundingBox();
  const controls = await page.locator('.side-column').boundingBox();
  expect(map!.width).toBeGreaterThan(controls!.width * 1.7);
  expect(map!.height).toBeGreaterThanOrEqual(500);
  await expect(page.getByRole('button', { name: 'Trigger cascade scenario', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath('v2-desktop-healthy.png'), fullPage: true });
});

test('V2 independent: cascade controls commit truthful multi-domain state and reset cleanly', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.install({ time: new Date('2026-12-06T21:00:00Z') });
  await openCity(page);
  await page.clock.pauseAt(new Date('2026-12-06T21:01:00Z'));
  await send(page, 'start', page.getByRole('button', { name: 'Run simulation', exact: true }));
  const result = await send(page, 'cascade', page.getByRole('button', { name: 'Trigger cascade scenario', exact: true }));
  expect(result.state.scenario.id).toBe('dual-bank-cascade');
  expect(result.state.incidents.filter((incident) => incident.status === 'active')).toHaveLength(2);
  expect(result.state.agentReports.map((report) => report.agentId)).toEqual([...RUNTIME_AGENT_KINDS]);
  expect(result.outcomes.some((outcome) => outcome.status === 'applied')).toBe(true);
  const city = (await send(page, 'pause', page.getByRole('button', { name: 'Pause', exact: true }))).state;
  for (const facility of city.facilities) {
    const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: facility.name, exact: true }) });
    await expect(row.getByText(facility.status, { exact: true })).toBeVisible();
  }
  const available = city.resources.filter((unit) => unit.status === 'available').length;
  await expect(page.getByRole('region', { name: 'Response resources', exact: true }).locator('.metric-value')).toHaveText(String(available));
  await page.locator('#agents .agent-row-button').first().click();
  await expect(page.locator('#agents .agent-report')).toContainText('deterministic');
  const proposal = city.agentReports.find((report) => report.agentId === 'emergency')!.proposals[0];
  const outcome = [...city.actionOutcomes].reverse().find((entry) => entry.actionId === proposal.id)!;
  expect(proposal).toBeTruthy();
  const detail = page.locator('#agents .proposal-detail').first();
  await expect(detail).toContainText(proposal.reason);
  await expect(detail).toContainText(proposal.expectedImpact);
  await expect(detail.locator('.proposal-outcome')).toContainText(outcome.message);
  await expect(detail.locator('.proposal-outcome')).toContainText(outcome.status === 'applied' ? 'Applied by simulation' : 'Rejected by simulation');
  await expect(page.locator('#agents .assessment-context')).toContainText('not measured results');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath('v2-desktop-cascade.png'), fullPage: true });
  const reset = await send(page, 'reset', page.getByRole('button', { name: 'Reset city', exact: true }));
  expect(reset.state.incidents).toEqual([]);
  await expect(page.getByText('City ready', { exact: true })).toBeVisible();
});

test('V2 independent: compact/mobile reflow, keyboard inspection and reduced motion', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCity(page);
  for (const width of [960, 720, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${width}px document overflow`).toBe(true);
    expect(await page.locator('.operations-grid').evaluate((element) => Array.from(element.children).map((child) => child.className))).toEqual(['map-column', 'side-column', 'map-details']);
    const crisis = await page.locator('.side-column').boundingBox();
    const evidence = await page.locator('.map-details').boundingBox();
    expect(crisis!.y).toBeLessThan(evidence!.y);
    const cascade = page.getByRole('button', { name: 'Trigger cascade scenario', exact: true });
    await cascade.scrollIntoViewIfNeeded();
    const rect = await cascade.boundingBox();
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 1);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: testInfo.outputPath(`v2-reflow-${width}.png`), fullPage: true });
  }
  const district = page.getByRole('button', { name: /^Northbank, flood 0 percent/ });
  await district.focus();
  await district.press('Enter');
  await expect(page.locator('.asset-detail')).toContainText('Northbank');
  await expect(page.getByRole('button', { name: 'Close district details', exact: true })).toBeVisible();
  const style = await page.getByRole('button', { name: 'Trigger cascade scenario', exact: true }).evaluate((element) => {
    const css = getComputedStyle(element); return { transition: css.transitionDuration, animation: css.animationName };
  });
  expect(style.transition.split(',').every((duration) => parseFloat(duration) === 0)).toBe(true);
  expect(style.animation).toBe('none');
});
