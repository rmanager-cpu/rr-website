// Thursday Night Carve: the prime rib special (management, Dec 2026). The /prime-rib page, the bar along the
// bottom of every public page (components/PrimeRibBar.tsx) and the band under the home page hero
// (components/home/PrimeRibBand.tsx) all read this file and nothing else. Same idea as content/turkey.ts:
// everything goes by the clock, and after the last night closes it all comes down by itself (/prime-rib
// then sends visitors to the menus). A night that sells out early: add its date to `soldOut` and ship.
//
// Ordering is the restaurant's regular Toast Online Ordering (takeout, and delivery through Toast's own
// delivery; no DoorDash Marketplace). Toast's stock count on the item does the counting: it drops when an
// item is SENT (dine in too), as long as "Send orders after check is paid" stays off in Toast Web.
//
// Every price shows by category with `finePrint` beside it (compliance, as on the turkey plates).

export type PrimeRibNight = string; // YYYY-MM-DD, Tahoe time

export const primeRib = {
  /** The Thursdays it runs. Management, 2026-12-03: tonight and next Thursday. */
  nights: ['2026-12-03', '2026-12-10'] as PrimeRibNight[],
  /** Nights that sold out early (YYYY-MM-DD). */
  soldOut: [] as PrimeRibNight[],
  /** Dinner hours, 24-hour Tahoe time. */
  opensAt: '17:00',
  closesAt: '21:00',
  /** Plates per night (management: 12). Toast's stock count does the real counting. */
  plates: 12,
  price: 49,
  /** Prime rib with the Johanson Cabernet. Management, 2026-12-03: $59, dine in only (no wine to go). */
  pairingPrice: 59,
  pairing: 'Johanson Estate Cabernet Sauvignon',
  /** Toast's delivery charge (management, 2026-12-03: $4.99; more over 6 miles), so delivery reads "from". */
  deliveryFrom: 4.99,
  delivery: true,
  onlineOrdering: true,
  /** On the night, the order buttons read "Online ordering & delivery opens at 5 PM" until this time (24-hour
   *  Tahoe time), then turn back into order buttons. Toast's online ordering opens at 5. Management, 2026-12-03. */
  orderButtonFrom: '16:58',
  orderUrl: 'https://order.toasttab.com/online/river-ranch-lodge-restaurant-2285-river-rd',
  finePrint: 'Plus tax. A 3% fee applies to credit card payments.',
};

/** off: nothing shows, page redirects. upcoming: page only (a later Thursday). soon: within two days.
 *  today: the night itself, before 5. open: serving now. */
export type PrimeRibPhase = 'off' | 'upcoming' | 'soon' | 'today' | 'open';

const tahoeClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function tahoeNow(now: Date) {
  const part = Object.fromEntries(tahoeClock.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

const dayNumber = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000;

/** The next night that hasn't closed or sold out, and where it stands. */
export function primeRibState(now: Date = new Date()): { phase: PrimeRibPhase; night: PrimeRibNight | null } {
  const { date, time } = tahoeNow(now);
  for (const night of primeRib.nights) {
    if (primeRib.soldOut.includes(night)) continue;
    const ahead = dayNumber(night) - dayNumber(date);
    if (ahead < 0 || (ahead === 0 && time >= primeRib.closesAt)) continue;
    if (ahead === 0) return { phase: time < primeRib.opensAt ? 'today' : 'open', night };
    return { phase: ahead <= 2 ? 'soon' : 'upcoming', night };
  }
  return { phase: 'off', night: null };
}

/** Whether the order buttons are live: during service, and on the night from `orderButtonFrom`. */
export function ordersOpen(phase: PrimeRibPhase, now: Date = new Date()) {
  if (phase === 'open') return true;
  return phase === 'today' && tahoeNow(now).time >= primeRib.orderButtonFrom;
}

/** What stands in for the order button before then. */
export const ordersOpenLabel = 'Online ordering & delivery opens at 5 PM';

/** Local and preview copies only: ?primeRibPreview=upcoming|soon|today|open|off. */
export function previewPrimeRib(value: string | null | undefined): PrimeRibPhase | null {
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview') return null;
  return value === 'upcoming' || value === 'soon' || value === 'today' || value === 'open' || value === 'off' ? value : null;
}

/** "Thursday, Dec 10". */
export function nightLabel(night: PrimeRibNight) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${night}T12:00:00Z`));
}

/** { num: '3', month: 'Dec' } for the home band's date tab. */
export function nightTab(night: PrimeRibNight) {
  const d = new Date(`${night}T12:00:00Z`);
  return { num: String(d.getUTCDate()), month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(d) };
}

/** "Tonight", "Thursday", or "Thursday, Dec 10", for when the next night is. */
export function whenLabel(phase: PrimeRibPhase, night: PrimeRibNight | null) {
  if (!night) return '';
  if (phase === 'open') return 'Serving now, 5–9 PM, until they’re gone';
  if (phase === 'today') return 'Tonight, 5–9 PM, until they’re gone';
  return `${nightLabel(night)}, 5–9 PM, until they’re gone`;
}

const dollars = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

/** The prices by category, always shown with `primeRib.finePrint`. */
export function primeRibPrices(): { label: string; price: string }[] {
  const rows = [
    { label: 'Prime rib, dine in or takeout', price: dollars(primeRib.price) },
    { label: `With ${primeRib.pairing} (dine in only)`, price: dollars(primeRib.pairingPrice) },
  ];
  if (primeRib.delivery && primeRib.onlineOrdering) rows.push({ label: 'Delivery', price: `${dollars(primeRib.price)} + delivery fee (from ${dollars(primeRib.deliveryFrom)})` });
  return rows;
}

export const primeRibWays = () => (primeRib.delivery && primeRib.onlineOrdering ? 'Dine in, takeout or delivery' : 'Dine in or takeout');
