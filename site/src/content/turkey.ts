// Leftover Thanksgiving turkey plates (management, Nov 2026): one day, from noon until the plates run out.
// The bar along the bottom of every public page (components/TurkeyBar.tsx), the band under the home page
// hero (components/home/TurkeyBand.tsx), and the /turkey and /dine/menus/order pages (both
// components/TurkeyPlate.tsx) all read this file, so the day, the price and the wording live only here.
//
// Before launch, only management's answers go in here: the count (`plates`), what's on the plate
// (`plate`), and when the dining room serves it (`dineInFrom`). Until someone has opened `orderUrl` in a
// real browser and seen ONLY the turkey plate there (bar and merchandise menus hidden, pickup only, the
// sale hours, a stock count set), `onlineOrdering` stays false and every button says Details or the phone
// number instead of Order online.
//
// On the day, two switches can flip WITHOUT a deploy when the Vercel project has an Edge Config connected
// (lib/turkey-live.ts): `turkeyOnline` (true once Toast is checked) and `turkeySoldOut` (true when the last
// plate is gone). Without Edge Config, set `onlineOrdering` / `soldOut` here and ship. After `closesAt` on
// `date` everything comes down by itself (/turkey then sends visitors to the menus), so a forgotten revert
// does no harm.

type TurkeySale = {
  /** The sale day in Tahoe time, YYYY-MM-DD. */
  date: string;
  /** When the sale starts (carryout, and online orders once they're on), 24-hour Tahoe time. */
  opensAt: string;
  /** When the dining room serves it, 24-hour Tahoe time. Sunday's published hours (content/site.ts) are
   *  breakfast until 11:30 and dinner from 5, so this says dinner until management confirms the dining
   *  room is open from `opensAt`; then set it to the same time and the wording merges. */
  dineInFrom: string;
  /** When everything comes down even if plates are left, 24-hour Tahoe time. */
  closesAt: string;
  /** Roughly how many plates there are, or null to leave the count off. Management's number only
   *  (Toast's stock count does the real counting). */
  plates: number | null;
  /** Dollars per plate, or null to leave the price off. */
  price: number | null;
  /** True when Toast delivery (Uber Direct) is switched on for the day. */
  delivery: boolean;
  /** True only once Toast Online Ordering has been checked in a real browser (see above). Edge Config's
   *  `turkeyOnline` overrides it on the day. */
  onlineOrdering: boolean;
  /** Set to true and ship once the last plate is gone (or set Edge Config's `turkeySoldOut`). */
  soldOut: boolean;
  /** Toast Online Ordering, set up for the day to show the turkey plate and nothing else. */
  orderUrl: string;
  /** What's on the plate. Generic until management confirms the sides; then, for example, "roast turkey,
   *  stuffing, mashed potatoes and gravy, green bean casserole and cranberry sauce". */
  plate: string;
};

export const turkeySale: TurkeySale = {
  date: '2026-11-29',
  opensAt: '12:00',
  // Management, 2026-11-29: dine in, carryout and online ordering all from noon; roughly 50 plates.
  dineInFrom: '12:00',
  closesAt: '21:00',
  plates: 50,
  price: 18,
  delivery: false,
  // Checked 2026-11-29 ~5:30 AM in a real browser: the Toast page lists only the $18 Leftover Thanksgiving
  // Plate (bar and merchandise menus hidden online), stock count 50, online hours 12:00-21:00 today.
  // Toast ordering itself is switched on at noon; the buttons only say Order online from `opensAt`.
  onlineOrdering: true,
  soldOut: false,
  orderUrl: 'https://order.toasttab.com/online/river-ranch-lodge-restaurant-2285-river-rd',
  plate: 'roast turkey, stuffing, mashed potatoes and gravy, green bean casserole and cranberry sauce',
};

/** off: nothing shows. soon: the day or two before. today: the day itself, before opening. open: the sale is on. */
export type TurkeyPhase = 'off' | 'soon' | 'today' | 'open';

/** The switches that may flip on the day (lib/turkey-live.ts reads them from Edge Config when it's set up). */
export type TurkeySwitches = { soldOut: boolean; online: boolean };

/** The switches as this file sets them. */
export const fileSwitches = (): TurkeySwitches => ({ soldOut: turkeySale.soldOut, online: turkeySale.onlineOrdering });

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
export function turkeyPhase(now: Date = new Date(), soldOut: boolean = turkeySale.soldOut): TurkeyPhase {
  if (soldOut) return 'off';
  const { date, time } = tahoeNow(now);
  const daysAhead = dayNumber(turkeySale.date) - dayNumber(date);
  if (daysAhead === 0) {
    if (time < turkeySale.opensAt) return 'today';
    return time < turkeySale.closesAt ? 'open' : 'off';
  }
  return daysAhead > 0 && daysAhead <= 2 ? 'soon' : 'off';
}

/** Local and preview copies only: the live site ignores every ?turkey… preview parameter. */
const previewAllowed = () => !(process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview');

/** Lets a reviewer see each phase on a local or preview copy (?turkeyPreview=soon|today|open|off). */
export function previewPhase(value: string | null | undefined): TurkeyPhase | null {
  if (!previewAllowed() || !value) return null;
  return value === 'soon' || value === 'today' || value === 'open' || value === 'off' ? value : null;
}

/** Lets a reviewer see the page with online ordering on or off (?turkeyOnline=1|0), local and preview only. */
export function previewOnline(value: string | null | undefined): boolean | null {
  if (!previewAllowed() || !value) return null;
  return value === '1' ? true : value === '0' ? false : null;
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

/** How guests can get a plate, as one sentence. Online ordering (and delivery) only when it's on, and dine
 *  in at its own time when the dining room starts serving it later than the sale opens. */
export function turkeyWays(online: boolean) {
  const opens = clockLabel(turkeySale.opensAt);
  const onlineWay = `order online for pickup${turkeySale.delivery ? ' or delivery' : ''}`;
  if (turkeySale.dineInFrom <= turkeySale.opensAt) {
    return online ? `Dine in, carryout or ${onlineWay}.` : 'Dine in or carryout: call ahead and we’ll have yours ready.';
  }
  const dineIn = `dine in from ${clockLabel(turkeySale.dineInFrom)}`;
  return online
    ? `Carryout or ${onlineWay} from ${opens}, ${dineIn}.`
    : `Carryout from ${opens} (call ahead and we’ll have yours ready), ${dineIn}.`;
}

/** The sale day as the home page's date tab reads it: { num: '29', month: 'Nov' }. */
export function saleDayTab() {
  const d = new Date(`${turkeySale.date}T12:00:00Z`);
  return { num: String(d.getUTCDate()), month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(d) };
}
