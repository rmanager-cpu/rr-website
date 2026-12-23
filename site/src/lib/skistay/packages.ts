import 'server-only';
import { unstable_cache } from 'next/cache';
import { liveAvailability } from '@/lib/bookingcenter/api';
import { isShortStayPlan } from '@/lib/bookingcenter/short-stays';
import { todayInTahoe } from '@/lib/events/recurrence';
import { skiForecast } from './forecast';
import { skiReleases } from './live';
import { assembleWeek, SNOW_RULES, stayJobs, weekSnow, type PackageWeek, type StayCheck, type StayJob } from './package-weeks';
import { addDays } from './policy';
import { snowReport } from './snotel';
import { dayTickets, type DayTicket } from './widget';

// The live Ski & Stay package weeks for the wizard on /stay/packages: each weekly release, cut down to the arrivals
// and stay lengths BookingCenter has a package room open for (rules in package-weeks.ts), plus the snow note for
// weeks the forecast reaches. Each stay's search is cached for ten minutes, so the page's five-minute rebuilds don't
// each go back to BookingCenter thirty-odd times; the wizard checks live again before anyone books.

const AT_ONCE = 6;
const CACHE_SECONDS = 10 * 60;

/** Room types with a regular rate open for the stay (one guest, as the wizard searches). Throws when live rates
 *  are off, BookingCenter doesn't answer, or it's the test system: the stay then counts as unknown, not full. */
async function openRooms(checkIn: string, checkOut: string): Promise<string[]> {
  const pending = liveAvailability({ checkIn, checkOut, guests: 1 });
  if (!pending) throw new Error('live rates are off');
  const live = await pending;
  if (live.test) throw new Error('BookingCenter test system');
  // A short-stay (gap) plan isn't a package: a room open only on one doesn't count.
  return [...new Set(live.rooms.filter((r) => r.unitsLeft > 0 && !isShortStayPlan(r.plan)).map((r) => r.code))];
}
const cachedOpenRooms = unstable_cache(openRooms, ['ski-package-stay-v1'], { revalidate: CACHE_SECONDS, tags: ['ski-packages'] });

async function check(job: StayJob): Promise<StayCheck> {
  try {
    return { ...job, open: await cachedOpenRooms(job.arrival, addDays(job.arrival, job.nights)) };
  } catch {
    return { ...job, open: null };
  }
}

/** The forecast as day tickets from today, for the snow notes. Empty when the forecast doesn't answer. */
async function forecastTickets(today: string): Promise<DayTicket[]> {
  const now = Date.now();
  const [forecast, snow] = await Promise.all([
    skiForecast(today, 15, { nowMs: now }).catch(() => null),
    snowReport(now).catch(() => ({ depth: null, lastNight: null })),
  ]);
  return forecast ? dayTickets(forecast.days, snow.lastNight, today) : [];
}

/** The package weeks a guest can book now, soonest first. Empty when none is live or open. Never throws. */
export async function skiPackageWeeks(): Promise<PackageWeek[]> {
  try {
    const today = todayInTahoe();
    const releases = await skiReleases();
    const jobs = [...new Map(releases.flatMap(stayJobs).map((j) => [`${j.arrival}|${j.nights}`, j])).values()];
    const checks: StayCheck[] = [];
    for (let i = 0; i < jobs.length; i += AT_ONCE) checks.push(...(await Promise.all(jobs.slice(i, i + AT_ONCE).map(check))));

    const weeks = releases
      .map((r) => assembleWeek(r, checks))
      .filter((w): w is Omit<PackageWeek, 'snow'> => w !== null)
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    // Only fetch the forecast when some week is close enough to get a snow note.
    const near = (w: Omit<PackageWeek, 'snow'>) => addDays(w.weekStart, -1) <= addDays(today, SNOW_RULES.maxLeadDays);
    const tickets = weeks.some(near) ? await forecastTickets(today) : [];
    return weeks.map((w) => ({ ...w, snow: near(w) ? weekSnow(w.weekStart, today, tickets) : null }));
  } catch (e) {
    console.error('ski packages:', e instanceof Error ? e.message : e);
    return [];
  }
}
