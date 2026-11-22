// Pulls this year's Fringe listings from the Edinburgh Festivals Listings API
// (https://api.edinburghfestivalcity.com) into data/listings.json, in the
// same shape as data/demo.json.
//
//   FRINGE_KEY=… FRINGE_SECRET=… node build/fetch.mjs [--festival demofringe] [--year 2027]
//
// Live Fringe data needs a key approved for Fringe access; until then, use
// --festival demofringe (the API's randomised test data).
//
// What it records:
//   - every show, its venue, room capacity and performances;
//   - the act's previous Fringe room size (matched by artist name, from last
//     year's listings), for the "moved to a bigger room" signal;
//   - extra dates: a performance that wasn't in the previous run of this
//     script is stamped with the time it first appeared.
//
// The API has no sold-out information, so soldAt stays as it was in the
// previous file (0 for new performances). A separately permitted availability
// source would fill it in; see README.
import { createHmac } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { toMin } from '../score.js';

const { values: args } = parseArgs({
  options: { festival: { type: 'string', default: 'fringe' }, year: { type: 'string' } },
});
const KEY = process.env.FRINGE_KEY;
const SECRET = process.env.FRINGE_SECRET;
if (!KEY || !SECRET) {
  console.error('Set FRINGE_KEY and FRINGE_SECRET (from https://api.edinburghfestivalcity.com/profile).');
  process.exit(1);
}

const BASE = 'https://api.edinburghfestivalcity.com';
const OUT = new URL('../data/listings.json', import.meta.url);

// Signature: HMAC-SHA1, keyed with the secret, over the path and query
// (including key=), hex-encoded and appended as &signature=.
function signed(path, params) {
  const query = new URLSearchParams({ ...params, key: KEY }).toString();
  const pathAndQuery = `${path}?${query}`;
  const signature = createHmac('sha1', SECRET).update(pathAndQuery).digest('hex');
  return `${BASE}${pathAndQuery}&signature=${signature}`;
}

async function allEvents(params) {
  const events = [];
  for (let from = 0; ; from += 100) {
    const res = await fetch(signed('/events', { ...params, size: 100, from }));
    if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const page = await res.json();
    events.push(...page);
    if (page.length < 100) return events;
    await new Promise((r) => setTimeout(r, 500)); // be gentle
  }
}

// "2026-08-07 19:30:00" (Edinburgh time) → naive local minutes.
const localMin = (s) => {
  const [, y, m, d, hh, mm] = s.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/).map(Number);
  return toMin(y, m, d, hh, mm);
};
const now = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return toMin(+p.year, +p.month, +p.day, +p.hour, +p.minute);
};

const festival = args.festival;
const year = Number(args.year ?? new Date().getFullYear());
const stamp = now();

let previous = null;
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
const before = new Map(previous?.shows.map((s) => [s.id, s]) ?? []);

console.log(`Fetching ${festival} ${year}…`);
const events = (await allEvents({ festival, year })).filter((e) => e.status !== 'deleted' && e.status !== 'cancelled');
console.log(`${events.length} events. Fetching ${year - 1} for room-size history…`);
const lastYear = await allEvents({ festival, year: year - 1 }).catch(() => []);
const prevRoom = new Map();
for (const e of lastYear) {
  const cap = e.performance_space?.capacity;
  if (e.artist && cap) prevRoom.set(e.artist.trim().toLowerCase(), { year: year - 1, capacity: cap });
}

let starts = [];
const shows = events.map((e) => {
  const old = before.get(e.id);
  const oldPerfs = new Map(old?.perfs.map((p) => [p[0], p]) ?? []);
  const perfs = (e.performances ?? []).map((p) => {
    const start = localMin(p.start);
    const was = oldPerfs.get(start);
    // A date we hadn't seen before, on a show we had: an extra date.
    const added = was ? was[2] : old ? stamp : 0;
    return [start, was?.[1] ?? 0, added];
  }).sort((a, b) => a[0] - b[0]);
  starts.push(...perfs.map((p) => p[0]));
  return {
    id: e.id,
    title: e.title,
    artist: e.artist ?? '',
    genre: e.genre ?? 'Other',
    venue: e.venue?.name ?? '',
    space: e.performance_space?.name ?? '',
    capacity: e.performance_space?.capacity ?? 0,
    url: e.website ?? null, // deep link to the event's edfringe.com page
    teaser: e.description_teaser ?? '',
    prev: e.artist ? prevRoom.get(e.artist.trim().toLowerCase()) ?? null : null,
    listed: old?.listed ?? stamp,
    perfs,
  };
});
starts.sort((a, b) => a - b);

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify({
  source: 'api',
  festival: festival === 'fringe' ? 'Edinburgh Festival Fringe' : `Edinburgh Festivals API (${festival})`,
  year,
  generated: new Date().toISOString(),
  festStart: starts[0] ?? 0,
  festEnd: starts.at(-1) ?? 0,
  asOf: stamp,
  shows,
}));
console.log(`Wrote ${shows.length} shows to data/listings.json`);
