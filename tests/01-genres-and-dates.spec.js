const { test, expect } = require('@playwright/test');
const { openApp, chooseGenres, shows, show } = require('./helpers');

test('choose what you like and when you are there', async ({ page }) => {
  await openApp(page);
  await expect(shows(page)).toHaveCount(40);
  await chooseGenres(page, ['Spoken Word']);
  await expect(page.getByText(/^\d+ shows in your genres are on during your 5 days/)).toBeVisible();
  // It only runs on the 27th, so it isn't there until the trip is.
  await expect(show(page, 'Accidental Sandwiches')).toHaveCount(0);
  await page.getByLabel('To', { exact: true }).fill('2026-08-28');
  await expect(show(page, 'Accidental Sandwiches')).toBeVisible();
  await page.getByLabel('From', { exact: true }).fill('2026-08-28');
  await expect(page.getByText(/shows in your genres are on during your 1 day/)).toBeVisible();
  await expect(show(page, 'Accidental Sandwiches')).toHaveCount(0);
  await page.getByLabel('Only shows on during my trip').uncheck();
  await expect(shows(page)).toHaveCount(23);
  await expect(show(page, 'Accidental Sandwiches')).toContainText('Not on during your trip');
  await chooseGenres(page, []);
  await expect(page.getByText('No shows match. Try another genre or widen your dates.')).toBeVisible();
});
