// Leftover Thanksgiving turkey plates (management, Nov 2026): one day, online orders from noon until the
// plates run out. The bar along the bottom of every public page (components/TurkeyBar.tsx), the band under
// the home page hero (components/home/TurkeyBand.tsx), and the /turkey and /dine/menus/order pages (both
// components/TurkeyPlate.tsx) all read this file, so the day, the price and the wording live only here.
//
// Launch: set `date` (and `price`, `delivery`) and ship. Sold out: set `soldOut: true` and ship, or revert
// the commit. After `closesAt` on `date` they all come down by themselves (/turkey then sends visitors to
// the menus), so a forgotten revert does no harm.

type TurkeySale = {
  /** The sale day in Tahoe time, YYYY-MM-DD. */
  date: string;
  /** When online orders open, 24-hour Tahoe time. */
  opensAt: string;
  /** When everything comes down even if plates are left, 24-hour Tahoe time. */
  closesAt: string;
  /** Roughly how many plates there are, for the wording only (Toast's stock count does the real counting). */
  plates: number;
  /** Dollars per plate, or null to leave the price off. */
  price: number | null;
  /** True when Toast delivery (Uber Direct) is switched on for the day. */
  delivery: boolean;
  /** Set to true and ship once the last plate is gone. */
  soldOut: boolean;
  /** Toast Online Ordering, set up for the day to show the turkey plate and nothing else. */
  orderUrl: string;
  /** What's on the plate. */
  plate: string;
};

export const turkeySale: TurkeySale = {
  date: '2026-11-29',
  opensAt: '12:00',
  closesAt: '21:00',
  plates: 50,
  price: 18,
  delivery: false,
  soldOut: false,
  orderUrl: 'https://order.toasttab.com/online/river-ranch-lodge-restaurant-2285-river-rd',
  plate: 'roast turkey, stuffing, mashed potatoes and gravy, green bean casserole and cranberry sauce',
};

/** off: nothing shows. soon: the day or two before. today: the day itself, before opening. open: orders are on. */
export type TurkeyPhase = 'off' | 'soon' | 'today' | 'open';

const tahoeClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Tahoe's date (YYYY-MM-DD) and time (HH:MM) at a moment. */
function tahoeNow(now: Date) {
  const part = Object.fromEntries(tahoeClock.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

/** Whole days since 1970 for a YYYY-MM-DD date, so two dates can be subtracted. */
const dayNumber = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000;

/** Where the sale is at a moment, in Tahoe time. */
export function turkeyPhase(now: Date = new Date()): TurkeyPhase {
  if (turkeySale.soldOut) return 'off';
  const { date, time } = tahoeNow(now);
  const daysAhead = dayNumber(turkeySale.date) - dayNumber(date);
  if (daysAhead === 0) {
    if (time < turkeySale.opensAt) return 'today';
    return time < turkeySale.closesAt ? 'open' : 'off';
  }
  return daysAhead > 0 && daysAhead <= 2 ? 'soon' : 'off';
}

/** Lets a reviewer see each phase on a local or preview copy (?turkeyPreview=soon|today|open|off).
 *  Ignored on the live site. */
export function previewPhase(value: string | null | undefined): TurkeyPhase | null {
  const live = process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview';
  if (live || !value) return null;
  return value === 'soon' || value === 'today' || value === 'open' || value === 'off' ? value : null;
}

/** The sale day's name, like "Monday". */
export function saleWeekday() {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${turkeySale.date}T12:00:00Z`));
}

/** "12:00" reads "noon", "17:30" reads "5:30 PM". */
export function clockLabel(hhmm: string) {
  if (hhmm === '12:00') return 'noon';
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

/** How guests can get a plate: "Dine in, carryout or order online for pickup." (and delivery when it's on). */
export const turkeyWays = () =>
  turkeySale.delivery ? 'Dine in, carryout, or order online for pickup or delivery.' : 'Dine in, carryout or order online for pickup.';

/** The sale day as the home page's date tab reads it: { num: '29', month: 'Nov' }. */
export function saleDayTab() {
  const d = new Date(`${turkeySale.date}T12:00:00Z`);
  return { num: String(d.getUTCDate()), month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(d) };
}
