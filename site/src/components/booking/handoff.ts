'use client';

import { bookingCenterUrl, bookingLinkDates } from '@/lib/bookingcenter';
import type { HandoffDetails } from '@/lib/bookingcenter/handoff-log';
import { reportCheckout, withArrival } from '@/lib/ads/browser';

// Straight to BookingCenter's Payment step, with the rooms the guest picked on our site already in their cart.
//
// BookingCenter's Select Room step is a plain form: it posts `adult_<plan>` then `rooms_<plan>` to items.php, which
// answers with their Payment page. The ORDER matters: rooms before adults gets a 500 (Dec 5, 2026). A GET ignores the
// cart. The post only works inside a BookingCenter visit: their session cookie `xmlBE` holds the dates.
//
// That cookie has no SameSite, so Chrome sends it on a cross-site POST (ours) only while it is under 2 minutes old.
// A guest who opened BookingCenter earlier that day would lose the cart. So we open the visit by POSTing
// BookingCenter's own date form (chk_availability.php) rather than loading a link: a stale cookie is left off that
// post too, BookingCenter starts a new session, and the new cookie value counts as a new cookie, so the cart post a
// moment later carries it. A guest whose cookie is still fresh keeps their session. Either way: Payment.
// Tested in Chrome on Dec 6, 2026, in a browser whose BookingCenter session was days old: K-SKIT2 landed on Payment.
//
// The steps:
//   1. On the click, open a new tab (it must happen in the click, or the browser blocks it).
//   2. Post the date form (dates, promo, room type) into that tab. If nothing below happens, the guest is simply on
//      BookingCenter's Select Room step for their dates.
//   3. Watch for their page to arrive: reading the tab's address stops working once it's on bookingcenter.com.
//   4. Give BookingCenter 2.5 s to save the visit, then post the cart into that tab. It lands on Payment.
// The field names are BookingCenter's, not a published interface: if they change, guests fall back to Select Room.

export type CartLine = { plan: string; rooms: number; adults: number };
type Handoff = { checkIn: string; checkOut: string; lines: CartLine[]; roomType?: string; promo?: string; details?: HandoffDetails };
const LOG_URL = '/api/stay/handoff';

const RESULTS_URL = 'https://book.bookingcenter.com/02/chk_availability.php';
const ITEMS_URL = 'https://book.bookingcenter.com/02/items.php';
const GIVE_UP_MS = 20_000;
const POLL_MS = 100;
const CART_DELAY_MS = 2_500;

// Native links pass through our endpoint even when opened with the browser's context menu or before hydration.
export function loggedBookingLink(href: string, details?: HandoffDetails, lines?: CartLine[], cart = false) {
  const query = new URLSearchParams(bookingLinkDates(href));
  if (details) query.set('details', JSON.stringify(details));
  if (lines?.length) query.set('lines', JSON.stringify(lines));
  if (cart) query.set('cart', '1');
  return LOG_URL + '?' + query;
}

export function followBookingCenterLink(href: string, details?: HandoffDetails) {
  window.location.href = withArrival(loggedBookingLink(href, details));
}

/** Records the handoff without standing in the way of it: the booking tab goes to BookingCenter directly. */
function logHandoff(url: string) {
  try {
    void fetch(withArrival(url) + '&beacon=1', { keepalive: true, credentials: 'same-origin' }).catch(() => {});
  } catch {
    // Logging is a nicety; never block a booking on it.
  }
}

/** Opens BookingCenter in a new tab and fills its cart. Call it straight from a click handler. Returns false if
 *  the browser blocked the new tab, in which case this tab goes to BookingCenter's results instead. */
export function bookOnBookingCenter(opts: Handoff): boolean {
  // A package rate (Ski & Stay) only shows inside a visit opened with its promo code, so the code rides along.
  const resultsUrl = bookingCenterUrl({ checkIn: opts.checkIn, checkOut: opts.checkOut, roomType: opts.roomType, promo: opts.promo });
  const lines = opts.lines.filter((l) => l.rooms > 0 && /^[A-Za-z0-9-]{1,40}$/.test(l.plan));
  const name = `rrbook${Math.floor(Math.random() * 1e9)}`;
  const tab = window.open('about:blank', name);
  logHandoff(loggedBookingLink(resultsUrl, opts.details, lines, Boolean(tab && lines.length)));
  reportCheckout(opts.details?.total ?? opts.details?.roomAfterTax);
  if (!tab) {
    window.location.href = resultsUrl;
    return false;
  }
  try {
    tab.document.title = 'River Ranch: opening secure checkout';
    tab.document.body.innerHTML =
      '<p style="font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:30vh auto;padding:0 1.5rem;text-align:center">' +
      'Opening your stay at River Ranch…</p>';
  } catch {
    // The holding message is a nicety; carry on without it.
  }
  postForm(name, RESULTS_URL, [...new URL(resultsUrl).searchParams]);
  if (lines.length === 0) return true;

  const started = Date.now();
  const timer = window.setInterval(() => {
    if (tab.closed) {
      window.clearInterval(timer);
      return;
    }
    try {
      // Still ours (about:blank): their page hasn't arrived. If it never does, open Select Room the plain way.
      if (tab.location.href) {
        if (Date.now() - started >= GIVE_UP_MS) {
          window.clearInterval(timer);
          tab.location.href = resultsUrl;
        }
        return;
      }
    } catch {
      // Reading the address failed, so the tab is on bookingcenter.com and the new visit has started.
    }
    window.clearInterval(timer);
    if (Date.now() - started >= GIVE_UP_MS) return;
    // Their page shows before BookingCenter has saved the new visit; a cart sent in that gap bounces back to
    // Select Room. Tested Dec 6, 2026: no wait bounced, 1 s and 4 s landed on Payment. 2.5 s leaves room for phones.
    window.setTimeout(() => {
      if (!tab.closed) postForm(name, ITEMS_URL, cartFields(lines));
    }, CART_DELAY_MS);
  }, POLL_MS);
  return true;
}

// adult_ before rooms_, as BookingCenter's own form sends them: the other order fails.
function cartFields(lines: CartLine[]): [string, string][] {
  return lines.flatMap((l) => [[`adult_${l.plan}`, String(l.adults)], [`rooms_${l.plan}`, String(l.rooms)]] as [string, string][]);
}

function postForm(target: string, action: string, fields: [string, string][]) {
  const form = document.createElement('form');
  form.method = 'post';
  form.action = action;
  form.target = target;
  form.style.display = 'none';
  for (const [name, value] of fields) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}
