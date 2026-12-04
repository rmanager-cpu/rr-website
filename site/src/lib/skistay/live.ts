import 'server-only';
import { bookingCenterUrl } from '@/lib/bookingcenter';
import { liveAvailability } from '@/lib/bookingcenter/api';
import { dbReady } from '@/lib/db/pool';
import { todayInTahoe } from '@/lib/events/recurrence';
import { skiForecast } from './forecast';
import { addDays } from './policy';
import { snowOnGround } from './snotel';
import { bookableNow, getState, listOffers, skiTablesReady } from './store';
import { wxView, type WxView } from './widget';

// Everything the public Ski & Stay widgets show, gathered once per render: the live offers with an all-in
// price per arrival date (BookingCenter's live room total with tax, plus the lift tickets), 15 days of weather
// for the upper mountain and the lodge, and the snow on the ground. Null when there's no live offer.

export type Quote = {
  roomCode: string;
  roomName: string;
  roomCents: number;
  ticketsCents: number;
  allInCents: number;
  depositCents: number | null;
};
export type LiveDate = { arrival: string; checkOut: string; href: string; quote: Quote | null };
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
  dates: LiveDate[];
};
export type Display = { banner: 'top' | 'bottom' | 'off'; home: boolean };
export type SkiLive = {
  offers: LiveOffer[];
  wx: { ward: WxView; lodge: WxView; elevations: { ward: number | null; lodge: number | null } } | null;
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

export async function skiLive(opts: { weather?: boolean } = {}): Promise<SkiLive | null> {
  if (!(await dbReady()) || !(await skiTablesReady())) return null;
  const today = todayInTahoe();
  const [state, all] = await Promise.all([getState(), listOffers(['live'])]);
  const live = all.map((o) => ({ o, ...bookableNow(o, today) })).filter((x) => x.ok);
  if (!live.length) return null;
  const display = { ...DEFAULT_DISPLAY, ...((state.settings as { display?: Partial<Display> }).display ?? {}) };

  const offers: LiveOffer[] = await Promise.all(live.map(async ({ o, arrivals, left }) => {
    const ticketsCents = o.ticketsPerUnit * o.ticketPriceCents;
    const dates = await Promise.all(arrivals.map(async (arrival) => {
      const checkOut = addDays(arrival, o.nights);
      const q = await quote(o.roomTypes, o.guestsPerRoom, arrival, checkOut, ticketsCents);
      const href = bookingCenterUrl({ checkIn: arrival, checkOut, roomType: q?.roomCode ?? o.roomTypes[0], promo: o.promo.toLowerCase() });
      return { arrival, checkOut, href, quote: q };
    }));
    return {
      id: o.id, title: o.title, blurb: o.blurb, roomLabel: o.roomLabel, guestsPerRoom: o.guestsPerRoom, nights: o.nights,
      ticketsPerUnit: o.ticketsPerUnit, ticketPriceCents: o.ticketPriceCents, left, dates,
    };
  }));

  const [forecast, snow] = await Promise.all([
    opts.weather === false ? null : skiForecast(addDays(today, 1)).catch(() => null),
    snowOnGround().catch(() => null),
  ]);
  const wx = forecast
    ? { ward: wxView(forecast.days, 'ward'), lodge: wxView(forecast.days, 'lodge'), elevations: forecast.elevations }
    : null;
  return { offers, wx, snow, display };
}
