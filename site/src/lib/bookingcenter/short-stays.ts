import 'server-only';
import { unstable_cache } from 'next/cache';
import { addDays, bookingCenterUrl } from '@/lib/bookingcenter';
import { todayInTahoe } from '@/lib/events/recurrence';
import { liveAvailability } from './api';

// Short stays (set up in MyPMS, Dec 17, 2026): every room type has a second rate plan, coded <room>-GAP…, that
// BookingCenter describes as "Short stay (1-2 nights)". It is Closed on most nights and opens on the nights the
// regular minimum (two nights, three over the holidays) would leave empty. On those nights a one-night search
// finds the room on its GAP plan; the regular plan still answers "Minimum Stay is 2 Nights".
//
// So the list is a one-night search for each of the next few weeks, keeping the rooms whose open plan is a GAP
// plan. The scan is cached for half an hour, so the page's five-minute rebuilds don't each go back to
// BookingCenter thirty times.

const NIGHTS_AHEAD = 30;
const AT_ONCE = 5;
const GUESTS = 2;
const CACHE_SECONDS = 30 * 60;

export type ShortStayRoom = {
  roomType: string;
  roomName: string;
  /** the open rate plan, e.g. K-GAPKP */
  plan: string;
  /** one night, with tax */
  afterTax: number;
  /** what BookingCenter takes at booking, before tax; null when it doesn't say */
  deposit: number | null;
  left: number;
  sleeps: number;
};
export type ShortStayNight = { night: string; checkOut: string; href: string; rooms: ShortStayRoom[] };

export const isShortStayPlan = (plan: string) => /-GAP/i.test(plan);

async function oneNight(night: string): Promise<ShortStayNight | null> {
  const checkOut = addDays(night, 1);
  try {
    const live = await liveAvailability({ checkIn: night, checkOut, guests: GUESTS });
    if (!live || live.test) return null; // the test system's rooms aren't ours to advertise
    const rooms = live.rooms
      .filter((r) => isShortStayPlan(r.plan) && r.unitsLeft > 0)
      .map((r) => ({ roomType: r.code, roomName: r.name, plan: r.plan, afterTax: r.afterTax, deposit: r.deposit, left: r.unitsLeft, sleeps: r.sleeps }))
      .sort((a, b) => a.afterTax - b.afterTax);
    return rooms.length ? { night, checkOut, href: bookingCenterUrl({ checkIn: night, checkOut }), rooms } : null;
  } catch {
    return null; // one night that doesn't answer never hides the others
  }
}

async function scan(today: string): Promise<ShortStayNight[]> {
  const nights = Array.from({ length: NIGHTS_AHEAD }, (_, i) => addDays(today, i));
  const found: (ShortStayNight | null)[] = [];
  for (let i = 0; i < nights.length; i += AT_ONCE) {
    found.push(...(await Promise.all(nights.slice(i, i + AT_ONCE).map(oneNight))));
  }
  return found.filter((n): n is ShortStayNight => n !== null);
}

const cachedScan = unstable_cache(scan, ['short-stays-v1'], { revalidate: CACHE_SECONDS, tags: ['short-stays'] });

/** The short-stay nights open over the next thirty, soonest first. Empty when there are none, when live rates
 *  are off, or when BookingCenter doesn't answer. */
export async function shortStayNights(): Promise<ShortStayNight[]> {
  try {
    return await cachedScan(todayInTahoe());
  } catch (e) {
    console.error('short stays:', e instanceof Error ? e.message : e);
    return [];
  }
}
