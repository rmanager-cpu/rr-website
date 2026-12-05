// Ski-day weather from the National Weather Service grid forecast. Pure: no imports, so
// tests/skistay-weather.test.mjs runs it directly; lib/skistay/forecast.ts does the fetching.
//
// For a ski date D (Pacific time): "the night before" is D-1 6 PM to D 6 AM, "the ski day" is D 6 AM to 6 PM.
// NWS snow comes in bins (usually 6 hours, on UTC hours) that straddle those boundaries, so night snow is
// given three ways: `low` counts only bins wholly inside the night, `est` splits straddling bins by time
// (the best estimate, what the site shows), `high` counts every bin that touches it (the "up to").
// Anything missing stays null; nothing is invented.

export type GridSeries = { uom?: string; values: { validTime: string; value: number | null }[] };
export type Grid = {
  updateTime?: string;
  elevation?: { unitCode?: string; value: number | null };
  snowfallAmount?: GridSeries;
  skyCover?: GridSeries;
  probabilityOfPrecipitation?: GridSeries;
  windGust?: GridSeries;
  temperature?: GridSeries;
};

export type DayWeather = {
  skiDate: string;
  /** inches of new snow the night before */
  night: { low: number; est: number; high: number; split: boolean } | null;
  /** inches of snow during the ski day (time-split estimate) */
  daySnow: number | null;
  /** highest chance of precipitation during ski hours, % */
  popMax: number | null;
  /** cloudiest sky during ski hours, % */
  skyMax: number | null;
  /** strongest gust during ski hours, mph */
  gustMax: number | null;
  /** warmest it gets during ski hours, °F */
  hiF: number | null;
};

export type BluebirdRules = { minNightSnowIn: number; maxPop: number; maxSky: number; maxGustMph: number };
export const BLUEBIRD: BluebirdRules = { minNightSnowIn: 4, maxPop: 20, maxSky: 30, maxGustMph: 30 };

const HOUR = 3_600_000;

/** "2026-12-04T06:00:00+00:00/PT6H" (or P1DT6H) to [start, end) in epoch ms. */
export function interval(validTime: string): [number, number] | null {
  const [start, dur] = validTime.split('/');
  const t = Date.parse(start);
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(dur ?? '');
  if (Number.isNaN(t) || !m) return null;
  const ms = (Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * HOUR + Number(m[3] ?? 0) * 60_000;
  return ms > 0 ? [t, t + ms] : null;
}

/** Epoch ms of a Pacific wall-clock hour on a date, through DST. */
export function pacific(date: string, hour: number): number {
  const [y, mo, d] = date.split('-').map(Number);
  let guess = Date.UTC(y, mo - 1, d, hour + 8);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' })
      .formatToParts(new Date(guess));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'));
    guess += Date.UTC(y, mo - 1, d, hour) - shown;
  }
  return guess;
}

const addDay = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function toInches(v: number, uom?: string): number | null {
  if (!uom || uom.endsWith(':mm')) return v / 25.4;
  if (uom.endsWith(':cm')) return v / 2.54;
  if (uom.endsWith(':m')) return v / 0.0254;
  return null;
}
function toF(v: number, uom?: string): number | null {
  if (!uom || uom.endsWith('degC')) return v * 9 / 5 + 32;
  if (uom.endsWith('degF')) return v;
  return null;
}
function toMph(v: number, uom?: string): number | null {
  if (!uom || uom.endsWith('km_h-1')) return v / 1.609344;
  if (uom.endsWith('m_s-1')) return v * 2.236936;
  if (uom.endsWith('kt')) return v * 1.150779;
  return null;
}

/** Do the series' intervals cover [a, b) completely (ignoring null values as gaps)? */
function covers(s: GridSeries | undefined, a: number, b: number): boolean {
  if (!s) return false;
  const spans = s.values
    .filter((v) => v.value !== null)
    .map((v) => interval(v.validTime))
    .filter((x): x is [number, number] => x !== null && x[1] > a && x[0] < b)
    .sort((x, y) => x[0] - y[0]);
  let at = a;
  for (const [s0, e0] of spans) {
    if (s0 > at) return false;
    at = Math.max(at, e0);
  }
  return at >= b;
}

function accumulate(s: GridSeries | undefined, a: number, b: number) {
  if (!covers(s, a, b)) return null;
  let low = 0, est = 0, high = 0, split = false;
  for (const v of s!.values) {
    const iv = interval(v.validTime);
    if (!iv || v.value === null || iv[1] <= a || iv[0] >= b) continue;
    const inches = toInches(v.value, s!.uom);
    if (inches === null) return null;
    const overlap = Math.min(iv[1], b) - Math.max(iv[0], a);
    const whole = iv[0] >= a && iv[1] <= b;
    if (whole) low += inches;
    else split = split || inches > 0;
    est += inches * (overlap / (iv[1] - iv[0]));
    high += inches;
  }
  const r = (x: number) => Math.round(x * 10) / 10;
  return { low: r(low), est: r(est), high: r(high), split };
}

