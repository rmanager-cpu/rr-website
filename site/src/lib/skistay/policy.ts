// Ski & Stay rules. Pure: no imports, no network, no settings, so the tests run them directly
// (tests/skistay-policy.test.mjs, `node --test`). Every date here is a Tahoe calendar date, YYYY-MM-DD.
// Money is whole cents.
//
// The owner's rules (Dec 2026):
// - Check-in is 3 PM. The ski days are the dates strictly between arrival and departure: Monday in,
//   Wednesday out skis Tuesday. One ticket is one person skiing one day.
// - One or two overnight guests per package room, never more. Parties of three or more take more rooms.
// - Rooms sell at BookingCenter's full rate. Any saving goes on the lodge's lift tickets, and every
//   included ticket carries a positive price.
// - 65 tickets for the 2026-27 season, split into period budgets by ski date (proposed: 25 through
//   February, 20 March, 20 April). A package spends from the period of each ski date it covers.

const DAY = 86_400_000;

function dayNumber(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Not a calendar date: ${date}`);
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw new Error(`Not a calendar date: ${date}`);
  return ms / DAY;
}
const isoDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** Adds days to a calendar date. */
export const addDays = (date: string, days: number) => isoDay(dayNumber(date) + days);

/** Nights between two calendar dates. */
export const nightsBetween = (checkIn: string, checkOut: string) => dayNumber(checkOut) - dayNumber(checkIn);

/** 0 = Sunday … 6 = Saturday. */
export const weekday = (date: string) => new Date(dayNumber(date) * DAY).getUTCDay();

export const MAX_GUESTS_PER_ROOM = 2;
export const GUEST_CAP_NOTE = 'Maximum two overnight guests per room. Parties of three or more need additional rooms.';

export type PackagePlan = {
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  /** overnight guests in each room, 1 or 2 */
  roomGuests: number[];
  skiDates: string[];
  ticketsByDate: Record<string, number>;
  tickets: number;
};

/** A stay with everyone skiing every ski day. Throws when the stay or the rooming breaks a rule. */
export function packagePlan({ checkIn, checkOut, roomGuests }: { checkIn: string; checkOut: string; roomGuests: number[] }): PackagePlan {
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 2) throw new Error('A ski package is at least two nights.');
  if (!Array.isArray(roomGuests) || roomGuests.length === 0 || !roomGuests.every((n) => n === 1 || n === 2)) {
    throw new Error(GUEST_CAP_NOTE);
  }
  const guests = roomGuests.reduce((a, b) => a + b, 0);
  const skiDates = Array.from({ length: nights - 1 }, (_, i) => addDays(checkIn, i + 1));
  return {
    checkIn,
    checkOut,
    nights,
    rooms: roomGuests.length,
    guests,
    roomGuests: [...roomGuests],
    skiDates,
    ticketsByDate: Object.fromEntries(skiDates.map((d) => [d, guests])),
    tickets: skiDates.length * guests,
  };
}

/** The fewest rooms a party can take. A lower bound: each room still has to be open and priced. */
export function minimumRooms(partySize: number): number {
  if (!Number.isSafeInteger(partySize) || partySize < 1) throw new Error('Invalid party size');
  return Math.ceil(partySize / MAX_GUESTS_PER_ROOM);
}

/** Rooms that make the target share, rounded up: 19 sellable rooms at 60% is 12. */
export function occupancyTarget(sellableRooms: number, share = 0.6): number {
  if (!Number.isInteger(sellableRooms) || sellableRooms < 0 || !(share > 0 && share <= 1)) throw new Error('Invalid occupancy input');
  return Math.max(0, Math.ceil(sellableRooms * share - 1e-9));
}

// ---- Ticket budgets ---------------------------------------------------------------------------

export type Period = { id: string; label: string; from: string | null; through: string; tickets: number };

/** The period a ski date spends from, or null when it falls outside every period. */
export function periodFor(date: string, periods: Period[]): Period | null {
  const d = dayNumber(date);
  for (const p of periods) {
    if ((p.from === null || dayNumber(p.from) <= d) && d <= dayNumber(p.through)) return p;
  }
  return null;
}

/** How many tickets a stay takes from each period. Throws when a ski date has no period. */
export function ticketsByPeriod(plan: Pick<PackagePlan, 'ticketsByDate'>, periods: Period[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [date, n] of Object.entries(plan.ticketsByDate)) {
    const p = periodFor(date, periods);
    if (!p) throw new Error(`No ticket period covers ${date}`);
    out[p.id] = (out[p.id] ?? 0) + n;
  }
  return out;
}

/**
 * Ledger entries. One journal: every movement of a ticket is a row, so the balance is always the sum.
 * - opening: the season's starting stock (once)
 * - adjust: management adds or removes physical stock (walk-in sale, count fix), with a note
 * - move: shifts budget between periods (qty out of one period, into another; total unchanged)
 * - pledge / unpledge: an offer on the site holds tickets while it's live, and gives back what didn't sell
 * - book / unbook: a guest booked the package (moves tickets from pledged to booked), or cancelled before
 *   the tickets were printed
 * - issue: the desk handed the printed tickets over. Issued tickets never come back.
 */
export type LedgerKind = 'opening' | 'adjust' | 'move' | 'pledge' | 'unpledge' | 'book' | 'unbook' | 'issue';
export type LedgerEntry = { kind: LedgerKind; period: string; qty: number };

export type PeriodBalance = {
  /** budget for the period: its share of the opening, plus adjustments and moves */
  budget: number;
  /** held by live offers on the site */
  pledged: number;
  /** booked by guests, not yet handed over */
  booked: number;
  /** handed over at the desk */
  issued: number;
  /** free to pledge */
  free: number;
};

/** Balances per period from the journal. `free` can't be spent below zero (pledge checks it). */
export function balances(entries: LedgerEntry[], periods: Period[]): Record<string, PeriodBalance> {
  const out: Record<string, PeriodBalance> = {};
  for (const p of periods) out[p.id] = { budget: 0, pledged: 0, booked: 0, issued: 0, free: 0 };
  for (const e of entries) {
    const b = out[e.period];
    if (!b) continue;
    switch (e.kind) {
      case 'opening':
      case 'adjust':
      case 'move':
        b.budget += e.qty;
        break;
      case 'pledge':
        b.pledged += e.qty;
        break;
      case 'unpledge':
        b.pledged -= e.qty;
        break;
      case 'book':
        b.pledged -= e.qty;
        b.booked += e.qty;
        break;
      case 'unbook':
        b.booked -= e.qty;
        break;
      case 'issue':
        b.booked -= e.qty;
        b.issued += e.qty;
        break;
    }
  }
  for (const b of Object.values(out)) b.free = b.budget - b.pledged - b.booked - b.issued;
  return out;
}

/** Can these tickets be pledged? Every period has to cover its share on its own: April never lends to March. */
export function canPledge(need: Record<string, number>, bal: Record<string, PeriodBalance>): { ok: true } | { ok: false; short: string[] } {
  const short = Object.entries(need)
    .filter(([id, n]) => n > 0 && (bal[id]?.free ?? 0) < n)
    .map(([id]) => id);
  return short.length ? { ok: false, short } : { ok: true };
}

// ---- Which ticket offer -----------------------------------------------------------------------

export type TicketSource = 'includedLodgeTickets' | 'palisadesPartnerPromo' | 'roomOnly' | 'noOffer';

/** The lodge's own tickets first; the Palisades partner offer when ours can't cover the stay; else the room alone. */
export function selectTicketOffer(o: {
  roomEligible: boolean;
  includedOfferEligible: boolean;
  partnerOfferEligible?: boolean;
  ticketsRequired: number;
}): { source: TicketSource; lodgeTickets: number } {
  if (!Number.isSafeInteger(o.ticketsRequired) || o.ticketsRequired < 1) throw new Error('Expected a positive skier-day count');
  if (o.roomEligible !== true) return { source: 'noOffer', lodgeTickets: 0 };
  if (o.includedOfferEligible === true) return { source: 'includedLodgeTickets', lodgeTickets: o.ticketsRequired };
  if (o.partnerOfferEligible === true) return { source: 'palisadesPartnerPromo', lodgeTickets: 0 };
  return { source: 'roomOnly', lodgeTickets: 0 };
}

/**
 * Palisades sells partner tickets online until 11:59 PM the night before the ski day (Tahoe time).
 * `nowTahoe` is the current Tahoe date and time as YYYY-MM-DDTHH:MM.
 */
export function partnerDeadlinePassed(skiDate: string, nowTahoe: string): boolean {
  const today = nowTahoe.slice(0, 10);
  return dayNumber(today) >= dayNumber(skiDate);
}

// ---- Price ------------------------------------------------------------------------------------

export type Quote = { rooms: number; tickets: number; charges: number; total: number };

/**
 * A package total in cents. Rooms are BookingCenter's full rate for each room (whole-stay totals, as
 * BookingCenter quotes them); every ticket is its own positive line at or above the floor; charges are
 * the taxes and fees, counted once.
 */
export function quoteStay(o: { plan: PackagePlan; roomTotals: number[]; ticketPrices: number[]; charges: number; minimumTicketPrice?: number }): Quote {
  const floor = o.minimumTicketPrice ?? 1;
  const cents = (n: unknown, min: number) => {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min) throw new Error('Invalid amount in cents');
    return n;
  };
  cents(floor, 1);
  if (!Array.isArray(o.roomTotals) || o.roomTotals.length !== o.plan.rooms) throw new Error('Need a full-rate total for every room');
  if (!Array.isArray(o.ticketPrices) || o.ticketPrices.length !== o.plan.tickets) throw new Error('Need a price for every skier-day');
  const rooms = o.roomTotals.reduce((a, r) => a + cents(r, 1), 0);
  const tickets = o.ticketPrices.reduce((a, t) => a + cents(t, floor), 0);
  const charges = cents(o.charges, 0);
  return { rooms, tickets, charges, total: rooms + tickets + charges };
}

/** "$1,234" or "$1,234.50" from cents. */
export function dollars(cents: number): string {
  const whole = cents % 100 === 0;
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}
