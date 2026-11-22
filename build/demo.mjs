// Makes data/demo.json: a made-up Fringe with realistic-looking sales, so the
// app can be tried without an API key. Every show, act and venue is invented.
//   node build/demo.mjs
//
// The simulation: each show has a hidden "pull" (how many people want to see
// it per performance). Tickets go on sale on 1 June; demand for a performance
// builds up as its date approaches, more on weekends and late in the run, and
// a performance sells out on the day cumulative demand passes the room's
// capacity. A few in-demand shows add extra dates in August.
import { writeFile, mkdir } from 'node:fs/promises';
import { DAY, toMin } from '../score.js';

const YEAR = 2026;
const FEST_START = toMin(YEAR, 8, 7);
const FEST_END = toMin(YEAR, 8, 31);   // last day of performances
const ON_SALE = toMin(YEAR, 6, 1, 10);
const SHOWS = 720;

// Deterministic randomness, so the demo doesn't change between builds.
let seed = 20260807;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rand() * a.length)];
const between = (lo, hi) => lo + rand() * (hi - lo);
const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

const GENRES = [
  ['Comedy', 0.33], ['Theatre', 0.26], ['Music', 0.09], ['Cabaret and Variety', 0.07],
  ['Musicals and Opera', 0.05], ['Dance, Physical Theatre and Circus', 0.06],
  ['Spoken Word', 0.05], ["Children's Shows", 0.06], ['Events', 0.03],
];
const pickGenre = () => {
  let r = rand();
  for (const [g, w] of GENRES) if ((r -= w) < 0) return g;
  return GENRES[0][0];
};

const VENUES = [
  ['The Lantern Rooms', ['Attic', 'Cellar', 'Ballroom', 'Snug']],
  ['Old Anatomy Hall', ['Lecture Theatre', 'Dissecting Room', 'Library']],
  ['The Paper Mill', ['Big Shed', 'Drying Loft', 'Boiler Room']],
  ['St Ninian\'s Church Hall', ['Main Hall', 'Vestry']],
  ['Bluebell Yard', ['Big Top', 'Little Top', 'Caravan']],
  ['The Cobbler\'s Vaults', ['Vault 1', 'Vault 3', 'Vault 7', 'The Arch']],
  ['Kirkgate Assembly', ['Grand Hall', 'Green Room', 'Studio']],
  ['The Velvet Pig', ['Upstairs', 'Downstairs']],
  ['Harbour Arts Centre', ['Theatre', 'Studio 2', 'Gallery']],
  ['Moray Street Studios', ['Studio A', 'Studio B']],
];
const SEATS = { Ballroom: 320, 'Big Shed': 380, 'Big Top': 600, 'Grand Hall': 450, Theatre: 280, 'Lecture Theatre': 240, 'Main Hall': 180 };
const capacityOf = (space) => SEATS[space] ?? Math.round(between(28, 140));

const FIRST = ['Ailsa', 'Ben', 'Callum', 'Dee', 'Esme', 'Femi', 'Gus', 'Hana', 'Isla', 'Jo', 'Kit', 'Lola', 'Mo', 'Nell', 'Ola', 'Priya', 'Rory', 'Sam', 'Tam', 'Uma', 'Viv', 'Wren', 'Yusuf', 'Zara'];
const LAST = ['Abernethy', 'Bright', 'Cairns', 'Dunbar', 'Eke', 'Fraser', 'Gill', 'Hughes', 'Iqbal', 'Jarvis', 'Kerr', 'Lomond', 'McAvoy', 'Nkemelu', 'Okafor', 'Pratt', 'Quayle', 'Rennie', 'Sandhu', 'Tait', 'Varga', 'Wishart'];
const COMPANIES = ['Tin Can Theatre', 'Loud Mouse', 'The Understudies', 'Second Breakfast', 'Fox & Kettle', 'Paper Boat Co.', 'Half Light', 'Big Bad Wolf Productions', 'Northern Spark', 'The Unreliables', 'Gutter Opera', 'Small Hours'];