function peak(s: GridSeries | undefined, a: number, b: number, conv: (v: number) => number | null = (v) => v): number | null {
  if (!covers(s, a, b)) return null;
  let max = -Infinity;
  for (const v of s!.values) {
    const iv = interval(v.validTime);
    if (!iv || v.value === null || iv[1] <= a || iv[0] >= b) continue;
    const x = conv(v.value);
    if (x === null) return null;
    max = Math.max(max, x);
  }
  return Number.isFinite(max) ? Math.round(max) : null;
}

/** `fromMs` (for today, once the day is under way): the ski-day numbers cover what's left of it, since the
 *  grid drops hours that have passed. */
export function dayWeather(g: Grid, skiDate: string, fromMs?: number): DayWeather {
  const nightA = pacific(addDay(skiDate, -1), 18);
  const dayB = pacific(skiDate, 18);
  const sixAm = pacific(skiDate, 6);
  const dayA = fromMs !== undefined && fromMs > sixAm && fromMs < dayB ? Math.floor(fromMs / HOUR) * HOUR : sixAm;
  const day = accumulate(g.snowfallAmount, dayA, dayB);
  return {
    skiDate,
    night: accumulate(g.snowfallAmount, nightA, sixAm),
    daySnow: day ? day.est : null,
    popMax: peak(g.probabilityOfPrecipitation, dayA, dayB),
    skyMax: peak(g.skyCover, dayA, dayB),
    gustMax: peak(g.windGust, dayA, dayB, (v) => toMph(v, g.windGust?.uom)),
    hiF: peak(g.temperature, dayA, dayB, (v) => toF(v, g.temperature?.uom)),
  };
}

/** True only when every number is known and passes. Night snow is the best estimate (time-split bins). */
export function isBluebird(w: DayWeather, r: BluebirdRules = BLUEBIRD): boolean {
  if (!w.night || w.popMax === null || w.skyMax === null || w.gustMax === null) return false;
  return w.night.est >= r.minNightSnowIn && w.popMax <= r.maxPop && w.skyMax <= r.maxSky && w.gustMax < r.maxGustMph;
}

/** The grid's elevation in feet, or null. */
export function elevationFt(g: Grid): number | null {
  const e = g.elevation;
  if (!e || e.value === null) return null;
  return Math.round(e.unitCode?.endsWith(':ft') ? e.value : e.value / 0.3048);
}

// ---- NOAA GFS outlook (days past the NWS grid) ----------------------------------------------------
// One GFS grid point (0.25 degrees, about 17 miles) covers the whole area, so the outlook is one regional
// line per day, never an upper/lodge split. Its inches are estimates, worked out one way and said so on the
// page: precipitation (mm of water) x the share falling as snow / 25.4 x 10 (ten inches of snow per inch of
// water, the standard ratio; never raised to make a number look bigger).

/** One six-hour GFS bin ending at `endMs`. */
export type GfsBin = {
  endMs: number; precipMm: number | null; snowFrac: number | null; cloudPct: number | null;
  /** the bin's 2 m maximum temperature (kelvin) and the surface gust at its end (m/s), when NOMADS has them */
  tmaxK?: number | null; gustMs?: number | null;
  /** the model's ground height for its grid cell, metres (smoothed: well below the peaks) */
  cellM?: number | null;
};
export type Outlook = {
  kind: 'snow' | 'mix' | 'dry';
  sky: 'clear' | 'some' | 'cloudy' | null;
  /** estimated inches of snow, about 4 PM to 4 AM and 4 AM to 4 PM Pacific, at 10:1 */
  nightIn: number;
  dayIn: number;
  /** the day's high (°F), moved from the model cell's height up to `atFt`, and the cell's top gust (mph).
   *  The gust is at the cell's smoothed ground, far calmer than a ridge: kept for reference, not for guests. */
  hiF: number | null;
  gust: number | null;
};

/** Snow-to-liquid ratio for GFS estimates: the standard 10:1. */
export const SNOW_RATIO = 10;
const snowIn = (bs: GfsBin[]) =>
  Math.round((bs.reduce((s, b) => s + (b.precipMm as number) * (b.snowFrac as number), 0) / 25.4) * SNOW_RATIO * 10) / 10;

