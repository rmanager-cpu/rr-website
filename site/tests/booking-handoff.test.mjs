import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, test } from 'node:test';
import { NextRequest } from 'next/server.js';

const aliases = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './arrival') return next('./arrival.ts', context);
    if (specifier.startsWith('@/lib/bookingcenter') || specifier.startsWith('@/lib/ads')) return next(new URL('../src/' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    if (specifier === 'next/server') return next('next/server.js', context);
    if (specifier === '@/lib/form-log') return { shortCircuit: true, url: 'data:text/javascript,export const rows=[]; export const logSubmission=(row)=>rows.push(row)' };
    return next(specifier, context);
  },
});
const { bookOnBookingCenter, loggedBookingLink } = await import('../src/components/booking/handoff.ts');
const { noteArrival } = await import('@/lib/ads/browser');
const { GET } = await import('../src/app/api/stay/handoff/route.ts');
const { rows } = await import('@/lib/form-log');
aliases.deregister();

const stay = {
  checkIn: '2026-12-06', checkOut: '2026-12-09', roomType: 'K', promo: 'skistay',
  lines: [{ plan: 'K-SKIT4', rooms: 1, adults: 2 }],
};
const RESULTS = 'https://book.bookingcenter.com/02/chk_availability.php';
const ITEMS = 'https://book.bookingcenter.com/02/items.php';

// A browser where our tab is about:blank until `arrive()` puts it on bookingcenter.com (cross-origin: reads throw).
function browser(t, { popupBlocked = false } = {}) {
  let now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  let onBookingCenter = false;
  let navigation;
  let tick;
  const posted = [];
  const beacons = [];
  const later = [];
  const tab = {
    closed: false,
    document: { body: {} },
    location: {
      set href(url) { navigation = new URL(url, 'https://ranch.test'); },
      get href() { if (onBookingCenter) throw new Error('Cross-origin tab'); return 'about:blank'; },
    },
  };
  globalThis.fetch = async (url) => { beacons.push(new URL(url, 'https://ranch.test')); return new Response(null, { status: 204 }); };
  globalThis.window = {
    location: { protocol: 'https:' }, open: () => popupBlocked ? null : tab,
    setInterval: (fn) => { tick = fn; return 1; }, clearInterval: () => { tick = null; },
    setTimeout: (fn, ms) => { later.push([fn, ms]); return 2; },
  };
  globalThis.document = {
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === 'input') return {};
      const fields = [];
      const form = {
        style: {}, appendChild(input) { fields.push([input.name, input.value]); },
        submit() { posted.push({ action: form.action, target: form.target, fields }); }, remove() {},
      };
      return form;
    },
  };
  return { advance(ms) { now += ms; }, poll() { tick?.(); }, arrive() { onBookingCenter = true; }, posted, beacons, navigation: () => navigation,
    // Runs the cart timer, checking it waits for BookingCenter to save the visit.
    wait() { for (const [fn, ms] of later.splice(0)) { assert.equal(ms, 2_500); now += ms; fn(); } } };
}

afterEach(() => { rows.length = 0; delete globalThis.window; delete globalThis.document; delete globalThis.fetch; });

