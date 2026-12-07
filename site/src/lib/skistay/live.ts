import 'server-only';
import { bookingCenterUrl } from '@/lib/bookingcenter';
import { liveAvailability } from '@/lib/bookingcenter/api';
import { dbReady } from '@/lib/db/pool';
import { todayInTahoe } from '@/lib/events/recurrence';
import { skiForecast } from './forecast';
import { addDays } from './policy';
import { snowReport } from './snotel';
import { bookableNow, getState, listOffers, skiTablesReady, type WeeklyRelease } from './store';
import { dayTickets, skiDayLook, todayView, type DayLook, type DayTicket, type TodayView } from './widget';

// Everything the public Ski & Stay widgets show, gathered once per render: the live offers with an all-in
// price per arrival date (BookingCenter's live room total with tax, plus the lift tickets), today's snow and
// weather (last night's snow and the snowpack measured at the SNOTEL station; sky, snowfall and wind from the
// NWS forecast for the upper mountain), a lift ticket for each of the next eight days (the NWS forecast; a day
// it doesn't reach yet falls back to our estimate from NOAA's GFS model, marked as one), and a look at each
// stay's first ski day. skiLive() is null when there's no live offer; skiWeatherOnly() then gives the same
// rack with no package on it, so every ticket carries the promo code.

export type Quote = {
  roomCode: string;
  roomName: string;
  roomCents: number;
  ticketsCents: number;
  allInCents: number;
  depositCents: number | null;
};
/** What the Book button puts in BookingCenter's cart: the package plan for the cheapest open room type
 *  (`<room>-<package>`, e.g. K-SKIK2), opened with the offer's promo code. Null when there's no live quote or the
 *  offer has no MyPMS package; the button then falls back to the plain link. */
export type LiveCart = { roomType: string; promo: string; plan: string };
export type LiveDate = { arrival: string; checkOut: string; href: string; cart: LiveCart | null; quote: Quote | null; /** the first ski day, when the forecast reaches it */ look: DayLook | null };
export type LiveOffer = {
  id: string;
  title: string;
  blurb: string | null;
  roomLabel: string;
  guestsPerRoom: number;
  nights: number;
  ticketsPerUnit: number;
  ticketPriceCents: number;
  left: number;
  release: WeeklyRelease | null;
  dates: LiveDate[];
};
export type ReleaseSummary = Pick<LiveOffer, 'id' | 'title' | 'ticketPriceCents'> & {
  release: WeeklyRelease;
  dates: { arrival: string }[];
};
export type Display = { banner: 'top' | 'bottom' | 'off'; home: boolean };
export type SkiLive = {
  offers: LiveOffer[];
  today: TodayView | null;
  /** the next fourteen days as lift tickets, today first; empty when the forecast doesn't answer */
  days: DayTicket[];
  snow: { inches: number; at: string } | null;
  display: Display;
};

export const DEFAULT_DISPLAY: Display = { banner: 'off', home: false };

const cents = (dollars: number) => Math.round(dollars * 100);

async function quote(roomTypes: string[], guests: number, arrival: string, checkOut: string, ticketsCents: number): Promise<Quote | null> {
  try {
    const live = await liveAvailability({ checkIn: arrival, checkOut, guests });
    if (!live) return null;
    const room = live.rooms
      .filter((r) => roomTypes.includes(r.code) && r.unitsLeft > 0)
      .sort((a, b) => a.afterTax - b.afterTax)[0];
    if (!room) return null;
    const roomCents = cents(room.afterTax);
    return { roomCode: room.code, roomName: room.name, roomCents, ticketsCents, allInCents: roomCents + ticketsCents, depositCents: room.deposit === null ? null : cents(room.deposit) };
  } catch {
    return null;
  }
}

async function currentOffers(today: string, snapshot = false) {
  if (!snapshot && (!(await dbReady()) || !(await skiTablesReady()))) return [];
  const offers = await listOffers(['live']).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === '42P01') return [];
    throw error;
  });
  return offers.flatMap((o) => {
    const availability = bookableNow(o, today);
    if (!availability.ok) return [];
    const release = o.release;
    if (!release) return [{ o, ...availability }];
    const first = availability.arrivals[0];
    const tiers = Object.fromEntries(Object.entries(release.tiers).filter(([n]) => addDays(first, Number(n)) <= release.lastCheckout));
    return [{ o: { ...o, release: { ...release, tiers } }, ...availability }];
  });
}