/**
 * The outlook for a ski date: its four bins from 4 PM the day before to 4 PM (Pacific, about), which are the
 * GFS bins ending at 06, 12, 18 and 24 UTC of that date. Null unless all four are there.
 */
/** Air cools about 3.5 °F per 1,000 ft of climb: the standard rate, used to move the model's high up the hill. */
export const LAPSE_F_PER_1000FT = 3.5;

export function outlookDay(bins: GfsBin[], skiDate: string, atFt: number | null = null): Outlook | null {
  const day = Date.parse(`${skiDate}T00:00:00Z`);
  const want = [6, 12, 18, 24].map((h) => day + h * HOUR);
  const got = want.map((t) => bins.find((b) => b.endMs === t));
  if (got.some((b) => !b || b.precipMm === null || b.snowFrac === null)) return null;
  const precip = got.reduce((s, b) => s + (b!.precipMm as number), 0);
  const snowy = got.reduce((s, b) => s + (b!.precipMm as number) * (b!.snowFrac as number), 0);
  const kind = precip < 1 ? 'dry' : snowy / precip >= 0.5 ? 'snow' : 'mix';
  // Daytime sky: the bins ending 18 and 24 UTC (10 AM to 4 PM Pacific, about).
  const day2 = [got[2]!.cloudPct, got[3]!.cloudPct];
  const cloud = day2.every((c) => c !== null) ? ((day2[0] as number) + (day2[1] as number)) / 2 : null;
  // Ski-day high and gust: the bins ending 18 and 24 UTC again (about 4 AM to 4 PM Pacific for the high).
  const maxOf = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => typeof x === 'number'); return v.length ? Math.max(...v) : null; };
  const tK = maxOf([got[2]!.tmaxK, got[3]!.tmaxK]);
  const cellFt = maxOf(got.map((b) => b!.cellM));
  // No height to correct from or to, no high: the cell's own number runs warm for the upper mountain.
  const hiF = tK === null || cellFt === null || atFt === null ? null
    : Math.round((tK - 273.15) * 1.8 + 32 - (LAPSE_F_PER_1000FT * (atFt - cellFt / 0.3048)) / 1000);
  const gMs = maxOf([got[2]!.gustMs, got[3]!.gustMs]);
  return {
    kind,
    sky: cloud === null ? null : cloud <= 30 ? 'clear' : cloud <= 70 ? 'some' : 'cloudy',
    hiF,
    gust: gMs === null ? null : Math.round(gMs * 2.23694),
    nightIn: snowIn([got[0]!, got[1]!]),
    dayIn: snowIn([got[2]!, got[3]!]),
  };
}

// ---- Snow on the ground (NRCS SNOTEL) --------------------------------------------------------------

export type SnowDepth = { inches: number; at: string };

/** The newest snow-depth reading in an NRCS AWDB answer, or null. `at` is the station's local time. */
export function latestDepth(json: unknown): SnowDepth | null {
  const rows = (json as { data?: { stationElement?: { elementCode?: string }; values?: { date: string; value: number | null }[] }[] }[])?.[0]?.data
    ?.find((d) => d.stationElement?.elementCode === 'SNWD')?.values ?? [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = rows[i];
    if (typeof v?.value === 'number' && v.value >= 0) return { inches: Math.round(v.value), at: v.date };
  }
  return null;
}

/** New snow last night, measured: the station's snow depth around dawn (4-8 AM) less the depth the evening
 *  before (3-6 PM), each the median of its hourly readings so one jumpy reading can't invent snow. Whole
 *  inches, never below zero; null until the dawn readings are in. `today` is the station's local date. */
export function overnightSnow(json: unknown, today: string): number | null {
  const rows = (json as { data?: { stationElement?: { elementCode?: string }; values?: { date: string; value: number | null }[] }[] }[])?.[0]?.data
    ?.find((d) => d.stationElement?.elementCode === 'SNWD')?.values ?? [];
  const yesterday = addDay(today, -1);
  const pick = (day: string, a: number, b: number) => rows
    .filter((v) => typeof v?.value === 'number' && v.value >= 0 && v.date.startsWith(day) && Number(v.date.slice(11, 13)) >= a && Number(v.date.slice(11, 13)) <= b)
    .map((v) => v.value as number).sort((x, y) => x - y);
  const median = (xs: number[]) => (xs.length ? xs[Math.floor((xs.length - 1) / 2)] : null);
  const evening = median(pick(yesterday, 15, 18));
  const dawn = median(pick(today, 4, 8));
  if (evening === null || dawn === null) return null;
  return Math.max(0, Math.round(dawn - evening));
}