const TITLE_A = ['Small', 'Terrible', 'Glorious', 'Honest', 'Accidental', 'Midnight', 'Tiny', 'Electric', 'Borrowed', 'Unfinished', 'Lucky', 'Feral', 'Polite', 'Infinite', 'Second-Hand'];
const TITLE_B = ['Ideas', 'Hours', 'Gods', 'Animals', 'Weather', 'Mistakes', 'Ghosts', 'Machines', 'Dads', 'Sandwiches', 'Kingdoms', 'Lies', 'Fireworks', 'Neighbours', 'Tuesdays'];
const SOLO = ['Work in Progress', 'Is This Thing On?', 'No Notes', 'Big Feelings', 'Oversharing', 'Fresh Out', 'Brand New Hour', 'Still Here', 'Plan B'];

function makeTitle(genre, artist, solo) {
  if (genre === 'Comedy' && solo && rand() < 0.6) return `${artist}: ${pick(SOLO)}`;
  const t = `${pick(TITLE_A)} ${pick(TITLE_B)}`;
  if (genre === 'Musicals and Opera' && rand() < 0.5) return `${t}: The Musical`;
  if (genre === "Children's Shows" && rand() < 0.5) return `The ${pick(TITLE_A)} Adventure of ${pick(FIRST)}`;
  return rand() < 0.3 ? `The ${t}` : t;
}

const TEASERS = {
  Comedy: ['An hour of brand-new stand-up', 'Award-nominated stand-up returns', 'Sketches, songs and very bad decisions', 'Character comedy from a rising star'],
  Theatre: ['A tense two-hander about family secrets', 'New writing about love and landlords', 'A one-person show about grief and garden centres', 'Darkly funny drama set in a 24-hour launderette'],
  Music: ['Folk, fiddles and foot-stomping', 'A candlelit string quartet', 'Jazz standards, late at night', 'Choral music in a beautiful old hall'],
  'Cabaret and Variety': ['Late-night cabaret with a different guest every night', 'Burlesque, magic and mayhem', 'A variety show hosted by a disgruntled puppet'],
  'Musicals and Opera': ['A brand-new musical comedy', 'Opera in a shipping container', 'A folk musical about a lighthouse'],
  'Dance, Physical Theatre and Circus': ['Acrobatics and live drumming', 'Contemporary dance about the sea', 'Circus for grown-ups'],
  'Spoken Word': ['Poetry and stories from the edge of town', 'A storyteller and a cello', 'Live podcast recording'],
  "Children's Shows": ['Puppets, songs and a very hungry dragon', 'Interactive science show for ages 5+', 'A musical story for little ones'],
  Events: ['Late-night quiz with prizes', 'Walking tour of the old town', 'Meet the makers'],
};