export async function skiReleases(): Promise<ReleaseSummary[]> {
  const offers = await currentOffers(todayInTahoe(), true);
  return offers.flatMap(({ o, arrivals }) => o.release ? [{
    id: o.id, title: o.title, release: o.release, dates: arrivals.map((arrival) => ({ arrival })),
    ticketPriceCents: o.release.tiers[Math.min(...Object.keys(o.release.tiers).map(Number))].ticketPriceCents,
  }] : []);
}

export async function skiLive(opts: { weather?: boolean } = {}): Promise<SkiLive | null> {
  const today = todayInTahoe();
  const live = await currentOffers(today);
  if (!live.length) return null;
  const state = await getState();
  const display = { ...DEFAULT_DISPLAY, ...((state.settings as { display?: Partial<Display> }).display ?? {}) };

  const offers: LiveOffer[] = await Promise.all(live.map(async ({ o, arrivals, left }) => {
    // A weekly card quotes the smallest bookable stay with one guest and one ticket.
    const nights = o.release ? Math.min(...Object.keys(o.release.tiers).map(Number)) : o.nights;
    const tier = o.release?.tiers[nights];
    const ticketsPerUnit = tier ? 1 : o.ticketsPerUnit;
    const guests = o.release ? 1 : o.guestsPerRoom;
    const codes = tier ? Object.keys(tier.packageMap) : o.roomTypes;
    const ticketPriceCents = tier?.ticketPriceCents ?? o.ticketPriceCents;
    const ticketsCents = ticketsPerUnit * ticketPriceCents;
    const dates = await Promise.all(arrivals.map(async (arrival) => {
      const checkOut = addDays(arrival, nights);
      const q = await quote(codes, guests, arrival, checkOut, ticketsCents);
      const promo = o.promo.toLowerCase();
      const href = bookingCenterUrl({ checkIn: arrival, checkOut, roomType: q?.roomCode ?? codes[0], promo });
      const cart: LiveCart | null = q && o.packageId ? { roomType: q.roomCode, promo, plan: `${q.roomCode}-${o.packageId}` } : null;
      return { arrival, checkOut, href, cart, quote: q, look: null as DayLook | null };
    }));
    return {
      id: o.id, title: o.title, blurb: o.blurb, roomLabel: o.roomLabel, guestsPerRoom: guests, nights,
      ticketsPerUnit, ticketPriceCents, release: o.release, left, dates,
    };
  }));

  const w = await weatherNow(today, opts.weather !== false);
  if (w.forecast) {
    const byDate = new Map(w.forecast.days.map((d) => [d.date, d]));
    for (const o of offers) for (const d of o.dates) d.look = skiDayLook(byDate.get(addDays(d.arrival, 1)));
  }
  return { offers, today: w.view, days: w.days, snow: w.snow, display };
}

/** Today's headline, the two weeks of tickets and the measured snow. Never throws: what doesn't answer comes back empty. */
async function weatherNow(today: string, withForecast: boolean) {
  const now = new Date();
  const [forecast, snow] = await Promise.all([
    withForecast ? skiForecast(today, 15, { nowMs: now.getTime() }).catch(() => null) : null,
    snowReport(now.getTime()).catch(() => ({ depth: null, lastNight: null })),
  ]);
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit' }).format(now));
  const view = forecast ? todayView(forecast.days, { depth: snow.depth?.inches ?? null, lastNight: snow.lastNight }, hour) : null;
  // Two weeks of tickets (management, Dec 5), starting with the day the headline is about (tomorrow, once the
  // lifts have closed): NWS for about the first week, NOAA GFS estimates after.
  const first = view?.when === 'tomorrow' ? 1 : 0;
  const days: DayTicket[] = forecast ? dayTickets(forecast.days.slice(first, first + 14), snow.lastNight, today) : [];
  return { forecast, view, days, snow: snow.depth };
}

/** The rack with no package on it (no live offer, or the ski tables aren't set up): the weather, and the promo
 *  code on every ticket. Null when the forecast doesn't answer, so the page shows nothing rather than half a rack. */
export async function skiWeatherOnly(): Promise<SkiLive | null> {
  const w = await weatherNow(todayInTahoe(), true);
  if (!w.days.length) return null;
  return { offers: [], today: w.view, days: w.days, snow: w.snow, display: DEFAULT_DISPLAY };
}
