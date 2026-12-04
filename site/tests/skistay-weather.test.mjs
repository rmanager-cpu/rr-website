// Ski-day weather from NWS grid data. Run: node --test "tests/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { interval, pacific, dayWeather, isBluebird, elevationFt } from '../src/lib/skistay/weather.ts';

const mm = (inches) => inches * 25.4;
const s = (uom, rows) => ({ uom, values: rows.map(([validTime, value]) => ({ validTime, value })) });

test('intervals and Pacific hours (PST and PDT)', () => {
  assert.deepEqual(interval('2026-12-08T06:00:00+00:00/PT6H'), [Date.parse('2026-12-08T06:00:00Z'), Date.parse('2026-12-08T12:00:00Z')]);
  assert.equal(interval('2026-12-08T00:00:00+00:00/P1DT6H')[1] - Date.parse('2026-12-08T00:00:00Z'), 30 * 3_600_000);
  assert.equal(interval('nonsense'), null);
  assert.equal(new Date(pacific('2026-12-08', 6)).toISOString(), '2026-12-08T14:00:00.000Z');
  assert.equal(new Date(pacific('2027-04-06', 6)).toISOString(), '2027-04-06T13:00:00.000Z');
});

// Ski Tuesday Dec 8. Night = Mon 6 PM to Tue 6 AM PST = Tue 02:00Z to 14:00Z.
// Bins: 00-06Z straddles (4 of 6 h in the night), 06-12Z inside, 12-18Z straddles (2 of 6 h).
const clear = (over = {}) => ({
  elevation: { unitCode: 'wmoUnit:m', value: 1915.0584 },
  snowfallAmount: s('wmoUnit:mm', [
    ['2026-12-08T00:00:00+00:00/PT6H', mm(3)],
    ['2026-12-08T06:00:00+00:00/PT6H', mm(5)],
    ['2026-12-08T12:00:00+00:00/PT6H', mm(0)],
    ['2026-12-08T18:00:00+00:00/PT6H', mm(0)],
    ['2026-12-09T00:00:00+00:00/PT6H', mm(0)],
  ]),
  skyCover: s('wmoUnit:percent', [['2026-12-08T12:00:00+00:00/PT14H', 10]]),
  probabilityOfPrecipitation: s('wmoUnit:percent', [['2026-12-08T12:00:00+00:00/PT14H', 5]]),
  windGust: s('wmoUnit:km_h-1', [['2026-12-08T12:00:00+00:00/PT14H', 30]]),
  ...over,
});

test('night snow three ways; the day in mph', () => {
  const w = dayWeather(clear(), '2026-12-08');
  assert.deepEqual(w.night, { low: 5, est: 7, high: 8, split: true });
  assert.equal(w.daySnow, 0);
  assert.equal(w.gustMax, 19);
  assert.equal(w.skyMax, 10);
  assert.equal(isBluebird(w), true);
  assert.equal(elevationFt(clear()), 6283);
});

test('bluebird needs every number and every test', () => {
  assert.equal(isBluebird(dayWeather(clear({ windGust: s('wmoUnit:km_h-1', [['2026-12-08T12:00:00+00:00/PT14H', 50]]) }), '2026-12-08')), false); // 31 mph
  assert.equal(isBluebird(dayWeather(clear({ skyCover: s('wmoUnit:percent', [['2026-12-08T12:00:00+00:00/PT6H', 10]]) }), '2026-12-08')), false); // sky ends at noon: unknown
  const thin = clear({ snowfallAmount: s('wmoUnit:mm', [['2026-12-08T00:00:00+00:00/PT6H', mm(6)], ['2026-12-08T06:00:00+00:00/PT6H', mm(3)], ['2026-12-08T12:00:00+00:00/PT12H', 0]]) });
  const w = dayWeather(thin, '2026-12-08');
  assert.equal(w.night.low, 3); // the 6" straddling bin may have fallen before 6 PM: no claim on it
  assert.equal(isBluebird(w), false);
});

test('missing data stays unknown', () => {
  const w = dayWeather({ snowfallAmount: s('wmoUnit:mm', [['2026-12-08T06:00:00+00:00/PT6H', 10]]) }, '2026-12-08');
  assert.equal(w.night, null);
  assert.equal(w.popMax, null);
  assert.equal(isBluebird(w), false);
});

test('runs on a real NWS grid shape', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const f = process.env.NWS_SAMPLE;
  if (!f || !existsSync(f)) return; // optional: NWS_SAMPLE=path/to/gridpoint.json
  const g = JSON.parse(readFileSync(f, 'utf8')).properties;
  const w = dayWeather(g, '2026-12-06');
  assert.ok(w.night === null || w.night.low <= w.night.est + 0.05 && w.night.est <= w.night.high + 0.05);
});
