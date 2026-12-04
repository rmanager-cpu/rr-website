import 'server-only';
import { latestDepth, type SnowDepth } from './weather';

// Snow on the ground from the NRCS SNOTEL station at Squaw Valley G.C. (784:CA:SNTL, 8,010 ft), a measured
// reading, not a forecast. Public USDA data, no key; cached for an hour. Null when the station doesn't answer.

export const SNOTEL = { id: '784:CA:SNTL', name: 'Squaw Valley G.C. SNOTEL', elevationFt: 8010 } as const;
const UA = 'RiverRanchLodge-website (www.riverranchlodge.com)';

export async function snowOnGround(now = Date.now()): Promise<SnowDepth | null> {
  const day = (ms: number) => new Date(ms - 8 * 3_600_000).toISOString().slice(0, 10);
  const url = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data'
    + `?stationTriplets=${encodeURIComponent(SNOTEL.id)}&elements=SNWD&duration=HOURLY`
    + `&beginDate=${day(now - 86_400_000)}%2000:00&endDate=${day(now)}%2023:00`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return latestDepth(await res.json());
  } catch {
    return null;
  }
}
