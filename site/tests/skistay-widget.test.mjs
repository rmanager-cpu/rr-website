import test from 'node:test';
import assert from 'node:assert/strict';
import { todayView, dayLook, skiDayLook, dayTickets, inches } from '../src/lib/skistay/widget.ts';
import { overnightSnow } from '../src/lib/skistay/weather.ts';

const night = (est) => ({ low: est, est, high: est, split: false });
const nws = (date, nightIn, day, sky, pop, gust) => ({
  date, source: 'nws', outlook: null, beyond: false, bluebird: false,
  ward: { skiDate: date, night: nightIn === null ? null : night(nightIn), daySnow: day, popMax: pop, skyMax: sky, gustMax: gust },
  lodge: { skiDate: date, night: null, daySnow: day, popMax: pop, skyMax: sky, gustMax: 9 },
});
const gfs = (date) => ({ date, source: 'gfs', lodge: null, ward: null, bluebird: false, beyond: false, outlook: { kind: 'snow', sky: 'cloudy', nightIn: 4, dayIn: 1 } });

test('widget: every kind of day gets a good mood', () => {
  const w = (day, sky, pop) => ({ skiDate: 'x', night: null, daySnow: day, popMax: pop, skyMax: sky, gustMax: 10 });
  assert.equal(dayLook(6, w(0, 10, 5)).mood, 'bluebird');   // fresh snow, clear sky
  assert.equal(dayLook(6, w(3, 95, 90)).mood, 'powder');    // fresh snow, still snowing
  assert.equal(dayLook(0, w(2.5, 95, 90)).mood, 'powder');  // dumping during the day
  assert.equal(dayLook(0, w(0, 10, 5)).mood, 'sunny');      // a dry week is sunshine
  assert.equal(dayLook(1, w(0, 60, 10)).mood, 'sunny');
  assert.equal(dayLook(0, w(0, 95, 30)).mood, 'cruiser');   // gray is an easy day, never a bad one
  assert.equal(dayLook(0, null).mood, 'cruiser');
  assert.deepEqual([w(0, 10, 5), w(0, 60, 10), w(0, 95, 30), w(1.5, 95, 80)].map((x) => dayLook(0, x).sky), ['Sunny', 'Partly sunny', 'Cloudy', 'Snow']);
});

test('widget: today uses the measured snow; after the lifts close it looks to tomorrow', () => {
  const days = [nws('2026-12-05', null, 0, 10, 5, 25), nws('2026-12-06', 5.2, 0, 20, 10, 31)];
  const am = todayView(days, { depth: 36, lastNight: 6 }, 9);
  assert.equal(am.when, 'today');
  assert.equal(am.mood, 'bluebird');
  assert.equal(am.line, '6″ of fresh snow under a blue sky. Send it.'); // measured: no "about"
  assert.equal(am.tonight, 5.2);
  assert.deepEqual([am.lastNight, am.gust, am.gustLodge, am.depth], [6, 25, 9, 36]);

  const dry = todayView(days, { depth: 36, lastNight: 0 }, 9);
  assert.equal(dry.mood, 'sunny');
  assert.equal(dry.headline, 'Sunshine and corduroy.');
  assert.equal(dry.line, 'Blue sky, fresh groomers, goggle tans. Sunscreen up.');
  const partly = todayView([nws('2026-12-05', null, 0, 60, 10, 25), days[1]], { depth: 36, lastNight: 0 }, 9);
  assert.equal(partly.line, 'Sun on fresh groomers, goggle tans. Sunscreen up.'); // no blue-sky promise under part cloud

  const pm = todayView(days, { depth: 36, lastNight: 0 }, 17);
  assert.equal(pm.when, 'tomorrow');
  assert.equal(pm.mood, 'bluebird');
  assert.equal(pm.line, 'About 5″ tonight, then blue sky. Set an alarm.'); // a forecast says "about"
  assert.equal(pm.tonight, 5.2);
  assert.equal(pm.gust, 31);
});

