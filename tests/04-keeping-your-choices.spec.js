const { test, expect } = require('@playwright/test');
const { openApp, chooseGenres, shows } = require('./helpers');

test('genres, dates, sorting and filters are kept', async ({ page }) => {
  await openApp(page);
  await chooseGenres(page, ['Events', 'Music']);
  await page.getByLabel('From', { exact: true }).fill('2026-08-18');
  await page.getByLabel('Hide shows sold out on my dates').check();
  await page.getByLabel('Sort by').selectOption('Title');
  const titles = await shows(page).allTextContents();
  expect(titles.length).toBeGreaterThan(5);
  await page.reload();
  await expect(shows(page)).toHaveText(titles);
  await expect(page.getByRole('checkbox', { name: /^Events/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /^Comedy/ })).not.toBeChecked();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2026-08-18');
  await expect(page.getByLabel('Hide shows sold out on my dates')).toBeChecked();
  await expect(page.getByLabel('Sort by')).toHaveValue('title');
});
