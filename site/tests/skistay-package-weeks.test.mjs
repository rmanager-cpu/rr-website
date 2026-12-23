import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleWeek, stayJobs, weekSnow } from '../src/lib/skistay/package-weeks.ts';

// The Jan 3, 2027 release as it was live on Dec 22, 2026: arrivals Sun to Wed, out by Fri Jan 8, $79 tickets on
// two or three nights and $59 on four or five.
const pkg = { K: 'SKIT', GFK: 'SKIT', KVIEW: 'SKIT', KDVIEW: 'SKIT' };
const long = { K: 'SKIL', GFK: 'SKIL', KVIEW: 'SKIL', KDVIEW: 'SKIL' };
const jan3 = {
  id: 'jan3', title: 'Ski & Stay on the Truckee River',
  release: {
    minNights: 2, maxNights: 5, lastCheckout: '2027-01-08', maxTickets: 10, ticketsLeft: 10,
    tiers: { 2: { ticketPriceCents: 7900, packageMap: pkg }, 3: { ticketPriceCents: 7900, packageMap: pkg }, 4: { ticketPriceCents: 5900, packageMap: long }, 5: { ticketPriceCents: 5900, packageMap: long } },
  },
  dates: ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'].map((arrival) => ({ arrival })),
};
const kings = ['K', 'GFK', 'KVIEW', 'KDVIEW'];

test('every arrival with every length that checks out by the last checkout', () => {
  const jobs = stayJobs(jan3).map((j) => `${j.arrival.slice(8)}:${j.nights}`);
  assert.deepEqual(jobs, ['03:2', '03:3', '03:4', '03:5', '04:2', '04:3', '04:4', '05:2', '05:3', '06:2']);
});

test('a stay BookingCenter has closed is not offered; an arrival with none open is left off', () => {
  // Dec 22: Jan 3 two-night stays had a three-night minimum and every five-night stay was closed.
  const checks = stayJobs(jan3).map((j) => ({ ...j, open: (j.arrival === '2027-01-03' && j.nights === 2) || j.nights === 5 ? ['BQ'] : kings }));
  checks.find((c) => c.arrival === '2027-01-06').open = ['BQ', '2Q']; // no package room open on the Wednesday
  const w = assembleWeek(jan3, checks);
  assert.deepEqual(w.arrivals.map((a) => [a.arrival, a.stays.map((s) => s.nights)]), [
    ['2027-01-03', [3, 4]],
    ['2027-01-04', [2, 3, 4]],
    ['2027-01-05', [2, 3]],
  ]);
  assert.deepEqual(w.arrivals[0].stays[0], { nights: 3, checkOut: '2027-01-06' });
  assert.deepEqual(w.rooms.sort(), [...kings].sort());
  assert.deepEqual(w.prices, [{ fromNights: 2, ticketPriceCents: 7900 }, { fromNights: 4, ticketPriceCents: 5900 }]);
  assert.equal(w.weekStart, '2027-01-03');
});

test('a search that did not answer keeps its stay (the wizard checks live again)', () => {
  const w = assembleWeek(jan3, stayJobs(jan3).map((j) => ({ ...j, open: null })));
  assert.equal(w.arrivals.length, 4);
  assert.deepEqual(w.arrivals[0].stays.map((s) => s.nights), [2, 3, 4, 5]);
});

test('no open stay, or no tickets left: no week', () => {
  assert.equal(assembleWeek(jan3, stayJobs(jan3).map((j) => ({ ...j, open: [] }))), null);
  const soldOut = { ...jan3, release: { ...jan3.release, ticketsLeft: 0 } };
  assert.equal(assembleWeek(soldOut, stayJobs(jan3).map((j) => ({ ...j, open: kings }))), null);
});

// Day tickets as lib/skistay/widget.ts makes them: NWS days, then GFS estimates.
const day = (date, total, est = false) => ({ date, night: null, day: null, total, sky: null, mood: 'powder', hiF: null, gust: null, est, stamp: null });
const dec22 = [
  day('2026-12-22', 0), day('2026-12-23', 0), day('2026-12-24', 0.3), day('2026-12-25', 12.2), day('2026-12-26', 7.2),
  day('2026-12-27', 7), day('2026-12-28', 0.1), day('2026-12-29', 0.7),
  day('2026-12-30', 23.8, true), day('2026-12-31', 18.4, true), day('2027-01-01', 14.9, true), day('2027-01-02', 11.2, true),
  day('2027-01-03', 1, true), day('2027-01-04', 0, true), day('2027-01-05', 0, true),
];

test('the Jan 3 week gets the week before it: Dec 27 to Jan 2, fresh pow', () => {
  const s = weekSnow('2027-01-03', '2026-12-22', dec22);
  assert.equal(s.from, '2026-12-27');
  assert.equal(s.to, '2027-01-02');
  assert.equal(s.inches, 75); // 76.1 with long-range days: rounded to 5
  assert.equal(s.estimate, true);
  assert.equal(s.pow, true);
  assert.equal(s.nwsThrough, '2026-12-29');
});

test('too far out: nothing at all', () => {
  assert.equal(weekSnow('2027-01-10', '2026-12-22', dec22), null); // the week before ends Jan 9, 18 days out
  assert.equal(weekSnow('2027-01-24', '2026-12-22', dec22), null);
});

test('once the week before is under way, only what is still to come counts', () => {
  const s = weekSnow('2027-01-03', '2026-12-30', dec22.filter((d) => d.date >= '2026-12-30'));
  assert.equal(s.from, '2026-12-30');
  assert.equal(s.nwsThrough, null);
  assert.equal(weekSnow('2027-01-03', '2027-01-03', dec22), null); // the package week itself has started
  // Evening: today's ski day is over and the forecast no longer has it, so the count starts tomorrow.
  const evening = weekSnow('2027-01-03', '2026-12-30', dec22.filter((d) => d.date > '2026-12-30'));
  assert.equal(evening.from, '2026-12-31');
});

test('a dry week shows nothing; a little snow shows without the pow badge; NWS-only is whole inches', () => {
  const dry = dec22.map((d) => ({ ...d, total: 0 }));
  assert.equal(weekSnow('2027-01-03', '2026-12-22', dry), null);
  const light = dec22.map((d) => ({ ...d, total: d.date === '2026-12-28' ? 3.4 : 0, est: false }));
  const s = weekSnow('2027-01-03', '2026-12-22', light);
  assert.deepEqual([s.inches, s.pow, s.estimate], [3, false, false]);
});

test('a gap in the forecast says nothing rather than undercount', () => {
  assert.equal(weekSnow('2027-01-03', '2026-12-22', dec22.filter((d) => d.date !== '2026-12-31')), null);
});
