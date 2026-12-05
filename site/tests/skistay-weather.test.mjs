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
  const thin = clear({ snowfallAmount: s('wmoUnit:mm', [['2026-12-08T00:00:00+00:00/PT6H', mm(1.5)], ['2026-12-08T06:00:00+00:00/PT6H', mm(1)], ['2026-12-08T12:00:00+00:00/PT12H', 0]]) });
  const w = dayWeather(thin, '2026-12-08');
  assert.equal(w.night.low, 1);
  assert.equal(w.night.est, 2); // best estimate: two-thirds of the straddling bin, under the 4" bar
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

test('GFS outlook: one line a day, snow/mix/dry from four bins, nothing when a bin is missing', async () => {
  const { outlookDay } = await import('../src/lib/skistay/weather.ts');
  const H = 3_600_000, d = Date.parse('2026-12-14T00:00:00Z');
  const bin = (h, precipMm, snowFrac, cloudPct) => ({ endMs: d + h * H, precipMm, snowFrac, cloudPct });
  assert.deepEqual(outlookDay([bin(6, 6, 1, 90), bin(12, 4, 1, 90), bin(18, 0, 0, 90), bin(24, 0, 0, 80)], '2026-12-14'), { kind: 'snow', sky: 'cloudy', nightIn: 3.9, dayIn: 0, hiF: null, gust: null });
  assert.deepEqual(outlookDay([bin(6, 3, 0, 50), bin(12, 0, 0, 40), bin(18, 0, 0, 20), bin(24, 0, 0, 10)], '2026-12-14'), { kind: 'mix', sky: 'clear', nightIn: 0, dayIn: 0, hiF: null, gust: null });
  assert.deepEqual(outlookDay([bin(6, 0.2, 0, 50), bin(12, 0, 0, 40), bin(18, 0, 0, 50), bin(24, 0, 0, 60)], '2026-12-14'), { kind: 'dry', sky: 'some', nightIn: 0, dayIn: 0, hiF: null, gust: null });
  assert.equal(outlookDay([bin(6, 0, 0, 0), bin(12, 0, 0, 0), bin(18, 0, 0, 0)], '2026-12-14'), null);
  // 10:1, never more: 12.7 mm of water, half of it snow, in the day bins is 2.5"
  assert.equal(outlookDay([bin(6, 0, 0, 0), bin(12, 0, 0, 0), bin(18, 12.7, 0.5, 90), bin(24, 0, 0, 90)], '2026-12-14').dayIn, 2.5);
  // The ski-day high and gust come from the two day bins (272.04 K is 30 F, 11 m/s is 25 mph; the night bins
  // don't count), and the high is moved up: a 1,828.8 m (6,000 ft) cell to 8,000 ft is 7 F cooler.
  const hb = (h, tmaxK, gustMs) => ({ ...bin(h, 0, 0, 10), tmaxK, gustMs, cellM: 1828.8 });
  const days = [hb(6, 280, 30), hb(12, 275, 30), hb(18, 270.37, 6), hb(24, 272.04, 11)];
  const o = outlookDay(days, '2026-12-14', 8000);
  assert.equal(o.hiF, 23); assert.equal(o.gust, 25);
  assert.equal(outlookDay(days, '2026-12-14').hiF, null); // no height to move it to, no high
});

test('GRIB2 reader: simple packing, periods, and skips what it cannot read', async () => {
  const { readGrib } = await import('../src/lib/skistay/grib.ts');
  const { readFileSync, existsSync } = await import('node:fs');
  const f = process.env.GFS_SAMPLE;
  if (!f || !existsSync(f)) return; // optional: GFS_SAMPLE=path/to/cut.grb2
  const fields = readGrib(new Uint8Array(readFileSync(f)));
  const apcp = fields.find((x) => x.category === 1 && x.parameter === 8 && x.periodHours === 6);
  assert.ok(apcp && apcp.value !== null && apcp.value >= 0);
  assert.equal(readGrib(new Uint8Array([1, 2, 3])).length, 0);
});

test('SNOTEL: newest real depth reading, nothing invented', async () => {
  const { latestDepth } = await import('../src/lib/skistay/weather.ts');
  const ans = (values) => [{ stationTriplet: '784:CA:SNTL', data: [{ stationElement: { elementCode: 'SNWD' }, values }] }];
  assert.deepEqual(latestDepth(ans([{ date: '2026-12-04 01:00', value: 34 }, { date: '2026-12-04 02:00', value: 35 }, { date: '2026-12-04 03:00', value: null }])), { inches: 35, at: '2026-12-04 02:00' });
  assert.equal(latestDepth(ans([])), null);
  assert.equal(latestDepth(null), null);
});
