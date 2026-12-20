import { DAY, scoreShow, dayKey, keyToMin, minToDate } from './score.js';
import { language, languagePicker, locale, num, startLanguage, t, tn } from './i18n.js';

startLanguage('fb:lang');

const $ = (id) => document.getElementById(id);
const PAGE = 40;

// Genre colours (oklch hues).
const HUES = {
  Comedy: 25, Theatre: 330, Music: 255, 'Cabaret and Variety': 300, 'Musicals and Opera': 285,
  'Dance, Physical Theatre and Circus': 175, 'Spoken Word': 210, "Children's Shows": 140,
  Events: 60, Exhibitions: 100,
};
// Genres are stored and matched in English.
const genreName = (g) => { const key = `genre.${g}`, name = t(`genre.${g}`); return name === key ? g : name; };
const hue = (g) => HUES[g] ?? ([...g].reduce((h, c) => h + c.charCodeAt(0), 0) * 37) % 360;

// ───────── Preferences ─────────
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`fb:${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`fb:${k}`, JSON.stringify(v)); } catch {} },
};
let prefs = store.get('prefs', {});
const savePrefs = () => store.set('prefs', prefs);

// ───────── Formatting ─────────
let fmtDay, fmtTime;
function setFormats() {
  const where = language() === 'en' ? 'en-GB' : locale();
  fmtDay = new Intl.DateTimeFormat(where, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  fmtTime = new Intl.DateTimeFormat(where, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}
setFormats();
const day = (min) => fmtDay.format(minToDate(min));
const when = (min) => `${day(min)}, ${fmtTime.format(minToDate(min))}`;

// ───────── Data ─────────
let data = null;
let asOf = 0;
let shown = PAGE;

async function load(source) {
  const res = await fetch(source === 'listings' ? './data/listings.json' : './data/demo.json');
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

async function hasListings() {
  try { return (await fetch('./data/listings.json', { method: 'HEAD' })).ok; } catch { return false; }
}

let listings = false;
function showSourceHelp() { $('source-help').textContent = t(listings ? 'data.help' : 'data.helpNone'); }

async function start() {
  listings = await hasListings();
  const sourceInputs = document.querySelectorAll('#source input');
  for (const input of sourceInputs) {
    if (input.value === 'listings') input.disabled = !listings;
  }
  showSourceHelp();
  const source = listings && prefs.source === 'listings' ? 'listings' : 'demo';
  for (const input of sourceInputs) {
    input.checked = input.value === source;
    input.addEventListener('change', () => { prefs.source = input.value; savePrefs(); use(input.value); });
  }
  await use(source);
}

async function use(source) {
  data = await load(source);
  asOf = data.asOf;
  setUp(source);
}

function setUp(source) {
  const key = `${source}:${data.year}`;
  // Trip defaults to five days in the middle of the run.
  const trip = prefs.trips?.[key] ?? { from: dayKey(data.festStart + 13 * DAY), to: dayKey(data.festStart + 17 * DAY) };
  const genres = [...new Set(data.shows.map((s) => s.genre))].sort((a, b) => count(b) - count(a));
  function count(g) { return data.shows.filter((s) => s.genre === g).length; }

  // Genres
  const chosen = new Set(prefs.genres ?? ['Comedy', 'Theatre']);
  $('genres').replaceChildren(...genres.map((g) => {
    const label = document.createElement('label');
    label.className = 'chip';
    label.style.setProperty('--h', hue(g));
    label.innerHTML = '<input type="checkbox"><span></span>';
    const input = label.querySelector('input');
    input.value = g;
    input.checked = chosen.has(g);
    label.querySelector('span').append(genreName(g), ' ', Object.assign(document.createElement('small'), { textContent: count(g) }));
    return label;
  }));

  // Dates
  const lo = dayKey(data.festStart), hi = dayKey(data.festEnd);
  for (const [id, v] of [['trip-from', trip.from], ['trip-to', trip.to]]) {
    Object.assign($(id), { min: lo, max: hi, value: v });
  }

  // As-of slider: only for the demo, where sales are simulated.
  const demo = data.source === 'demo';
  $('asof').hidden = !demo;
  if (demo) {
    const onSale = keyToMin(`${data.year}-06-01`);
    const steps = Math.round((data.festEnd + DAY - onSale) / (DAY / 2));
    Object.assign($('asof-range'), { min: 0, max: steps, value: Math.round((asOf - onSale) / (DAY / 2)) });
    $('asof-range').oninput = () => {
      asOf = onSale + Number($('asof-range').value) * (DAY / 2) + 9 * 60;
      render();
    };
  }
  $('attribution').textContent = demo
    ? t('credit.demo') : t('credit.listings', { when: when(data.asOf) });

  $('only-trip').checked = prefs.onlyTrip ?? true;
  $('hide-gone').checked = prefs.hideGone ?? false;
  $('sort').value = prefs.sort ?? 'book';
  shown = PAGE;
  render();
}

function readForm() {
  prefs.genres = [...document.querySelectorAll('#genres input:checked')].map((i) => i.value);
  let from = $('trip-from').value, to = $('trip-to').value;
  if (from && to && from > to) [from, to] = [to, from];
  prefs.trips = { ...prefs.trips, [`${data.source === 'demo' ? 'demo' : 'listings'}:${data.year}`]: { from, to } };
  prefs.onlyTrip = $('only-trip').checked;
  prefs.hideGone = $('hide-gone').checked;
  prefs.sort = $('sort').value;
  savePrefs();
  return { from, to };
}

// ───────── Rendering ─────────
const ORDER = { book: 0, open: 1, gone: 2, past: 3, off: 4 };

function render() {
  const { from, to } = readForm();
  const genres = new Set(prefs.genres);
  const q = $('q').value.trim().toLowerCase();

  $('asof-label').textContent = when(asOf);

  let rows = data.shows
    .filter((s) => genres.has(s.genre))
    .filter((s) => !q || `${s.title} ${s.artist} ${s.venue}`.toLowerCase().includes(q))
    .map((s) => ({ s, x: scoreShow(s, asOf, from, to) }))
    .filter(({ s }) => s.listed <= asOf);
  const onTrip = rows.filter(({ x }) => x.mine);
  if (prefs.onlyTrip) rows = onTrip;
  if (prefs.hideGone) rows = rows.filter(({ x }) => x.verdict !== 'gone' && x.verdict !== 'past');

  const by = {
    heat: (a, b) => b.x.heat - a.x.heat,
    book: (a, b) => ORDER[a.x.verdict] - ORDER[b.x.verdict] || b.x.heat - a.x.heat,
    title: (a, b) => a.s.title.localeCompare(b.s.title),
  }[prefs.sort] ?? ((a, b) => b.x.heat - a.x.heat);
  rows.sort(by);

  const book = onTrip.filter(({ x }) => x.verdict === 'book').length;
  const tripDays = Math.round((keyToMin(to) - keyToMin(from)) / DAY) + 1;
  const days = tn('summary.days', tripDays);
  $('summary').innerHTML = t(book ? 'summary.book' : 'summary', { shows: strong(onTrip.length), book: strong(book), days });
  $('summary').append(legend());

  $('empty').hidden = rows.length > 0;
  $('cards').replaceChildren(...rows.slice(0, shown).map(card(from, to)));
  $('more').hidden = rows.length <= shown;
  $('more').textContent = t('more.left', { n: num(rows.length - shown) });
}

const strong = (n) => `<strong>${num(n)}</strong>`;

function legend() {
  const div = document.createElement('div');
  div.className = 'legend';
  div.innerHTML = `<span><i class="sold"></i>${t('legend.sold')}</span><span><i class="open"></i>${t('legend.open')}</span><span><i class="trip"></i>${t('trip')}</span><span><i class="added"></i>${t('legend.added')}</span>`;
  div.style.marginBlockStart = '0.5rem';
  return div;
}

const tpl = $('card-tpl');
const card = (from, to) => ({ s, x }) => {
  const li = tpl.content.firstElementChild.cloneNode(true);
  const heat = li.querySelector('.heat');
  heat.style.setProperty('--heat', x.heat);
  heat.setAttribute('aria-label', t('heat.label', { n: x.heat }));
  li.querySelector('.heat-n').textContent = x.heat;

  const genre = li.querySelector('.genre');
  genre.textContent = genreName(s.genre);
  genre.style.setProperty('--h', hue(s.genre));
  const verdict = li.querySelector('.verdict');
  verdict.dataset.v = x.verdict;
  verdict.textContent = x.verdict === 'book' && x.nextOpen ? t('verdict.bookLeft', { open: x.mineOpen, n: x.mine }) : t(`verdict.${x.verdict}`);

  const title = li.querySelector('.title');
  if (s.url) title.append(Object.assign(document.createElement('a'), { href: s.url, target: '_blank', rel: 'noopener', textContent: s.title }));
  else title.textContent = s.title;
  li.querySelector('.byline').textContent = s.artist;
  li.querySelector('.teaser').textContent = s.teaser;
  li.querySelector('.reasons').replaceChildren(...x.reasons.map((r) => Object.assign(document.createElement('span'), { textContent: r })));

  // One cell per festival day.
  const strip = li.querySelector('.strip');
  const first = keyToMin(dayKey(data.festStart));
  const days = Math.round((keyToMin(dayKey(data.festEnd)) - first) / DAY) + 1;
  strip.style.setProperty('--days', days);
  const cells = Array.from({ length: days }, () => document.createElement('i'));
  const tripA = keyToMin(from), tripB = keyToMin(to);
  for (const [start, sold, added] of s.perfs) {
    if (added && added > asOf) continue;
    const d = Math.floor((start - first) / DAY);
    const cell = cells[d];
    if (!cell) continue;
    const isSold = sold && sold <= asOf;
    // If a day has two performances, show it as sold only if both are.
    if (isSold && !cell.classList.contains('open')) { cell.classList.add("sold"); }
    else if (!isSold) { cell.classList.remove('sold'); cell.classList.add("open"); }
    if (start < asOf) cell.classList.add('past');
    if (added) cell.classList.add('added');
    cell.title = t(isSold ? 'cell.sold' : start < asOf ? 'cell.past' : 'cell.open', { when: when(start), day: isSold ? day(sold) : '' }) + (added ? t('cell.extra') : '');
  }
  cells.forEach((c, i) => { const m = first + i * DAY; if (m >= tripA && m <= tripB) c.classList.add('trip'); });
  strip.append(...cells);
  strip.setAttribute('aria-label', t('strip.label', { sold: x.soldN, n: x.n }));

  const seats = s.capacity ? ` (${t('seats', { n: s.capacity })})` : '';
  const next = x.nextOpen ? ` · ${t('next', { when: when(x.nextOpen) })}` : '';
  li.querySelector('.where').textContent = `${s.venue}${s.space ? ` – ${s.space}` : ''}${seats}${next}`;
  return li;
};

// ───────── Events ─────────
let timer;
$('prefs').addEventListener('input', (e) => {
  shown = PAGE;
  clearTimeout(timer);
  if (e.target.id === 'q') timer = setTimeout(render, 150);
  else render();
});
$('prefs').addEventListener('submit', (e) => e.preventDefault());
$('more').addEventListener('click', () => { shown += PAGE; render(); });

// Language
languagePicker($('lang'), () => {
  setFormats();
  showSourceHelp();
  if (data) setUp(data.source === 'demo' ? 'demo' : 'listings');
});

// Appearance
const schemeMeta = document.querySelector('meta[name="color-scheme"]');
for (const input of document.querySelectorAll('#scheme input')) {
  input.checked = input.value === schemeMeta.content;
  input.addEventListener('change', () => {
    schemeMeta.content = input.value;
    try { localStorage.setItem('fb:scheme', input.value); } catch {}
  });
}

// iPhone and iPad: Safari has no install API, so the Install button never appears there.
// Show how to install by hand instead (Share, then Add to Home Screen).
{
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
    document.getElementById('install-tip').hidden = false;
    const field = document.getElementById('install-field');
    if (field) { field.hidden = false; document.getElementById('install').parentElement.hidden = true; }
  }
}

// Install
let installPrompt;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('install-field').hidden = false; });
$('install').addEventListener('click', async () => { await installPrompt?.prompt(); installPrompt = null; $('install-field').hidden = true; });

// Older browsers without the Invoker Commands API (command / commandfor).
if (!('command' in HTMLButtonElement.prototype)) {
  for (const b of document.querySelectorAll('button[commandfor]')) b.addEventListener('click', () => document.getElementById(b.getAttribute('commandfor'))?.showModal());
}

start().catch((err) => {
  $('empty').hidden = false;
  $('empty').textContent = t('loadFailed', { why: err.message });
});
