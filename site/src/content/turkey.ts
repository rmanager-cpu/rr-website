// Leftover Thanksgiving turkey plates (management, Nov 2026): one day, from noon until the plates run out.
// The bar along the bottom of every public page (components/TurkeyBar.tsx), the band under the home page
// hero (components/home/TurkeyBand.tsx), and the /turkey and /dine/menus/order pages (both
// components/TurkeyPlate.tsx) all read this file and nothing else, so the day, the prices and the wording
// live only here. Changing anything on the day (sold out, online ordering off) means editing this file and
// shipping; there is no switch outside it. Pages go by the clock alone, so until `soldOut` ships every page
// keeps saying "Serving now" and sends guests to the order page: ship it the moment the last plate goes
// (the first website step of /turkey-done), not the next morning.
//
// Every place that shows a price shows it by category (dine in or takeout, and delivery with its fee), with
// the fine print (`finePrint`) beside it. That's a compliance requirement, so keep the three together. The
// bar along the bottom has no room for all three, so it shows no price at all.
// After `closesAt` on `date` everything comes down by itself (/turkey then sends visitors to the menus), so
// a forgotten revert does no harm.

type TurkeySale = {
  /** The sale day in Tahoe time, YYYY-MM-DD. */
  date: string;
  /** When the sale starts (takeout, and online orders once they're on), 24-hour Tahoe time. */
  opensAt: string;
  /** When the dining room serves it, 24-hour Tahoe time. Later than `opensAt` and the wording says dine
   *  in from then; the same time and the wording merges. */
  dineInFrom: string;
  /** When everything comes down even if plates are left, 24-hour Tahoe time. */
  closesAt: string;
  /** Roughly how many plates there are, or null to leave the count off. Management's number only
   *  (Toast's stock count does the real counting). */
  plates: number | null;
  /** Dollars per plate for dine in or takeout (and before the fee for delivery), or null to leave every
   *  price off. */
  price: number | null;
  /** True when delivery is on for the day: ordered on our website, through `orderUrl`. */
  delivery: boolean;
  /** Dollars added to a delivery order, shown with every price while `delivery` is on. */
  deliveryFee: number;
  /** True once Toast Online Ordering is checked and taking the day's orders (pickup, and delivery when
   *  it's on). False hides every order button and delivery, and the phone number leads instead. */
  onlineOrdering: boolean;
  /** Set to true and ship once the last plate is gone. */
  soldOut: boolean;
  /** Toast Online Ordering, set up for the day to show the turkey plate and nothing else. */
  orderUrl: string;
  /** What's on the plate. */
  plate: string;
  /** The fine print that goes with every price. */
  finePrint: string;
};

export const turkeySale: TurkeySale = {
  date: '2026-11-29',
  opensAt: '12:00',
  // Management, 2026-11-29: dine in, takeout and online orders all from noon; roughly 50 plates.
  dineInFrom: '12:00',
  closesAt: '21:00',
  plates: 50,
  price: 18,
  // Management, 2026-11-29: testing delivery today, $18 plus a $4.99 delivery fee, ordered on our website.
  // Toast, set ~6:00 AM 11/29 and published: the "Delivery Charge" service charge is $4.99 (normally $3.99)
  // and the "> 6 miles" $1.75 fee is off for delivery today, so every delivery order pays $4.99. Delivery
  // itself (Uber Direct through Toast Delivery Services) is switched on at noon with online ordering.
  // If at noon the Toast page doesn't offer delivery at $4.99, set this to false and ship: every page then
  // falls back to dine in, takeout and pickup, and the prices stay right.
  delivery: true,
  deliveryFee: 4.99,
  // Checked 2026-11-29 ~5:30 AM in a real browser: the Toast page lists only the $18 Leftover Thanksgiving
  // Plate (bar and merchandise menus hidden online), stock count 50, online hours 12:00-21:00 today.
  // Toast ordering itself is switched on at noon; the order buttons only show from `opensAt`.
  onlineOrdering: true,
  // Management, 2026-11-29 ~9:10 PM: sale over ("Shut it all down. We're done.").
  soldOut: true,
  orderUrl: 'https://order.toasttab.com/online/river-ranch-lodge-restaurant-2285-river-rd',
  // Management, 2026-11-29 ~1:40 PM: out of green bean casserole, so Brussels sprouts replace it (mashed potatoes stay; corrected ~2:05 PM).
  plate: 'roast turkey, stuffing, mashed potatoes and gravy, Brussels sprouts and cranberry sauce',
  finePrint: 'Plus tax. A 3% fee applies to credit card payments.',
};

/** off: nothing shows. soon: the day or two before. today: the day itself, before opening. open: the sale is on. */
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

/** Where the sale is at a moment, in Tahoe time. Sold out (in this file) takes everything down. */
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

/** 18 reads "$18", 4.99 reads "$4.99". */
export function dollars(amount: number) {
  const cents = Math.round(amount * 100);
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/** True when delivery can be ordered: it's on for the day and so is online ordering. */
export const deliveryOn = (online: boolean) => online && turkeySale.delivery;

/** The price by category, for every place that shows one: "Dine in or takeout" $18, and while delivery
 *  is on, "Delivery" $18 + $4.99 delivery fee (`total` $22.99). Empty when the price is off. Always shown
 *  with `turkeySale.finePrint`. */
export function turkeyPrices(online: boolean): { label: string; price: string; total?: string }[] {
  const { price, deliveryFee } = turkeySale;
  if (price == null) return [];
  const rows: { label: string; price: string; total?: string }[] = [{ label: 'Dine in or takeout', price: dollars(price) }];
  if (deliveryOn(online)) {
    rows.push({ label: 'Delivery', price: `${dollars(price)} + ${dollars(deliveryFee)} delivery fee`, total: dollars(price + deliveryFee) });
  }
  return rows;
}

/** The main order button: "Order delivery or pickup", or "Order pickup" without delivery. */
export const orderLabel = (online: boolean) => (deliveryOn(online) ? 'Order delivery or pickup' : 'Order pickup online');

/** Before opening, when online orders start: "Delivery and pickup orders open at noon." */
export function ordersOpenNote(phase: TurkeyPhase, online: boolean) {
  const kinds = deliveryOn(online) ? 'Delivery and pickup orders' : 'Pickup orders';
  const at = clockLabel(turkeySale.opensAt);
  return phase === 'soon' ? `${kinds} open ${saleWeekday()} at ${at}.` : `${kinds} open at ${at}.`;
}

/** How guests can get a plate, as one sentence: dine in, takeout, and delivery when it's on. Dine in at its
 *  own time when the dining room starts serving it later than the sale opens. */
export function turkeyWays(online: boolean) {
  const opens = clockLabel(turkeySale.opensAt);
  if (turkeySale.dineInFrom <= turkeySale.opensAt) {
    if (deliveryOn(online)) return 'Dine in, takeout or delivery.';
    return online ? 'Dine in, takeout or order online for pickup.' : 'Dine in or takeout: call ahead and we’ll have yours ready.';
  }
  const dineIn = `dine in from ${clockLabel(turkeySale.dineInFrom)}`;
  if (deliveryOn(online)) return `Takeout or delivery from ${opens}, ${dineIn}.`;
  return online ? `Takeout or online pickup orders from ${opens}, ${dineIn}.` : `Takeout from ${opens} (call ahead and we’ll have yours ready), ${dineIn}.`;
}

/** The sale day as the home page's date tab reads it: { num: '29', month: 'Nov' }. */
export function saleDayTab() {
  const d = new Date(`${turkeySale.date}T12:00:00Z`);
  return { num: String(d.getUTCDate()), month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(d) };
}
