'use client';

import { bookingCenterUrl, bookingLinkDates } from '@/lib/bookingcenter';
import type { HandoffDetails } from '@/lib/bookingcenter/handoff-log';

// A fresh BookingCenter visit can accept the cart POST and continue to Payment. Chrome omits an older
// BookingCenter session cookie on a cross-site POST, which leaves a blank error page. We remember the
// first visit our site opened in this browser session and keep returning guests on Select Room.

export type CartLine = { plan: string; rooms: number; adults: number };
type Handoff = { checkIn: string; checkOut: string; lines: CartLine[]; roomType?: string; promo?: string; details?: HandoffDetails };
const LOG_URL = '/api/stay/handoff';

const ITEMS_URL = 'https://book.bookingcenter.com/02/items.php';
const GIVE_UP_MS = 20_000;
const POLL_MS = 100;
const VISIT_COOKIE = 'rr_booking_started';
const MAX_CART_AGE_MS = 100_000;

/** Keep the first timestamp across tabs. Opening the results again doesn't renew BookingCenter's cookie. */
export function rememberBookingCenterVisit(): number | null {
  const prefix = VISIT_COOKIE + '=';
  const read = () => document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
  try {
    let value = read();
    if (value === undefined) {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${prefix}${Date.now()}; Path=/; SameSite=Lax${secure}`;
      value = read();
    }
    const started = Number(value);
    return Number.isSafeInteger(started) && started > 0 ? started : null;
  } catch {
    return null;
  }
}

function visitIsFresh(started: number | null) {
  if (started === null) return false;
  const age = Date.now() - started;
  return age >= 0 && age < MAX_CART_AGE_MS;
}

// Native links pass through our endpoint even when opened with the browser's context menu or before hydration.
export function loggedBookingLink(href: string, details?: HandoffDetails, lines?: CartLine[], cart = false) {
  const query = new URLSearchParams(bookingLinkDates(href));
  if (details) query.set('details', JSON.stringify(details));
  if (lines?.length) query.set('lines', JSON.stringify(lines));
  if (cart) query.set('cart', '1');
  return LOG_URL + '?' + query;
}

export function followBookingCenterLink(href: string, details?: HandoffDetails) {
  rememberBookingCenterVisit();
  window.location.href = loggedBookingLink(href, details);
}

/** Opens BookingCenter in a new tab and fills its cart. Call it straight from a click handler. Returns false if
 *  the browser blocked the new tab, in which case this tab goes to BookingCenter's results instead. */
export function bookOnBookingCenter(opts: Handoff): boolean {
  // A package rate (Ski & Stay) only shows inside a visit opened with its promo code, so the code rides along.
  const resultsUrl = bookingCenterUrl({ checkIn: opts.checkIn, checkOut: opts.checkOut, roomType: opts.roomType, promo: opts.promo });
  const visitStarted = rememberBookingCenterVisit();
  const lines = opts.lines.filter((l) => l.rooms > 0 && /^[A-Za-z0-9-]{1,40}$/.test(l.plan));
  const name = `rrbook${Math.floor(Math.random() * 1e9)}`;
  const tab = window.open('about:blank', name);
  const canPost = Boolean(tab && lines.length && visitIsFresh(visitStarted));
  const handoffUrl = loggedBookingLink(resultsUrl, opts.details, lines, canPost);
  if (!tab) {
    window.location.href = handoffUrl;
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
  tab.location.href = handoffUrl;

  const started = Date.now();
  const timer = window.setInterval(() => {
    if (tab.closed) {
      window.clearInterval(timer);
      return;
    }
    try {
      // A successful redirect never renders a same-origin document. If the site returned an error
      // page, or the hop stalls, take this tab directly to room selection with the same dates.
      const failed = tab.location.pathname === LOG_URL && tab.document.readyState === 'complete';
      if (failed || Date.now() - started >= GIVE_UP_MS) {
        window.clearInterval(timer);
        tab.location.href = resultsUrl;
      }
      return;
    } catch {
      // The tab has reached BookingCenter.
    }
    window.clearInterval(timer);
    if (canPost && Date.now() - started < GIVE_UP_MS && visitIsFresh(visitStarted)) postCart(name, lines);
  }, POLL_MS);
  return true;
}

function postCart(target: string, lines: CartLine[]) {
  const form = document.createElement('form');
  form.method = 'post';
  form.action = ITEMS_URL;
  form.target = target;
  form.style.display = 'none';
  for (const l of lines) {
    // adult_ before rooms_, as BookingCenter's own form sends them: the other order fails.
    for (const [field, value] of [[`adult_${l.plan}`, l.adults], [`rooms_${l.plan}`, l.rooms]] as const) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = field;
      input.value = String(value);
      form.appendChild(input);
    }
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}