test('the handoff opens a fresh BookingCenter visit with a POST, then posts adults before rooms', async (t) => {
  const b = browser(t);
  const details = { source: 'rack', passes: 2, skiDays: 2, ticketPrice: 150, dogs: 2, total: 900 };
  assert.equal(bookOnBookingCenter({ ...stay, lines: [{ plan: 'K-TEST2', rooms: 1, adults: 2 }], details }), true);
  // 1. BookingCenter's own date form, posted into the new tab: a stale session cookie can't ride along on it.
  assert.equal(b.posted.length, 1);
  assert.equal(b.posted[0].action, RESULTS);
  assert.match(b.posted[0].target, /^rrbook\d+$/);
  assert.deepEqual(Object.fromEntries(b.posted[0].fields),
    { site: 'RIVERR', check_in_date: '06-Dec-2026', check_out_date: '09-Dec-2026', room_type: 'K', promo: 'skistay' });
  // 2. Nothing more until their page has arrived.
  b.poll();
  assert.equal(b.posted.length, 1);
  b.arrive();
  b.poll();
  // 3. A cart sent the moment their page shows bounces; it waits for BookingCenter to save the visit.
  assert.equal(b.posted.length, 1);
  b.wait();
  assert.deepEqual(b.posted[1], { action: ITEMS, target: b.posted[0].target, fields: [['adult_K-TEST2', '2'], ['rooms_K-TEST2', '1']] });
  // 4. The choices are logged once, by a beacon that never redirects.
  assert.equal(b.beacons.length, 1);
  const response = await GET(new NextRequest(b.beacons[0]));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].outcome, 'Checkout requested');
  assert.equal(rows[0].fields.Destination, 'Cart requested');
  assert.equal(rows[0].fields['Selected plans'], 'K-TEST2 · 1 room(s) · 2 guest(s)');
  assert.equal(rows[0].fields.Dogs, 2);
  assert.deepEqual([rows[0].fields.Passes, rows[0].fields['Ski days'], rows[0].fields['Per pass']], [2, 2, '$150.00']);
  assert.equal(rows[0].fields['Lift tickets'], undefined);
  assert.equal(rows[0].fields['Per ticket'], undefined);
  assert.equal(rows[0].fields['Quoted total'], '$900.00');
});

test('legacy fixed packages retain per-ticket pricing and room-only handoffs keep zero passes', async () => {
  const href = 'https://book.bookingcenter.com/02/chk_availability.php?check_in_date=06-Dec-2026&check_out_date=08-Dec-2026';
  for (const details of [{ source: 'rack', tickets: 2, ticketPrice: 79 }, { source: 'rooms', passes: 0 }]) {
    await GET(new NextRequest(new URL(loggedBookingLink(href, details), 'https://ranch.test')));
  }
  assert.equal(rows[0].fields['Lift tickets'], 2);
  assert.equal(rows[0].fields['Per ticket'], '$79.00');
  assert.equal(rows[0].fields.Passes, undefined);
  assert.equal(rows[0].fields['Per pass'], undefined);
  assert.equal(rows[1].fields.Passes, 0);
  assert.equal(rows[1].fields['Lift tickets'], undefined);
  assert.equal(rows[1].fields['Per pass'], undefined);
});

test('a guest who used BookingCenter earlier still gets the cart: no age limit on our side', (t) => {
  const b = browser(t);
  bookOnBookingCenter(stay);
  b.arrive();
  b.poll();
  b.wait();
  b.advance(3 * 60 * 60_000);
  bookOnBookingCenter(stay);
  b.poll();
  b.wait();
  assert.deepEqual(b.posted.map((p) => p.action), [RESULTS, ITEMS, RESULTS, ITEMS]);
});

test('a BookingCenter page that never arrives leaves the guest on dated room selection', (t) => {
  const b = browser(t);
  bookOnBookingCenter(stay);
  b.advance(20_000);
  b.poll();
  assert.equal(b.navigation().href.startsWith(RESULTS + '?'), true);
  assert.equal(b.navigation().searchParams.get('room_type'), 'K');
  assert.equal(b.navigation().searchParams.get('promo'), 'skistay');
  assert.deepEqual(b.posted.map((p) => p.action), [RESULTS]);
});

test('a tab closed during the wait gets no cart', (t) => {
  const b = browser(t);
  bookOnBookingCenter(stay);
  b.arrive();
  b.poll();
  window.open().closed = true;
  b.wait();
  assert.deepEqual(b.posted.map((p) => p.action), [RESULTS]);
});

test('a room-only search posts no cart', (t) => {
  const b = browser(t);
  bookOnBookingCenter({ ...stay, lines: [] });
  b.arrive();
  b.poll();
  b.wait();
  assert.deepEqual(b.posted.map((p) => p.action), [RESULTS]);
});

test('a blocked popup opens dated results in the current tab and still logs once', async (t) => {
  const b = browser(t, { popupBlocked: true });
  assert.equal(bookOnBookingCenter(stay), false);
  const here = new URL(window.location.href);
  assert.equal(here.href.startsWith(RESULTS + '?'), true);
  assert.equal(here.searchParams.get('promo'), 'skistay');
  assert.deepEqual(b.posted, []);
  assert.equal(b.beacons.length, 1);
  await GET(new NextRequest(b.beacons[0]));
  assert.equal(rows[0].fields.Destination, 'Room selection');
});

