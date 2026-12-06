'use client';

import { bookingCenterUrl } from '@/lib/bookingcenter';

// Straight to BookingCenter's Payment step, with the rooms the guest picked on our site already in their cart.
//
// BookingCenter's Select Room step is a plain form: it posts `adult_<plan>` then `rooms_<plan>` to items.php, which
// answers with their Payment page. The ORDER matters: rooms before adults gets a 500 (Dec 5, 2026). A second post in
// the same visit replaces the cart rather than adding to it, so a double click or a change of mind is fine.
// It only works inside a BookingCenter visit, though (their session cookie keeps the dates; a cold post gets a 500).
// So:
//   1. On the click, open a new tab (it must happen in the click, or the browser blocks it).
//   2. Send that tab to BookingCenter's results for the dates. This starts the visit, and is also exactly
//      today's handoff, so if anything below doesn't happen the guest is simply on their Select Room step.
//   3. Watch for the moment their page arrives: reading the tab's address stops working once it's on
//      bookingcenter.com. A fixed wait isn't enough; their page took 2.7 s in testing.
//   4. Post the cart into that tab. It lands on Payment.
// Tested in Chrome on Dec 5, 2026, with one room and with three room types; Ski & Stay packages (plan
// `<room>-<package>`, e.g. K-SKIK2, in a visit opened with promo=skistay) checked the same way on Dec 6. The field names are BookingCenter's,
// not a published interface, so if they change, guests fall back to their Select Room step.
//
// Chrome sends BookingCenter's session cookie (no SameSite set) on our post only while it is under 2 minutes old.
// A guest who first opened BookingCenter earlier in the same browser session keeps the older cookie, so the post
// arrives without it and BookingCenter shows its Select Room step with the dates: today's handoff, no error.
// Safari and Firefox don't apply that rule.

export type CartLine = { plan: string; rooms: number; adults: number };

const ITEMS_URL = 'https://book.bookingcenter.com/02/items.php';
const GIVE_UP_MS = 20_000;
const POLL_MS = 100;

/** Opens BookingCenter in a new tab and fills its cart. Call it straight from a click handler. Returns false if
 *  the browser blocked the new tab, in which case this tab goes to BookingCenter's results instead. */
export function bookOnBookingCenter(opts: { checkIn: string; checkOut: string; lines: CartLine[]; roomType?: string; promo?: string }): boolean {
  // A package rate (Ski & Stay) only shows inside a visit opened with its promo code, so the code rides along.
  const resultsUrl = bookingCenterUrl({ checkIn: opts.checkIn, checkOut: opts.checkOut, roomType: opts.roomType, promo: opts.promo });
  const lines = opts.lines.filter((l) => l.rooms > 0 && /^[A-Za-z0-9-]{1,40}$/.test(l.plan));
  const name = `rrbook${Math.floor(Math.random() * 1e9)}`;
  const tab = window.open('about:blank', name);
  if (!tab) {
    window.location.href = resultsUrl;
    return false;
  }
  try {
    tab.document.title = 'River Ranch: opening secure checkout';
    tab.document.body.innerHTML =
      '<p style="font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:30vh auto;padding:0 1.5rem;text-align:center">' +
      'Holding your spot… taking you to our secure checkout.</p>';
  } catch {
    // The holding message is a nicety; carry on without it.
  }
  tab.location.href = resultsUrl;
  if (lines.length === 0) return true;

  const started = Date.now();
  const timer = window.setInterval(() => {
    if (tab.closed || Date.now() - started > GIVE_UP_MS) {
      window.clearInterval(timer); // the guest is on BookingCenter's results: today's handoff
      return;
    }
    try {
      if (tab.location.href) return; // still ours (about:blank): their page hasn't arrived yet
    } catch {
      // Reading the address failed, so the tab is on bookingcenter.com and their visit has started.
    }
    window.clearInterval(timer);
    postCart(name, lines);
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
