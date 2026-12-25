const { test, expect } = require('@playwright/test');
const { openApp, chooseGenres, shows, show } = require('./helpers');

test('find a show by its act, and leave out what you can’t get into', async ({ page }) => {
  await openApp(page);
  await chooseGenres(page, ['Spoken Word']);
  const search = page.getByRole('searchbox', { name: 'Search' });
  await search.fill('tin can');
  await expect(shows(page)).toHaveText(['The Electric Lies']);
  await expect(show(page, 'The Electric Lies')).toContainText('Sold out on your dates');
  await expect(show(page, 'The Electric Lies').getByRole('img', { name: /23 of 24/ })).toBeVisible();
  await page.getByLabel('Hide shows sold out on my dates').check();
  await expect(shows(page)).toHaveCount(0);
  await search.fill('');
  await expect(shows(page)).not.toHaveCount(0);
  await expect(show(page, 'The Electric Lies')).toHaveCount(0);

  await page.getByLabel('Hide shows sold out on my dates').uncheck();
  await page.getByLabel('Sort by').selectOption('Hottest');
  await expect(shows(page).first()).toHaveText('The Electric Lies');
  await page.getByLabel('Sort by').selectOption('Title');
  const titles = await shows(page).allTextContents();
  expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
});
