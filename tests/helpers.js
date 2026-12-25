const { expect } = require('@playwright/test');

const button = (page, name) => page.getByRole('button', { name, exact: true });

/** Open the app with nothing saved. Its demo is a made-up Fringe, always the same one. */
async function openApp(page) {
  await page.clock.setFixedTime(new Date('2026-08-14T09:00:00Z'));
  await page.goto('/');
}
/** Tick these genres and no others. */
async function chooseGenres(page, names) {
  const genres = page.getByRole('group', { name: 'Genres' }).getByRole('checkbox');
  await expect(genres.first()).toBeVisible(); // all() doesn't wait for them
  for (const box of await genres.all()) {
    const name = await box.evaluate((input) => input.closest('label').innerText);
    const want = names.some((n) => name.startsWith(n));
    if ((await box.isChecked()) !== want) await page.locator('label').filter({ hasText: name }).click(); // the chip covers its box
  }
}
/** The shows listed, from the top. */
const shows = (page) => page.getByRole('main').getByRole('heading', { level: 3 }).filter({ visible: true });
const show = (page, title) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

module.exports = { button, openApp, chooseGenres, shows, show };
