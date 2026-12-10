import { expect, test } from '@playwright/test';

test('the Leeds twin loads the 3D map, reacts to scenarios and answers questions', async ({ page }) => {
  // About 31,000 real building footprints: CI browsers without a GPU draw them slowly.
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'City scorecard' })).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });

  const delay = page.locator('[data-kpi="averageDelayPercent"] strong');
  await expect(delay).not.toHaveText('–');
  const before = Number((await delay.innerText()).replace(/\D/g, ''));
  await page.getByRole('button', { name: 'Headrow roadworks' }).click();
  await expect(page.getByText('Roadworks: The Headrow')).toBeVisible();
  await expect.poll(async () => Number((await delay.innerText()).replace(/\D/g, ''))).toBeGreaterThan(before);

  await page.getByRole('tab', { name: 'Route planner' }).click();
  await page.locator('#tw-from').selectOption('bus-station');
  await page.locator('#tw-to').selectOption('kirkstall-road');
  await page.getByRole('button', { name: 'Find the best route' }).click();
  await expect(page.locator('.tw-route-card')).toContainText('Leeds Bus Station');

  await page.getByRole('tab', { name: 'Ask the agents' }).click();
  await page.getByLabel('Ask the agents').fill('Fastest ambulance route from Leeds Station to St James');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.tw-msg.assistant').last()).toContainText('Healthcare');

  await page.getByRole('tab', { name: 'Briefing' }).click();
  await page.getByRole('button', { name: 'Write a council briefing' }).click();
  await expect(page.locator('.tw-brief-doc')).toContainText('Recommended actions');
  expect(errors).toEqual([]);
});
