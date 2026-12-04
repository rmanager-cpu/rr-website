// Weak midweeks from BookingCenter, and the packages that could fill them. Pure: no imports, so
// tests/skistay-windows.test.mjs runs it directly.
//
// BookingCenter never answers a one-night search (minimum stays close every room), so the evaluator asks
// about rolling two-night windows: "rooms open for BOTH nights" of [d, d+2). A night is open at least as
// much as either window that covers it, which gives a safe floor on open rooms per night, and so a safe
// ceiling on occupancy. When even the ceiling is under the target, the night is surely weak.

export type WindowRoom = { code: string; open: number; total: number | null };
/** One two-night window: rooms open for both nights, per type, with BookingCenter's full-rate total. */
export type StayWindow = { checkIn: string; checkOut: string; rooms: WindowRoom[]; minNights: number | null };

const DAY = 86_400_000;
const num = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const plusDays = (d: string, n: number) => iso(num(d) + n);
const weekdayOf = (d: string) => new Date(num(d) * DAY).getUTCDay();

export const openIn = (w: StayWindow) => w.rooms.reduce((a, r) => a + r.open, 0);

export type NightView = {
  date: string;
  /** rooms surely open that night (the larger of the two windows covering it) */
  openAtLeast: number;
  /** rooms that could be occupied at most */
  occupiedAtMost: number;
  target: number;
  weak: boolean;
};

/** Per-night floor on open rooms from windows keyed by check-in date. */
export function nights(windows: StayWindow[], sellableRooms: number, target: number): NightView[] {
  const byStart = new Map(windows.map((w) => [w.checkIn, w]));
  const dates = new Set<string>();
  for (const w of windows) {
    dates.add(w.checkIn);
    dates.add(plusDays(w.checkIn, 1));
  }
  return [...dates].sort().map((date) => {
    const covering = [byStart.get(date), byStart.get(plusDays(date, -1))].filter((w): w is StayWindow => Boolean(w));
    const openAtLeast = Math.max(0, ...covering.map(openIn));
    const occupiedAtMost = Math.max(0, sellableRooms - openAtLeast);
    return { date, openAtLeast, occupiedAtMost, target, weak: occupiedAtMost < target };
  });
}

export type RoomGroup = { id: string; label: string; types: string[] };

export type Candidate = {
  id: string;
  checkIn: string;
  checkOut: string;
  skiDate: string;
  group: string;
  roomLabel: string;
  roomTypes: string[];
  /** rooms of this group open for both nights */
  open: number;
  /** BookingCenter's full-rate total for the stay, cents (lowest in the group) */
  roomTotalCents: number;
  ticketPriceCents: number;
  tickets: number;
  units: number;
  /** both nights' occupancy ceiling */
  occupiedAtMost: [number, number];
  target: number;
};

export type CandidateRules = {
  sellableRooms: number;
  target: number;
  /** check-in weekdays allowed (0 = Sunday) */
  arrivalWeekdays: number[];
  ticketTiersCents: number[];
  minTicketCents: number;
  units: number;
  /** free tickets for a ski date (from its period), or null when no period covers it */
  freeTicketsOn: (skiDate: string) => number | null;
  /** arrival dates already on a live or waiting offer */
  taken: Set<string>;
  /** dates management holds back (holidays, events): no package arrives or skis on them */
  blocked: Set<string>;
};

/**
 * Two-night packages for two in one room, for every weak midweek window with tickets to spare.
 * One candidate per room group and ticket tier, so code decides what's allowed and the model only picks.
 */
export function candidates(windows: StayWindow[], groups: RoomGroup[], r: CandidateRules): Candidate[] {
  const view = new Map(nights(windows, r.sellableRooms, r.target).map((n) => [n.date, n]));
  const out: Candidate[] = [];
  for (const w of windows) {
    const second = plusDays(w.checkIn, 1);
    const a = view.get(w.checkIn);
    const b = view.get(second);
    if (!a || !b || !a.weak || !b.weak) continue;
    if (!r.arrivalWeekdays.includes(weekdayOf(w.checkIn))) continue;
    if (r.taken.has(w.checkIn) || r.blocked.has(w.checkIn) || r.blocked.has(second) || r.blocked.has(w.checkOut)) continue;
    const tickets = 2 * r.units;
    const free = r.freeTicketsOn(second);
    if (free === null || free < tickets) continue;
    for (const g of groups) {
      const rooms = w.rooms.filter((x) => g.types.includes(x.code) && x.open > 0 && x.total !== null && x.total > 0);
      const open = rooms.reduce((s, x) => s + x.open, 0);
      if (open < r.units) continue;
      const roomTotalCents = Math.min(...rooms.map((x) => Math.round((x.total as number) * 100)));
      for (const price of r.ticketTiersCents) {
        if (price < r.minTicketCents) continue;
        out.push({
          id: `${w.checkIn}-${g.id}-${price}`,
          checkIn: w.checkIn,
          checkOut: w.checkOut,
          skiDate: second,
          group: g.id,
          roomLabel: g.label,
          roomTypes: rooms.map((x) => x.code),
          open,
          roomTotalCents,
          ticketPriceCents: price,
          tickets,
          units: r.units,
          occupiedAtMost: [a.occupiedAtMost, b.occupiedAtMost],
          target: r.target,
        });
      }
    }
  }
  return out;
}

/**
 * One BookingCenter answer as a window. A room type can come back once per rate plan: its open count is the
 * same rooms each time, so take the largest, and the cheapest whole-stay total.
 */
export function toWindow(
  checkIn: string,
  checkOut: string,
  a: { rooms: { code: string; unitsLeft: number; beforeTax: number }[]; minNights: number | null },
): StayWindow {
  const by = new Map<string, WindowRoom>();
  for (const r of a.rooms) {
    const was = by.get(r.code);
    const total = r.beforeTax > 0 ? r.beforeTax : null;
    if (!was) by.set(r.code, { code: r.code, open: r.unitsLeft, total });
    else by.set(r.code, { code: r.code, open: Math.max(was.open, r.unitsLeft), total: was.total === null ? total : total === null ? was.total : Math.min(was.total, total) });
  }
  return { checkIn, checkOut, rooms: [...by.values()].sort((x, y) => x.code.localeCompare(y.code)), minNights: a.minNights };
}

/**
 * The pick when no model is set up (or it declines): the emptiest pair of nights, soonest first, at the
 * middle ticket tier. Null when there's nothing to pick.
 */
export function codePick(c: Candidate[]): Candidate | null {
  if (!c.length) return null;
  const tiers = [...new Set(c.map((x) => x.ticketPriceCents))].sort((a, b) => a - b);
  const mid = tiers[Math.floor((tiers.length - 1) / 2)];
  const worst = (x: Candidate) => Math.max(...x.occupiedAtMost);
  const pool = c.filter((x) => x.ticketPriceCents === mid);
  return [...pool].sort((a, b) => worst(a) - worst(b) || a.checkIn.localeCompare(b.checkIn) || a.roomTotalCents - b.roomTotalCents)[0] ?? null;
}
