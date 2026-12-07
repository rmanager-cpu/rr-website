import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, test } from 'node:test';
import { NextRequest } from 'next/server.js';

const aliases = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/lib/bookingcenter')) return next(new URL('../src/' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    if (specifier === 'next/server') return next('next/server.js', context);
    if (specifier === '@/lib/form-log') return { shortCircuit: true, url: 'data:text/javascript,export const rows=[]; export const logSubmission=(row)=>rows.push(row)' };
    return next(specifier, context);
  },
});
const { bookOnBookingCenter, loggedBookingLink, rememberBookingCenterVisit } = await import('../src/components/booking/handoff.ts');
const { GET } = await import('../src/app/api/stay/handoff/route.ts');
const { rows } = await import('@/lib/form-log');
aliases.deregister();

const stay = {
  checkIn: '2026-12-06', checkOut: '2026-12-09', roomType: 'K', promo: 'skistay',
  lines: [{ plan: 'K-SKIT4', rooms: 1, adults: 2 }],
};

function browser(t, { popupBlocked = false, cookiesBlocked = false, redirectFailed = false } = {}) {
  let now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  let cookie = '';
  let navigation;
  let tick;
  const posted = [];
  const tab = {
    document: { body: {}, readyState: 'complete' },
    location: {
      set href(url) { navigation = new URL(url, 'https://ranch.test'); },
      get pathname() { if (redirectFailed) return '/api/stay/handoff'; throw new Error('Cross-origin tab'); },
    },
  };
  globalThis.window = {
    location: { protocol: 'https:' }, open: () => popupBlocked ? null : tab,
    setInterval: (fn) => { tick = fn; return 1; }, clearInterval: () => { tick = null; },
  };
  globalThis.document = {
    get cookie() { return cookie.split(';')[0]; },
    set cookie(value) { if (!cookiesBlocked) cookie = value; },
    body: { appendChild() {} },
    createElement(tag) {
      if (tag === 'input') return {};
      const fields = [];
      return {
        style: {}, appendChild(input) { fields.push([input.name, input.value]); },
        submit() { posted.push(fields); }, remove() {},
      };
    },
  };
  return { advance(ms) { now += ms; }, poll() { tick?.(); }, posted, cookie: () => cookie, navigation: () => navigation };
}

afterEach(() => { rows.length = 0; delete globalThis.window; delete globalThis.document; });

test('a fresh handoff records selected choices once, opens the dated room and posts adults before rooms', async (t) => {
  const b = browser(t);
  const details = { source: 'rack', passes: 2, skiDays: 2, ticketPrice: 150, dogs: 2, total: 900 };
  assert.equal(bookOnBookingCenter({ ...stay, lines: [{ plan: 'K-TEST2', rooms: 1, adults: 2 }], details }), true);
  const response = await GET(new NextRequest(b.navigation()));
  assert.equal(response.status, 303);
  const q = new URL(response.headers.get('location')).searchParams;
  assert.equal(q.get('check_in_date'), '06-Dec-2026');
  assert.equal(q.get('check_out_date'), '09-Dec-2026');
  assert.equal(q.get('promo'), 'skistay');
  assert.equal(q.get('room_type'), 'K');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].outcome, 'Checkout requested');
  assert.equal(rows[0].fields['Selected plans'], 'K-TEST2 · 1 room(s) · 2 guest(s)');
  assert.equal(rows[0].fields.Dogs, 2);
  assert.deepEqual([rows[0].fields.Passes, rows[0].fields['Ski days'], rows[0].fields['Per pass']], [2, 2, '$150.00']);
  assert.equal(rows[0].fields['Lift tickets'], undefined);
  assert.equal(rows[0].fields['Per ticket'], undefined);
  assert.equal(rows[0].fields['Quoted total'], '$900.00');
  assert.match(b.cookie(), /; Path=\/; SameSite=Lax; Secure$/);
  assert.doesNotMatch(b.cookie(), /expires|max-age/i);
  b.poll();
  assert.deepEqual(b.posted, [[['adult_K-TEST2', '2'], ['rooms_K-TEST2', '1']]]);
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

test('a plain link starts the clock and repeated visits do not renew it', async (t) => {
  const b = browser(t);
  const first = rememberBookingCenterVisit();
  b.advance(75_000);
  assert.equal(rememberBookingCenterVisit(), first);
  b.advance(25_000);
  bookOnBookingCenter(stay);
  b.poll();
  const response = await GET(new NextRequest(b.navigation(), { headers: { Cookie: 'rr_booking_started=' + first } }));
  assert.equal(response.headers.get('set-cookie'), null);
  const select = new URL(response.headers.get('location'));
  assert.equal(select.pathname, '/02/chk_availability.php');
  assert.equal(select.searchParams.get('room_type'), 'K');
  assert.equal(select.searchParams.get('promo'), 'skistay');
  assert.equal(rows[0].fields.Destination, 'Room selection');
  assert.deepEqual(b.posted, []);
});

test('a delayed results page crossing the age limit skips the POST', (t) => {
  const b = browser(t);
  rememberBookingCenterVisit();
  b.advance(98_000);
  bookOnBookingCenter(stay);
  b.advance(3_000);
  b.poll();
  assert.deepEqual(b.posted, []);
});

test('unavailable first-party cookies leave the guest on room selection', (t) => {
  const b = browser(t, { cookiesBlocked: true });
  bookOnBookingCenter(stay);
  b.poll();
  assert.equal(b.navigation().searchParams.has('cart'), false);
  assert.deepEqual(b.posted, []);
});

test('blocked popup remembers the visit and opens results in the current tab', (t) => {
  const b = browser(t, { popupBlocked: true });
  assert.equal(bookOnBookingCenter(stay), false);
  assert.equal(new URL(window.location.href, 'https://ranch.test').searchParams.get('promo'), 'skistay');
  assert.match(b.cookie(), /^rr_booking_started=\d+;/);
});

test('a same-origin error page goes directly to dated BookingCenter results', (t) => {
  const b = browser(t, { redirectFailed: true });
  bookOnBookingCenter(stay);
  b.poll();
  assert.equal(b.navigation().hostname, 'book.bookingcenter.com');
  assert.equal(b.navigation().searchParams.get('room_type'), 'K');
  assert.deepEqual(b.posted, []);
});

test('ordinary links set the marker server-side, exclude unknown fields and log only actual navigations', async () => {
  const href = 'https://book.bookingcenter.com/02/chk_availability.php?check_in_date=06-Dec-2026&check_out_date=08-Dec-2026';
  const url = new URL(loggedBookingLink(href, { source: 'rooms', extraneous: 'discard' }), 'https://ranch.test');
  const prefetch = await GET(new NextRequest(url, { headers: { Purpose: 'prefetch' } }));
  assert.equal(prefetch.status, 204);
  assert.equal(rows.length, 0);
  const response = await GET(new NextRequest(url));
  assert.equal(response.status, 303);
  assert.match(response.headers.get('set-cookie'), /rr_booking_started=\d+/);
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
