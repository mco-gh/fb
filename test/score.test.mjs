import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, toMin, scoreShow } from '../score.js';

const day = (d, hh = 20) => toMin(2026, 8, d, hh);
const show = (perfs, extra = {}) => ({ capacity: 120, prev: null, listed: 0, perfs, ...extra });
const run = (from, to, soldFn = () => 0) => {
  const perfs = [];
  for (let d = from; d <= to; d++) perfs.push([day(d), soldFn(d), 0]);
  return perfs;
};
const asOf = day(14, 9);

test('a show with nothing sold out is cool and has seats', () => {
  const x = scoreShow(show(run(7, 31)), asOf, '2026-08-20', '2026-08-24');
  assert.equal(x.soldN, 0);
  assert.ok(x.heat < 20, `heat ${x.heat}`);
  assert.equal(x.verdict, 'open');
  assert.equal(x.mine, 5);
});

test('selling out early makes a show hot, and "book now" while seats remain', () => {
  const x = scoreShow(show(run(7, 31, (d) => (d <= 22 ? day(d) - 12 * DAY : 0))), asOf, '2026-08-20', '2026-08-24');
  assert.ok(x.heat >= 55, `heat ${x.heat}`);
  assert.equal(x.verdict, 'book');
  assert.equal(x.mineOpen, 2);
});

test('sales after asOf are not counted', () => {
  const x = scoreShow(show(run(7, 31, () => day(20))), asOf, '2026-08-20', '2026-08-24');
  assert.equal(x.soldN, 0);
});

test('all my dates sold out means "gone"', () => {
  const x = scoreShow(show(run(7, 31, () => day(10))), asOf, '2026-08-20', '2026-08-24');
  assert.equal(x.verdict, 'gone');
});

test('a show not on during the trip is "off"', () => {
  const x = scoreShow(show(run(7, 12)), asOf, '2026-08-20', '2026-08-24');
  assert.equal(x.verdict, 'off');
});

test('few dates need more evidence than many', () => {
  const few = scoreShow(show(run(20, 22, (d) => (d < 22 ? day(d) - 5 * DAY : 0))), asOf, '2026-08-20', '2026-08-24');
  const many = scoreShow(show(run(7, 31, (d) => (d < 24 ? day(d) - 5 * DAY : 0))), asOf, '2026-08-20', '2026-08-24');
  assert.ok(many.heat > few.heat, `${many.heat} vs ${few.heat}`);
});

test('a bigger room counts for more', () => {
  const perfs = run(7, 31, (d) => (d < 18 ? day(d) - 4 * DAY : 0));
  const small = scoreShow(show(perfs, { capacity: 40 }), asOf, '2026-08-20', '2026-08-24');
  const big = scoreShow(show(perfs, { capacity: 400 }), asOf, '2026-08-20', '2026-08-24');
  assert.ok(big.heat > small.heat);
});

test('extra dates and a room upgrade show up as reasons', () => {
  const perfs = [...run(7, 31), [day(22, 23), 0, day(10)]];
  const x = scoreShow(show(perfs, { capacity: 200, prev: { year: 2025, capacity: 60 } }), asOf, '2026-08-20', '2026-08-24');
  assert.equal(x.added, 1);
  assert.ok(x.reasons.some((r) => r.includes('extra date')));
  assert.ok(x.reasons.some((r) => r.includes('up from 60 to 200 seats')));
});
