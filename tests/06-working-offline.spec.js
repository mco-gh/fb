const { test, expect } = require('@playwright/test');
const { openApp, chooseGenres, shows } = require('./helpers');

test.use({ serviceWorkers: 'allow' });

test('the shows can be browsed without a network', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready); // the offline copy is saved
  await context.setOffline(true);
  await page.reload();
  await expect(shows(page)).toHaveCount(40);
  await chooseGenres(page, ['Spoken Word']);
  await page.getByRole('searchbox', { name: 'Search' }).fill('polite');
  await expect(shows(page)).toHaveText(['The Polite Lies']);
});