const shows = [];
for (let i = 0; i < SHOWS; i++) {
  const genre = pickGenre();
  const person = `${pick(FIRST)} ${pick(LAST)}`;
  const artist = ['Comedy', 'Spoken Word', 'Music'].includes(genre) && rand() < 0.8 ? person : pick(COMPANIES);
  const [venue, spaces] = pick(VENUES);
  const space = pick(spaces);
  const capacity = capacityOf(space);

  // Run: most shows do the whole festival, some just a week or a few nights.
  const r = rand();
  const runLen = r < 0.55 ? 25 : r < 0.75 ? Math.round(between(11, 22)) : r < 0.9 ? Math.round(between(5, 8)) : Math.round(between(1, 3));
  const firstDay = runLen >= 24 ? 0 : Math.floor(rand() * (25 - runLen));
  const dayOff = runLen >= 20 && rand() < 0.6 ? firstDay + Math.floor(between(6, 14)) : -1;
  const hour = genre === "Children's Shows" ? pick([10, 11, 12, 13, 14]) : pick([12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 20, 21, 21, 22, 23]);
  const minute = pick([0, 0, 15, 30, 45]);

  // Hidden pull, in seats wanted per performance. Lognormal: most shows are
  // modest, a few are enormous. Big rooms go to acts the venue expects to sell.
  const pull = Math.exp(Math.log(capacity) - 0.55 + 0.7 * normal());
  const reviewBoost = Math.exp(0.35 * normal()); // reviews land a few days in

  // Previous Fringe for about half the acts.
  const prev = rand() < 0.5 ? {
    year: YEAR - 1 - (rand() < 0.25 ? 1 : 0),
    capacity: pull > capacity * 1.1 && rand() < 0.6 ? Math.max(24, Math.round(capacity / between(1.4, 3.5))) : Math.round(capacity * between(0.7, 1.2)),
  } : null;

  const listed = toMin(YEAR, 6, 1) + Math.floor(rand() * 20) * DAY - 30 * DAY;
  const perfs = [];
  const days = [];
  for (let d = firstDay; d < firstDay + runLen && d < 25; d++) if (d !== dayOff) days.push(d);

  // Hot long-running shows add late shows or extra dates in August.
  if (pull > capacity * 1.4 && runLen >= 11 && rand() < 0.55) {
    for (let k = 0, extra = Math.ceil(between(1, 5)); k < extra; k++) days.push(-1 - k);
  }

  for (const d of days) {
    let start, added = 0;
    if (d >= 0) {
      start = FEST_START + d * DAY + hour * 60 + minute;
    } else {
      // An extra performance: a late show on one of the busy final-week days.
      const day = 14 + Math.floor(rand() * 10);
      start = FEST_START + day * DAY + Math.min(23, hour + 2) * 60 + 15;
      added = FEST_START + Math.floor(between(1, day - 3)) * DAY + 9 * 60;
    }
    perfs.push([start, soldAt(start, pull, reviewBoost, capacity, added), added]);
  }
  perfs.sort((a, b) => a[0] - b[0]);

  shows.push({
    id: `demo-${String(i + 1).padStart(4, '0')}`,
    title: makeTitle(genre, artist, artist === person), artist, genre, venue, space, capacity,
    url: null, teaser: pick(TEASERS[genre]), prev, listed, perfs,
  });
}

// When cumulative demand first passes capacity (0 = never sells out).
function soldAt(start, pull, reviewBoost, capacity, added) {
  const date = new Date(start * 60000);
  const dow = date.getUTCDay();
  const dayOfFest = (start - FEST_START) / DAY;
  const weekend = dow === 5 || dow === 6 ? 1.35 : dow === 0 ? 1.1 : 1;
  const late = 0.85 + 0.3 * (dayOfFest / 24);
  const nightly = Math.exp(0.25 * normal());
  const want = pull * weekend * late * nightly;

  const from = Math.max(ON_SALE, added || 0);
  // Demand arrives along a curve that's back-loaded towards the performance:
  // a slow trickle from on-sale day, then most of it in the last week or two.
  for (let t = from; t <= start; t += 6 * 60) {
    const daysLeft = (start - t) / DAY;
    const total = (start - from) / DAY || 1;
    const share = 0.15 * (1 - daysLeft / total) + 0.85 * Math.exp(-daysLeft / 9);
    const boost = t > FEST_START + 3 * DAY ? reviewBoost : 1;
    if (want * boost * share >= capacity) return Math.round(t / 60) * 60;
  }
  return 0;
}

const out = {
  source: 'demo',
  festival: 'Edinburgh Festival Fringe (made-up demo)',
  year: YEAR,
  generated: new Date().toISOString(),
  festStart: FEST_START,
  festEnd: FEST_END,
  asOf: toMin(YEAR, 8, 14, 9),
  shows,
};

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(new URL('../data/demo.json', import.meta.url), JSON.stringify(out));
const sold = shows.reduce((n, s) => n + s.perfs.filter((p) => p[1]).length, 0);
const all = shows.reduce((n, s) => n + s.perfs.length, 0);
console.log(`${shows.length} shows, ${all} performances, ${sold} sell out (${Math.round((100 * sold) / all)}%)`);
