const { test, expect } = require('@playwright/test');
const { button, openApp, shows } = require('./helpers');

test('the page changes language, and the choice is kept', async ({ page }) => {
  await openApp(page);
  await button(page, 'Settings').click();
  await page.getByLabel('Language').selectOption('Français');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Votre séjour' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^Humour/ })).toBeChecked();
  await expect(shows(page)).toHaveCount(40);
  await page.reload();
  await expect(page.getByRole('group', { name: 'Votre séjour' })).toBeVisible();
});
