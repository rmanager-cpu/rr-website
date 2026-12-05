import 'server-only';
import { addDays } from './policy';
import { gfsBins } from './gfs';
import { BLUEBIRD, dayWeather, elevationFt, isBluebird, outlookDay, type DayWeather, type Grid, type Outlook } from './weather';

// The National Weather Service grid forecast at two points (management's pick, Dec 4): River Ranch itself, on
// the Truckee at Alpine Meadows Road, and Ward Peak at the top of Alpine's Summit chair (8,637 ft). They fall on
// two NWS grids (Reno and Sacramento offices). A grid cell averages about 2.5 km of terrain, so the lodge cell
// sits near 6,480 ft and the Ward Peak cell near 8,235 ft; each is shown with its own elevation, never blended.
// The grid reaches about seven days; later days come from NOAA's GFS (gfs.ts). Fetched server-side with an identifying User-Agent and cached for 30 minutes.

const POINTS = {
  lodge: { label: 'Lodge forecast', grid: 'REV/29,93' }, // River Ranch, 39.1823,-120.2011
  ward: { label: 'Upper mountain forecast', grid: 'STO/89,85' }, // Ward Peak, 39.1530,-120.2580
} as const;
const UA = 'RiverRanchLodge-website (www.riverranchlodge.com)';

async function grid(id: string): Promise<Grid | null> {
  try {
    const res = await fetch(`https://api.weather.gov/gridpoints/${id}`, {
      headers: { 'User-Agent': UA, Accept: 'application/geo+json' },
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { properties?: Grid }).properties ?? null;
  } catch {
    return null;
  }
}

export type ForecastDay = {
  date: string;
  lodge: DayWeather | null;
  ward: DayWeather | null;
  bluebird: boolean;
  /** where this day's weather comes from: the NWS grid, else NOAA's GFS outlook, else nothing */
  source: 'nws' | 'gfs' | null;
  /** GFS outlook, only on days the NWS grid doesn't reach */
  outlook: Outlook | null;
  /** no data at all for this day */
  beyond: boolean;
};

export type Forecast = {
  days: ForecastDay[];
  issued: string | null;
  elevations: { lodge: number | null; ward: number | null };
  /** the GFS run used (ISO), when any day comes from it */
  gfsRun: string | null;
};

const known = (w: DayWeather | null) => Boolean(w && (w.night || w.popMax !== null || w.skyMax !== null));

/** 15 days from `from`: NWS where its grid reaches, NOAA GFS after. Null when nothing answers.
 *  `gfs: false` skips the long-range model (the guest widget only shows NWS days). `nowMs` says `from` is
 *  today and already under way, so its ski-day numbers cover the hours that are left. */
export async function skiForecast(from: string, days = 15, opts: { gfs?: boolean; nowMs?: number } = {}): Promise<Forecast | null> {
  const [b, u] = await Promise.all([grid(POINTS.lodge.grid), grid(POINTS.ward.grid)]);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const at = (g: Grid, d: string) => dayWeather(g, d, d === from ? opts.nowMs : undefined);
  const nwsDates = new Set(dates.filter((d) => known(b ? at(b, d) : null) || known(u ? at(u, d) : null)));
  const gfs = opts.gfs === false ? null : await gfsBins(dates.filter((d) => !nwsDates.has(d))).catch(() => null);
  if (!b && !u && !gfs) return null;
  const out: ForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const lodge = b ? at(b, date) : null;
    const ward = u ? at(u, date) : null;
    // Fresh snow is judged up top; sky, precipitation and wind have to pass at the lodge too.
    const bluebird = Boolean(ward && lodge && isBluebird(ward)
      && lodge.popMax !== null && lodge.popMax <= BLUEBIRD.maxPop
      && lodge.skyMax !== null && lodge.skyMax <= BLUEBIRD.maxSky
      && lodge.gustMax !== null && lodge.gustMax < BLUEBIRD.maxGustMph);
    if (nwsDates.has(date)) {
      out.push({ date, lodge, ward, bluebird, source: 'nws', outlook: null, beyond: false });
    } else {
      // The high is moved up to the upper-mountain point, so it reads like the NWS tickets beside it.
      const outlook = gfs ? outlookDay(gfs.bins, date, u ? elevationFt(u) : null) : null;
      out.push({ date, lodge: null, ward: null, bluebird: false, source: outlook ? 'gfs' : null, outlook, beyond: !outlook });
    }
  }
  const issued = [b?.updateTime, u?.updateTime].filter(Boolean).sort()[0] ?? null;
  return {
    days: out,
    issued,
    elevations: { lodge: b ? elevationFt(b) : null, ward: u ? elevationFt(u) : null },
    gfsRun: gfs && out.some((d) => d.source === 'gfs') ? new Date(gfs.runMs).toISOString() : null,
  };
}

/** One short line a manager (or the model) can weigh: "Tue: 0-0.4\" overnight, sky 25%, gusts 41 mph up top". */
export function weatherNote(d: ForecastDay | undefined): string | null {
  if (!d || d.beyond) return null;
  if (d.source === 'gfs' && d.outlook) {
    const o = d.outlook;
    return `NOAA GFS long-range outlook (estimate): ${o.kind === 'snow' ? 'snow likely' : o.kind === 'mix' ? 'rain or mix' : 'dry'}, about ${o.nightIn}" overnight and ${o.dayIn}" during the day at 10:1`;
  }
  const w = d.ward ?? d.lodge;
  if (!w) return null;
  const parts: string[] = [];
  if (w.night) parts.push(w.night.est >= w.night.high ? `${w.night.est}" new overnight` : `about ${w.night.est}" new overnight (up to ${w.night.high}")`);
  if (w.skyMax !== null) parts.push(`sky up to ${w.skyMax}% cloud`);
  if (w.popMax !== null) parts.push(`${w.popMax}% chance of precipitation`);
  if (w.gustMax !== null) parts.push(`gusts to ${w.gustMax} mph up top`);
  if (d.bluebird) parts.push('bluebird');
  return parts.join(', ');
}
