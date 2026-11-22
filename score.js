// Scoring: how hot is each show, as of a given moment?
//
// Times are "naive local" minutes: Edinburgh wall-clock time stored as if it
// were UTC, so the arithmetic never has to think about time zones.
//
// A show in the data looks like:
//   { id, title, artist, genre, venue, space, capacity, url, teaser,
//     prev: { year, capacity } | null,          // the same act's last Fringe
//     listed: <minute the show was first listed>,
//     perfs: [[start, soldAt, addedAt], ...] }  // soldAt / addedAt are 0 when unknown
//
// soldAt is when a performance was first seen sold out; addedAt is when a
// performance appeared after the show was first listed (an extra date).

export const DAY = 24 * 60;

export const toMin = (y, m, d, hh = 0, mm = 0) => Date.UTC(y, m - 1, d, hh, mm) / 60000;
export const minToDate = (min) => new Date(min * 60000);
export const dayKey = (min) => minToDate(min).toISOString().slice(0, 10);
export const keyToMin = (key) => Date.parse(key + 'T00:00Z') / 60000;

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/**
 * Score one show as of `asOf` for a trip from `tripFrom` to `tripTo`
 * (day keys like "2026-08-20", inclusive).
 */
export function scoreShow(show, asOf, tripFrom, tripTo) {
  const tripStart = keyToMin(tripFrom);
  const tripEnd = keyToMin(tripTo) + DAY;

  // Only performances that were listed by asOf count.
  const perfs = show.perfs.filter(([, , added]) => !added || added <= asOf);
  const n = perfs.length;
  const sold = perfs.filter(([, s]) => s && s <= asOf);
  const soldN = sold.length;

  // Share of dates sold out, pulled towards a modest prior so that 2 of 3
  // doesn't outrank 15 of 25. Prior: 1 in 5 dates sold out, worth 5 dates.
  const share = (soldN + 1) / (n + 5);

  // Selling out a 300-seat room says more than selling out a 40-seat one.
  const room = clamp(Math.log(show.capacity / 40) / Math.log(10)); // 40 seats → 0, 400 → 1
  const soldScore = clamp(share * (0.55 + 0.9 * room) / 0.8);

  // How far ahead dates sell out. Two weeks or more ahead is as hot as it gets.
  const leads = sold.map(([start, s]) => Math.max(0, (start - s) / DAY));
  const lead = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : 0;
  const leadScore = soldN ? clamp(lead / 14) : 0;

  // Momentum: dates that sold out in the last three days, against the dates
  // still on sale.
  const recent = sold.filter(([, s]) => s > asOf - 3 * DAY).length;
  const open = perfs.filter(([start, s]) => start > asOf && !(s && s <= asOf));
  const momentum = recent ? clamp(recent / Math.max(2, open.length + recent) * 2.5) : 0;

  // Extra dates added since the show was first listed.
  const added = perfs.filter(([, , a]) => a).length;
  const addedScore = clamp(added / 4);

  // The act has moved to a bigger room since last time.
  const growth = show.prev?.capacity ? show.capacity / show.prev.capacity : 1;
  const upgradeScore = clamp((growth - 1) / 1.5);

  const heat = Math.round(100 * clamp(
    0.48 * soldScore + 0.2 * leadScore + 0.14 * momentum + 0.1 * addedScore + 0.08 * upgradeScore,
  ) ** 0.8);

  // The trip
  const mine = perfs.filter(([start]) => start >= tripStart && start < tripEnd);
  const mineOpen = mine.filter(([start, s]) => start > asOf && !(s && s <= asOf));
  const mineSold = mine.filter(([, s]) => s && s <= asOf);

  let verdict;
  if (!mine.length) verdict = 'off';
  else if (!mineOpen.length) verdict = mineSold.length ? 'gone' : 'past';
  else if (heat >= 55 || (soldN && mineOpen.length <= 1)) verdict = 'book';
  else verdict = 'open';

  // Plain-language reasons, strongest first.
  const reasons = [];
  if (soldN) {
    reasons.push(`${soldN} of ${n} dates sold out`);
    if (lead >= 1) reasons.push(`typically ${Math.round(lead)} day${Math.round(lead) === 1 ? '' : 's'} ahead`);
    if (recent) reasons.push(`${recent} in the last 3 days`);
  } else {
    reasons.push(`No dates sold out yet (of ${n})`);
  }
  if (added) reasons.push(`${added} extra date${added === 1 ? '' : 's'} added`);
  if (growth >= 1.3 && show.prev) reasons.push(`up from ${show.prev.capacity} to ${show.capacity} seats since ${show.prev.year}`);

  return {
    heat, verdict, reasons,
    n, soldN, recent, lead, added, growth,
    mine: mine.length, mineOpen: mineOpen.length, mineSold: mineSold.length,
    nextOpen: mineOpen[0]?.[0] ?? 0,
  };
}
