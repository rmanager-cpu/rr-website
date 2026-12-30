import { NextResponse, type NextRequest } from 'next/server';
import { bookingCenterUrl, cleanPromo } from '@/lib/bookingcenter';
import { handoffFields } from '@/lib/bookingcenter/handoff-log';
import { logSubmission } from '@/lib/form-log';

export const dynamic = 'force-dynamic';

// Link checkers can request metadata before anyone chooses to navigate.
export function HEAD() {
  return new Response(null, { headers: { 'Cache-Control': 'no-store' } });
}

function parse(value: string | null) {
  try { return value && JSON.parse(value); } catch { return null; }
}

/** The same navigation that records a handoff starts the BookingCenter visit. No personal checkout fields enter this route. */
export async function GET(req: NextRequest) {
  if (req.url.length > 8192) return new Response('Link too long', { status: 414 });
  const q = req.nextUrl.searchParams;
  const checkIn = q.get('checkIn') ?? '';
  const checkOut = q.get('checkOut') ?? '';
  const dateForm = q.get('source') === 'dates';
  // A native form submission can precede hydration of the promotional link's hidden field.
  let promo = cleanPromo(q.get('promo'));
  if (dateForm && !promo) {
    const referer = req.headers.get('referer');
    const from = referer && URL.canParse(referer) ? new URL(referer) : null;
    if (from?.origin === req.nextUrl.origin && /^\/stay(?:\/|$)/.test(from.pathname)) promo = cleanPromo(from.searchParams.get('promo'));
  }
  const fields = handoffFields({ checkIn, checkOut, roomType: q.get('roomType'), promoApplied: Boolean(promo), from: q.get('from'),
    cart: q.get('cart') === '1', lines: parse(q.get('lines')), details: dateForm ? { source: 'dates' } : parse(q.get('details')) });
  if (!fields) return new Response('Please choose your dates again.', { status: 400 });

  // Browsers may prefetch plain links. A later navigation must return here so it is counted just once.
  if (/prefetch/i.test((req.headers.get('sec-purpose') ?? '') + (req.headers.get('purpose') ?? ''))) {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  const roomType = typeof fields.Room === 'string' ? fields.Room : undefined;
  await logSubmission({ form: 'booking-handoff', outcome: 'Checkout requested', saved: true, fields,
    maybeBot: /bot\b|spider|crawler/i.test(req.headers.get('user-agent') ?? '') ? 'Automated browser' : null });
  // The cart handoff only reports here; its tab goes to BookingCenter itself (see components/booking/handoff.ts).
  if (q.get('beacon') === '1') return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  const response = NextResponse.redirect(bookingCenterUrl({ checkIn, checkOut, roomType, promo }), 303);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
