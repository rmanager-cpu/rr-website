import 'server-only';
import { unstable_cache } from 'next/cache';
import { addDays } from '@/lib/bookingcenter';
import { todayInTahoe } from '@/lib/events/recurrence';
import { liveAvailability, type LiveAvailability } from './api';

// Short stays (set up in MyPMS, Dec 17, 2026): every room type has a second rate plan, BookingCenter's "Short stay
// (1-2 nights)". It is Closed on most nights and opens on the nights the regular minimum (two nights, three over
// holidays and some weekends) would leave empty, for one night or two.
//
// So for each of the next few weeks' arrival dates the scan runs a one-night and a two-night search and keeps
// each room's own short-stay plan. A two-night stay only counts when the room's regular rate is closed for those
// two nights: if it's open, that's an ordinary booking, not a gap. The scan is cached for half an hour, so the
// page's five-minute rebuilds don't each go back to BookingCenter sixty times.
//
// Each room only on ITS OWN plan: BookingCenter also offers some short-stay plans on other room types (on Dec 19
// the tiny room's GAPTINY priced river rooms and a King View at the tiny room's rate). The response doesn't say
// which room a plan belongs to, so the pairs below come from the MyPMS setup. A room type added later needs a
// line here before its short stays show.

const OWN_PLAN: Record<string, string> = {
  K: 'K-GAPKP',
  KVIEW: 'KVIEW-GAPK',
  KDVIEW: 'KDVIEW-GAPKD',
  GFK: 'GFK-GAPGFK',
  BVIEW: 'BVIEW-GAPBV6',
  BTINY: 'BTINY-GAPTINY',
  '2Q': '2Q-GAP2QP',
  RIVDD: 'RIVDD-GAP2Q',
  RIVQ: 'RIVQ-GAPRVQ',
  ADA: 'ADA-GAPADA',
};

const DAYS_AHEAD = 30;
const AT_ONCE = 6;
const GUESTS = 2;
const CACHE_SECONDS = 30 * 60;

export type ShortStayOption = {
  nights: 1 | 2;
  checkOut: string;
  /** the whole stay, with tax */
  afterTax: number;
  /** what BookingCenter takes at booking, before tax; null when it doesn't say */
  deposit: number | null;
  left: number;
};
export type ShortStayRoom = {
  roomType: string;
  roomName: string;
  /** the room's short-stay rate plan, e.g. K-GAPKP */
  plan: string;
  sleeps: number;
  /** one night, two nights, or both, shortest first */
  options: ShortStayOption[];
};
export type ShortStayArrival = { arrival: string; rooms: ShortStayRoom[] };

export const isShortStayPlan = (plan: string) => /-GAP/i.test(plan);

type Found = { arrival: string; nights: 1 | 2; live: LiveAvailability };

async function search(arrival: string, nights: 1 | 2): Promise<Found | null> {
  try {
    const live = await liveAvailability({ checkIn: arrival, checkOut: addDays(arrival, nights), guests: GUESTS });
    if (!live || live.test) return null; // the test system's rooms aren't ours to advertise
    return { arrival, nights, live };
  } catch {
    return null; // one search that doesn't answer never hides the others
  }
}

/** The room's own short-stay plan in this search, when it's open and the room's regular rate isn't. */
function shortStays({ arrival, nights, live }: Found) {
  const regularOpen = new Set(live.rooms.filter((r) => !isShortStayPlan(r.plan) && r.unitsLeft > 0).map((r) => r.code));
  return live.rooms
    .filter((r) => OWN_PLAN[r.code] === r.plan && r.unitsLeft > 0 && !regularOpen.has(r.code))
    .map((r) => ({
      room: { roomType: r.code, roomName: r.name, plan: r.plan, sleeps: r.sleeps },
      option: { nights, checkOut: addDays(arrival, nights), afterTax: r.afterTax, deposit: r.deposit, left: r.unitsLeft } as ShortStayOption,
    }));
}

async function scan(today: string): Promise<ShortStayArrival[]> {
  const jobs = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).flatMap((d) => [[d, 1], [d, 2]] as const);
  const found: (Found | null)[] = [];
  for (let i = 0; i < jobs.length; i += AT_ONCE) {
    found.push(...(await Promise.all(jobs.slice(i, i + AT_ONCE).map(([d, n]) => search(d, n)))));
  }

  const byArrival = new Map<string, Map<string, ShortStayRoom>>();
  for (const f of found) {
    if (!f) continue;
    for (const { room, option } of shortStays(f)) {
      const rooms = byArrival.get(f.arrival) ?? new Map<string, ShortStayRoom>();
      byArrival.set(f.arrival, rooms);
      const entry = rooms.get(room.roomType) ?? { ...room, options: [] };
      rooms.set(room.roomType, entry);
      entry.options.push(option);
    }
  }

  const cheapest = (r: ShortStayRoom) => Math.min(...r.options.map((o) => o.afterTax / o.nights));
  return [...byArrival.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([arrival, rooms]) => ({
      arrival,
      rooms: [...rooms.values()]
        .map((r) => ({ ...r, options: r.options.sort((a, b) => a.nights - b.nights) }))
        .sort((a, b) => cheapest(a) - cheapest(b)),
    }));
}

const cachedScan = unstable_cache(scan, ['short-stays-v2'], { revalidate: CACHE_SECONDS, tags: ['short-stays'] });

/** Short stays (one or two nights) arriving over the next thirty days, soonest first. Empty when there are none,
 *  when live rates are off, or when BookingCenter doesn't answer. */
export async function shortStayArrivals(): Promise<ShortStayArrival[]> {
  try {
    return await cachedScan(todayInTahoe());
  } catch (e) {
    console.error('short stays:', e instanceof Error ? e.message : e);
    return [];
  }
}