test('ordinary links exclude unknown fields, set no cookie and log only actual navigations', async () => {
  const href = 'https://book.bookingcenter.com/02/chk_availability.php?check_in_date=06-Dec-2026&check_out_date=08-Dec-2026';
  const url = new URL(loggedBookingLink(href, { source: 'rooms', extraneous: 'discard' }), 'https://ranch.test');
  const prefetch = await GET(new NextRequest(url, { headers: { Purpose: 'prefetch' } }));
  assert.equal(prefetch.status, 204);
  assert.equal(rows.length, 0);
  const response = await GET(new NextRequest(url));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fields.Source, 'rooms');
  assert.equal(rows[0].fields.Destination, 'Room selection');
  assert.ok(!JSON.stringify(rows).includes('discard'));
});

test('a native date form opens room selection and preserves a promo from its own Stay page', async () => {
  const url = 'https://ranch.test/api/stay/handoff?source=dates&checkIn=2026-12-06&checkOut=2026-12-09';
  const promoFrom = async (referer) => {
    const response = await GET(new NextRequest(url, { headers: { referer } }));
    assert.equal(response.status, 303);
    const q = new URL(response.headers.get('location')).searchParams;
    assert.equal(q.get('check_in_date'), '06-Dec-2026');
    assert.equal(q.get('check_out_date'), '09-Dec-2026');
    return q.get('promo');
  };
  assert.equal(await promoFrom('https://ranch.test/stay/packages?promo=Example'), 'example');
  assert.equal(await promoFrom('https://elsewhere.test/stay?promo=Example'), null);
  assert.equal(rows[0].fields.Source, 'dates');
  assert.equal(rows[0].fields.Destination, 'Room selection');
  assert.ok(!JSON.stringify(rows).includes('example'));
});

test('the full tier prefix and suffix survive handoff logging', async () => {
  const href = 'https://book.bookingcenter.com/02/chk_availability.php?check_in_date=06-Dec-2026&check_out_date=10-Dec-2026';
  const plan = 'RIVDD-' + 'A'.repeat(18) + '12';
  const lines = [{ plan, rooms: 1, adults: 4 }];
  const url = new URL(loggedBookingLink(href, { source: 'rack' }, lines, true), 'https://ranch.test');
  await GET(new NextRequest(url));
  assert.equal(rows[0].fields['Selected plans'], plan + ' · 1 room(s) · 4 guest(s)');
});

test('an ad visitor who goes to checkout is logged as a Google ad and counted once by Google', async (t) => {
  const b = browser(t);
  const saved = {};
  const scripts = [];
  globalThis.window.localStorage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } };
  globalThis.window.location = { protocol: 'https:', hostname: 'www.riverranchlodge.com', search: '?gclid=abc123' };
  globalThis.document.head = { appendChild: (s) => scripts.push(s.src) };
  const make = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => (tag === 'script' ? {} : make(tag));
  noteArrival();
  assert.deepEqual(scripts, ['https://www.googletagmanager.com/gtag/js?id=AW-18617081846']);
  assert.doesNotMatch(JSON.stringify(saved), /abc123/); // Google's click ID is never kept
  bookOnBookingCenter({ ...stay, details: { source: 'rack', guests: 2, tickets: 4, skiDays: 2, total: 1036 } });
  const events = globalThis.window.dataLayer.map((a) => [...a]).filter((a) => a[0] === 'event');
  assert.equal(events.length, 1);
  assert.equal(events[0][1], 'conversion');
  assert.equal(events[0][2].send_to, 'AW-18617081846/aEMxCJ-04tgdEPa_qK1F');
  assert.equal(events[0][2].value, 1036);
  assert.equal(b.beacons.length, 1);
  await GET(new NextRequest(b.beacons[0]));
  assert.equal(rows[0].fields['Came from'], 'Google ad');
});

test('the log takes only our own labels for where someone came from', async () => {
  const url = 'https://ranch.test/api/stay/handoff?checkIn=2026-12-06&checkOut=2026-12-09&from=';
  await GET(new NextRequest(url + encodeURIComponent('<script>')));
  await GET(new NextRequest(url + 'Flyer'));
  assert.equal(rows[0].fields['Came from'], undefined);
  assert.equal(rows[1].fields['Came from'], 'Flyer');
});
