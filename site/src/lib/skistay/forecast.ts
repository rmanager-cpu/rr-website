import 'server-only';
import { addDays } from './policy';
import { BLUEBIRD, dayWeather, elevationFt, isBluebird, type DayWeather, type Grid } from './weather';

// The National Weather Service grid forecast at two points (management's pick, Dec 4): River Ranch itself, on
// the Truckee at Alpine Meadows Road, and Ward Peak at the top of Alpine's Summit chair (8,637 ft). They fall on
// two NWS grids (Reno and Sacramento offices). A grid cell averages about 2.5 km of terrain, so the lodge cell
// sits near 6,480 ft and the Ward Peak cell near 8,235 ft; each is shown with its own elevation, never blended.
// The grid reaches about seven days; later days are "Beyond forecast". Fetched server-side with an identifying User-Agent and cached for 30 minutes.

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
  /** the grid has nothing for this day */
  beyond: boolean;
};

export type Forecast = {
  days: ForecastDay[];
  issued: string | null;
  elevations: { lodge: number | null; ward: number | null };
  source: string;
};

const known = (w: DayWeather | null) => Boolean(w && (w.night || w.popMax !== null || w.skyMax !== null));

/** 15 days from `from`. Null when neither grid answers. */
export async function skiForecast(from: string, days = 15): Promise<Forecast | null> {
  const [b, u] = await Promise.all([grid(POINTS.lodge.grid), grid(POINTS.ward.grid)]);
  if (!b && !u) return null;
  const out: ForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const lodge = b ? dayWeather(b, date) : null;
    const ward = u ? dayWeather(u, date) : null;
    // Fresh snow is judged up top; sky, precipitation and wind have to pass at the lodge too.
    const bluebird = Boolean(ward && lodge && isBluebird(ward)
      && lodge.popMax !== null && lodge.popMax <= BLUEBIRD.maxPop
      && lodge.skyMax !== null && lodge.skyMax <= BLUEBIRD.maxSky
      && lodge.gustMax !== null && lodge.gustMax < BLUEBIRD.maxGustMph);
    out.push({ date, lodge, ward, bluebird, beyond: !known(lodge) && !known(ward) });
  }
  const issued = [b?.updateTime, u?.updateTime].filter(Boolean).sort()[0] ?? null;
  return {
    days: out,
    issued,
    elevations: { lodge: b ? elevationFt(b) : null, ward: u ? elevationFt(u) : null },
    source: 'National Weather Service (Reno and Sacramento offices), grid forecast',
  };
}

/** One short line a manager (or the model) can weigh: "Tue: 0-0.4\" overnight, sky 25%, gusts 41 mph up top". */
export function weatherNote(d: ForecastDay | undefined): string | null {
  if (!d || d.beyond) return null;
  const w = d.ward ?? d.lodge;
  if (!w) return null;
  const parts: string[] = [];
  if (w.night) parts.push(w.night.low === w.night.high ? `${w.night.low}" new overnight` : `${w.night.low}-${w.night.high}" new overnight`);
  if (w.skyMax !== null) parts.push(`sky up to ${w.skyMax}% cloud`);
  if (w.popMax !== null) parts.push(`${w.popMax}% chance of precipitation`);
  if (w.gustMax !== null) parts.push(`gusts to ${w.gustMax} mph up top`);
  if (d.bluebird) parts.push('bluebird');
  return parts.join(', ');
}