test('widget: nothing invented when the forecast is missing', () => {
  const v = todayView([gfs('2026-12-05'), gfs('2026-12-06')], { depth: null, lastNight: null }, 9);
  assert.deepEqual([v.mood, v.sky, v.snow, v.gust, v.tonight, v.lastNight, v.depth], ['cruiser', null, null, null, null, null, null]);
  assert.equal(skiDayLook(gfs('2026-12-12')), null); // no marks on dates the NWS doesn't reach
  assert.equal(skiDayLook(nws('2026-12-07', 0, 0, 10, 5, 20)).mood, 'sunny');
  assert.equal(inches(null), '—');
  assert.equal(inches(2.1), '2.1″');
});

test('SNOTEL: last night is dawn depth less the evening before, by medians, never negative', () => {
  const rows = (pairs) => [{ data: [{ stationElement: { elementCode: 'SNWD' }, values: pairs.map(([date, value]) => ({ date, value })) }] }];
  const eve = [['2026-12-04 15:00', 30], ['2026-12-04 16:00', 30], ['2026-12-04 17:00', 44], ['2026-12-04 18:00', 31]]; // one jumpy reading
  assert.equal(overnightSnow(rows([...eve, ['2026-12-05 04:00', 36], ['2026-12-05 05:00', 37], ['2026-12-05 06:00', 37]]), '2026-12-05'), 7);
  assert.equal(overnightSnow(rows([...eve, ['2026-12-05 05:00', 29], ['2026-12-05 06:00', 29]]), '2026-12-05'), 0); // settling isn't negative snow
  assert.equal(overnightSnow(rows([...eve, ['2026-12-05 02:00', 36]]), '2026-12-05'), null); // dawn readings not in yet
  assert.equal(overnightSnow(rows([['2026-12-05 05:00', 36]]), '2026-12-05'), null);
});

test('tickets: one per known day, measured snow on today, estimates marked and never a bluebird', () => {
  const far = (date, kind, sky, nightIn, dayIn) => ({ date, source: 'gfs', lodge: null, ward: null, bluebird: false, beyond: false, outlook: { kind, sky, nightIn, dayIn } });
  const none = { date: '2026-12-19', source: null, lodge: null, ward: null, bluebird: false, beyond: true, outlook: null };
  const t = dayTickets([
    nws('2026-12-05', null, 0.5, 10, 5, 25),   // today: the night already happened, so the station's number
    nws('2026-12-06', 5.2, 0, 20, 10, 31),
    nws('2026-12-07', 0, 0, 10, 5, 12),
    far('2026-12-12', 'snow', 'clear', 6, 1),
    far('2026-12-13', 'dry', 'clear', 0, 0),
    far('2026-12-14', 'mix', 'cloudy', 0, 0.4),
    none,
  ], 6, '2026-12-05');
  assert.equal(t.length, 6); // nothing for a day we know nothing about
  assert.deepEqual(t.map((x) => x.total), [6.5, 5.2, 0, 7, 0, 0.4]);
  assert.deepEqual(t.map((x) => x.mood), ['bluebird', 'bluebird', 'sunny', 'powder', 'sunny', 'cruiser']);
  assert.deepEqual(t.map((x) => x.est), [false, false, false, true, true, true]);
  assert.deepEqual(t.map((x) => x.sky), ['Sunny', 'Sunny', 'Sunny', 'Snow', 'Sunny', 'Mix']);
  assert.deepEqual(t.map((x) => x.stamp), ['Today', null, null, null, null, null]);
  assert.equal(dayTickets([nws('2026-12-05', null, 0, 10, 5, 25)], null, '2026-12-05')[0].total, 0); // no reading yet: nothing invented
  // After the lifts close the strip starts tomorrow: stamped so, and last night's measured snow isn't moved onto it.
  const eve = dayTickets([nws('2026-12-06', 5.2, 0, 20, 10, 31), nws('2026-12-07', 0, 0, 10, 5, 12)], 6, '2026-12-05');
  assert.deepEqual(eve.map((x) => [x.stamp, x.total]), [['Tomorrow', 5.2], [null, 0]]);
});
