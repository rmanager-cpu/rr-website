import 'server-only';
import { readGrib } from './grib';
import type { GfsBin } from './weather';

// NOAA's GFS model for the days past the NWS forecast, from NOAA's NOMADS server (public, free, no key).
// One grid point: 39.25 N, 120.25 W, over Alpine Meadows (a 0.25-degree cell, about 17 miles across). For each
// six-hour bin it asks NOMADS' grib filter for that one point and four fields: precipitation over the bin
// (APCP), the share of the bin with snow falling (CSNOW), cloud cover (TCDC) and gusts (GUST). Each file is
// about 1.3 KB and cached for six hours; a new model run is picked up when its files are all there.

const UA = 'RiverRanchLodge-website (www.riverranchlodge.com)';
const HOUR = 3_600_000;
const POINT = 'subregion=&toplat=39.25&bottomlat=39.25&leftlon=239.75&rightlon=239.75';

const ymdh = (ms: number) => {
  const d = new Date(ms);
  return { ymd: d.toISOString().slice(0, 10).replace(/-/g, ''), hh: String(d.getUTCHours()).padStart(2, '0') };
};
const fname = (hh: string, h: number) => `gfs.t${hh}z.pgrb2.0p25.f${String(h).padStart(3, '0')}`;

async function exists(runMs: number, h: number): Promise<boolean> {
  const { ymd, hh } = ymdh(runMs);
  try {
    const res = await fetch(`https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod/gfs.${ymd}/${hh}/atmos/${fname(hh, h)}.idx`, {
      method: 'HEAD', headers: { 'User-Agent': UA }, next: { revalidate: 1800 }, signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** The newest run that already has the last hour we need. */
async function latestRun(now: number, lastEndMs: number): Promise<number | null> {
  const newest = Math.floor(now / (6 * HOUR)) * 6 * HOUR;
  for (let k = 0; k < 5; k++) {
    const run = newest - k * 6 * HOUR;
    const h = Math.round((lastEndMs - run) / HOUR);
    if (h > 384) continue;
    if (await exists(run, h)) return run;
  }
  return null;
}

async function bin(runMs: number, endMs: number): Promise<GfsBin> {
  const { ymd, hh } = ymdh(runMs);
  const h = Math.round((endMs - runMs) / HOUR);
  const url = `https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?dir=%2Fgfs.${ymd}%2F${hh}%2Fatmos&file=${fname(hh, h)}`
    + `&var_APCP=on&var_CSNOW=on&var_TCDC=on&var_GUST=on&var_TMAX=on&var_HGT=on&lev_surface=on&lev_entire_atmosphere=on&lev_2_m_above_ground=on&${POINT}`;
  const empty: GfsBin = { endMs, precipMm: null, snowFrac: null, cloudPct: null, tmaxK: null, gustMs: null, cellM: null };
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, next: { revalidate: 21600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return empty;
    const fields = readGrib(new Uint8Array(await res.arrayBuffer()));
    // Six-hour statistics over this bin (product template 4.8 starting six hours before its end).
    const over = (cat: number, num: number) => fields.find((f) => f.category === cat && f.parameter === num && f.template === 8 && f.forecastHour === h - 6 && f.periodHours === 6)?.value ?? null;
    // The gust is at the bin's end (template 4.0); TMAX is the six-hour maximum at 2 m (template 4.8).
    const gustMs = fields.find((f) => f.category === 2 && f.parameter === 22 && f.template === 0 && f.forecastHour === h)?.value ?? null;
    const cellM = fields.find((f) => f.category === 3 && f.parameter === 5 && f.template === 0)?.value ?? null;
    return { endMs, precipMm: over(1, 8), snowFrac: over(1, 195), cloudPct: over(6, 1), tmaxK: over(0, 4), gustMs, cellM };
  } catch {
    return empty;
  }
}

export type GfsOutlookData = { runMs: number; bins: GfsBin[] };

/** Six-hour bins covering the given ski dates (each date's four bins), from the newest complete run. */
export async function gfsBins(dates: string[], now = Date.now()): Promise<GfsOutlookData | null> {
  if (!dates.length) return null;
  const ends = dates.flatMap((d) => [6, 12, 18, 24].map((h) => Date.parse(`${d}T00:00:00Z`) + h * HOUR));
  const run = await latestRun(now, Math.max(...ends));
  if (run === null) return null;
  const todo = ends.filter((e) => e - run > 6 * HOUR && e - run <= 384 * HOUR);
  const bins: GfsBin[] = [];
  // A few at a time: NOMADS asks clients to keep it gentle.
  for (let i = 0; i < todo.length; i += 4) bins.push(...(await Promise.all(todo.slice(i, i + 4).map((e) => bin(run, e)))));
  // NOMADS drops the odd request (slow, or busy), and one empty bin blanks its whole day: ask again for those,
  // a moment later and two at a time, at most twice.
  for (let pass = 0; pass < 2; pass++) {
    const empty = bins.flatMap((b, i) => (b.precipMm === null ? [i] : []));
    if (!empty.length) break;
    await new Promise((r) => setTimeout(r, 1500));
    for (let j = 0; j < empty.length; j += 2) {
      const batch = empty.slice(j, j + 2);
      const again = await Promise.all(batch.map((i) => bin(run, bins[i].endMs)));
      batch.forEach((i, k) => { bins[i] = again[k]; });
    }
  }
  return { runMs: run, bins };
}
