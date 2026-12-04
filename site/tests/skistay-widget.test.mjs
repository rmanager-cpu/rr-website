import test from 'node:test';
import assert from 'node:assert/strict';
import { wxView, inches } from '../src/lib/skistay/widget.ts';

const nws = (date, night, day, sky, pop, gust, bluebird = false) => ({
  date, source: 'nws', outlook: null, beyond: false, bluebird,
  ward: { skiDate: date, night, daySnow: day, popMax: pop, skyMax: sky, gustMax: gust },
  lodge: { skiDate: date, night: night && { ...night, est: night.est / 2, high: night.high / 2 }, daySnow: day, popMax: pop, skyMax: sky, gustMax: 10 },
});
const gfs = (date, kind, sky, nightIn, dayIn) => ({ date, source: 'gfs', lodge: null, ward: null, bluebird: false, beyond: false, outlook: { kind, sky, nightIn, dayIn } });
const none = (date) => ({ date, source: null, lodge: null, ward: null, bluebird: false, beyond: true, outlook: null });

test('widget: best estimate shown, "up to" from the forecast high, Sunny only when clear and dry', () => {
  const days = [
    nws('2026-12-05', { low: 1, est: 2, high: 4, split: true }, 1, 90, 80, 35),
    nws('2026-12-06', { low: 0, est: 0, high: 0, split: false }, 0, 10, 5, 12),
    nws('2026-12-07', { low: 0, est: 0, high: 0, split: false }, 0, 50, 10, 20),
    gfs('2026-12-12', 'snow', 'cloudy', 3.9, 1),
    gfs('2026-12-13', 'dry', 'clear', 0, 0),
    none('2026-12-19'),
  ];
  const v = wxView(days, 'ward');
  assert.equal(v.total, 7.9);   // 2 + 1 + 3.9 + 1
  assert.equal(v.upTo, 9.9);    // 4 + 1 + 3.9 + 1: GFS has no range, so no extra
  assert.equal(v.next72, 3);
  assert.equal(v.gust, 35);
  assert.equal(v.hasEstimates, true);
  assert.deepEqual(v.cells.map((c) => c.sky), ['Snow', 'Sunny', 'Some cloud', 'Snow', 'Sunny', null]);
  assert.equal(wxView(days, 'lodge').total, 6.9); // the lodge's own numbers, never the mountain's
});

test('widget: estimates carry a ~, zero and unknown stay plain', () => {
  assert.equal(inches(3.9, true), '~3.9″');
  assert.equal(inches(0, true), '0″');
  assert.equal(inches(2, false), '2″');
  assert.equal(inches(null, true), '—');
});
