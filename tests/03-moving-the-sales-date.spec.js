const { test, expect } = require('@playwright/test');
const { openApp, chooseGenres, show } = require('./helpers');

test('slide through the sales, and watch a show heat up', async ({ page }) => {
  await openApp(page);
  await chooseGenres(page, ['Spoken Word']);
  const heat = async () => Number((await show(page, 'The Electric Lies').getByRole('img', { name: /^Heat/ }).getAttribute('aria-label')).match(/\d+/)[0]);
  const now = await heat();
  expect(now).toBeGreaterThan(55);
  await page.getByLabel('Sales as of').fill('10');
  await expect(page.getByText('Sat 6 Jun', { exact: false })).toBeVisible();
  await expect.poll(() => heat()).toBeLessThan(now);
  await expect(show(page, 'The Electric Lies')).not.toContainText('Sold out on your dates');
});
