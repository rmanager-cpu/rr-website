import type { ReleaseSummary } from './live';
import type { DayTicket } from './widget';

// The Ski & Stay package wizard on /stay/packages (Alex, Dec 22 2026: the weather calendar is gone; show only the
// nights and rooms that actually have a package). Pure: no imports with side effects, so
// tests/skistay-package-weeks.test.mjs runs it directly; lib/skistay/packages.ts does the BookingCenter searches.
//
// A weekly release says which arrivals and stay lengths carry lift tickets. BookingCenter has the last word on
// whether a package room is open for that stay: on Dec 22 every Jan 3 two-night stay was closed (three-night
// minimum) and every five-night stay was closed ("Maximum Stay"), and the old calendar offered them anyway. So
// each arrival keeps only the stay lengths BookingCenter will sell, and a week with none is left off. A search
// that doesn't answer keeps its stay: the wizard checks live again before anyone books.
//
// The snow note: for a week starting soon enough that the forecast reaches the whole week before it, the new
// snow expected that week, and "Fresh pow" once it adds up to a powder week. Weeks further out get nothing at all
// (Alex: "for too far out packages, do absolutely nothing").

export type StayJob = { arrival: string; nights: number };
/** `open`: the room types BookingCenter has open for the stay; null when it didn't answer. */
export type StayCheck = StayJob & { open: string[] | null };

export type PackageStay = { nights: number; checkOut: string };
export type PackageArrival = { arrival: string; stays: PackageStay[] };
export type WeekSnow = {
  /** the days counted: the week before the package week, or what's left of it */
  from: string;
  to: string;
  /** whole inches; a long-range estimate is rounded to the nearest 5 */
  inches: number;
  /** some of the days come from NOAA's GFS model, not the National Weather Service */
  estimate: boolean;
  /** enough for a powder week */
  pow: boolean;
  /** the last day the National Weather Service forecast covers, when it covers any */
  nwsThrough: string | null;
};
export type PackageWeek = {
  id: string;
  title: string;
  release: ReleaseSummary['release'];
  /** the first arrival the release still sells: the snow note counts the week before it */
  weekStart: string;
  arrivals: PackageArrival[];
  /** package room types open for at least one stay */
  rooms: string[];
  /** lift ticket prices by the shortest stay that gets them, cheapest last */
  prices: { fromNights: number; ticketPriceCents: number }[];
  snow: WeekSnow | null;
};

/** A calendar date plus whole days, 'YYYY-MM-DD' (no time zone drift). Here, not imported, so node --test runs this file. */
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const SNOW_RULES = {
  /** the whole week before must end within this many days of today (the GFS model reaches 16; past ~12 it's noise) */
  maxLeadDays: 12,
  /** a week with at least this much new snow forecast is a powder week */
  powInches: 6,
  /** less than this and the note isn't shown (the weather is never bad: management, Dec 4) */
  minInches: 1,
} as const;

/** The stays a release sells: every arrival with every allowed length that checks out by its last checkout. */
export function stayJobs(r: Pick<ReleaseSummary, 'release' | 'dates'>): StayJob[] {
  const rel = r.release;
  const lengths = Object.keys(rel.tiers).map(Number).filter((n) => n >= rel.minNights && n <= rel.maxNights).sort((a, b) => a - b);
  return r.dates.flatMap(({ arrival }) => lengths.filter((n) => addDays(arrival, n) <= rel.lastCheckout).map((nights) => ({ arrival, nights })));
}

/** One release as the wizard shows it, or null when no stay of it is open (or its tickets are gone). */
export function assembleWeek(r: Pick<ReleaseSummary, 'id' | 'title' | 'release' | 'dates'>, checks: StayCheck[]): Omit<PackageWeek, 'snow'> | null {
  if (r.release.ticketsLeft <= 0 || !r.dates.length) return null;
  const wanted = new Set(stayJobs(r).map((j) => `${j.arrival}|${j.nights}`));
  const rooms = new Set<string>();
  const arrivals: PackageArrival[] = [];
  for (const { arrival } of r.dates) {
    const stays: PackageStay[] = [];
    for (const c of checks) {
      if (c.arrival !== arrival || !wanted.has(`${c.arrival}|${c.nights}`)) continue;
      const packaged = Object.keys(r.release.tiers[c.nights]?.packageMap ?? {});
      const open = c.open === null ? packaged : packaged.filter((code) => c.open!.includes(code));
      if (!open.length) continue;
      open.forEach((code) => rooms.add(code));
      stays.push({ nights: c.nights, checkOut: addDays(arrival, c.nights) });
    }
    if (stays.length) arrivals.push({ arrival, stays: stays.sort((a, b) => a.nights - b.nights) });
  }
  if (!arrivals.length) return null;

  const offered = [...new Set(arrivals.flatMap((a) => a.stays.map((s) => s.nights)))].sort((a, b) => a - b);
  const prices: PackageWeek['prices'] = [];
  for (const n of offered) {
    const cents = r.release.tiers[n].ticketPriceCents;
    if (prices[prices.length - 1]?.ticketPriceCents !== cents) prices.push({ fromNights: n, ticketPriceCents: cents });
  }
  return { id: r.id, title: r.title, release: r.release, weekStart: r.dates[0].arrival, arrivals, rooms: [...rooms], prices };
}

/** New snow expected the week before `weekStart`, from the forecast's day tickets (today first). Null when that
 *  week is too far out for the forecast, already over, not fully covered, or would show next to nothing. */
export function weekSnow(weekStart: string, today: string, tickets: DayTicket[]): WeekSnow | null {
  const to = addDays(weekStart, -1);
  if (to > addDays(today, SNOW_RULES.maxLeadDays)) return null;
  const byDate = new Map(tickets.map((t) => [t.date, t]));
  const weekFrom = addDays(weekStart, -7);
  // Once that week is under way, count from today; or from tomorrow, when today's ski day is over and the forecast
  // has dropped it.
  const from = weekFrom > today ? weekFrom : byDate.has(today) ? today : addDays(today, 1);
  if (from > to) return null;
  const days: DayTicket[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const t = byDate.get(d);
    if (!t) return null; // a gap in the forecast: say nothing rather than undercount
    days.push(t);
  }
  const raw = days.reduce((sum, t) => sum + t.total, 0);
  if (raw < SNOW_RULES.minInches) return null;
  const estimate = days.some((t) => t.est);
  const nws = days.filter((t) => !t.est).map((t) => t.date);
  return {
    from, to,
    inches: estimate && raw >= 10 ? Math.round(raw / 5) * 5 : Math.round(raw),
    estimate,
    pow: raw >= SNOW_RULES.powInches,
    nwsThrough: nws.length ? nws[nws.length - 1] : null,
  };
}
