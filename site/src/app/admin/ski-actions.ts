'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { editor, isSignedIn } from '@/lib/admin/session';
import {
  adjustStock, cancelBooking, createOffer, declineOffer, endOffer, markBooked, markIssued, moveStock,
  publishOffer, setDisplay, setMode, setPaused, SkiError,
} from '@/lib/skistay/store';

// Staff actions for /admin/ski. Each one checks the sign-in, does one thing, and comes back to the page
// with a short message (?ok= or ?err=) that the page shows at the top.

const PAGE = '/admin/ski';

function guard() {
  if (!isSignedIn()) redirect('/admin/login');
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Runs a change and comes back to the page. A SkiError's message is for staff; anything else is logged. */
async function run(fn: () => Promise<unknown>, ok: string): Promise<never> {
  let err: string | null = null;
  try {
    await fn();
  } catch (e) {
    if (e instanceof SkiError || (e instanceof Error && /^(A ski package|Maximum two|No ticket period|Need a|Invalid|Not a calendar)/.test(e.message))) err = e.message;
    else {
      console.error('ski admin:', e instanceof Error ? e.message : e);
      err = 'That didn’t save. Try again, and tell management if it keeps happening.';
    }
  }
  revalidatePath(PAGE);
  revalidatePath('/stay/packages');
  revalidatePath('/api/ski/live');
  revalidateTag('ski-live-banner');
  redirect(`${PAGE}?${err ? `err=${encodeURIComponent(err)}` : `ok=${encodeURIComponent(ok)}`}`);
}

function dollarsToCents(raw: string, what: string): number {
  const n = Number(raw.replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n <= 0) throw new SkiError(`Enter ${what} in dollars.`);
  return Math.round(n * 100);
}

export async function newOffer(form: FormData) {
  guard();
  await run(async () => {
    const arrivals = str(form, 'arrivals').split(/[\s,]+/).filter(Boolean);
    if (!arrivals.length || arrivals.some((d) => !DATE.test(d))) throw new SkiError('Arrival dates must look like 2026-12-07, separated by commas.');
    const nights = Number(str(form, 'nights'));
    const guestsPerRoom = Number(str(form, 'guests_per_room'));
    const units = Number(str(form, 'units'));
    if (![2, 3, 4, 5].includes(nights)) throw new SkiError('Pick 2 to 5 nights.');
    if (guestsPerRoom !== 1 && guestsPerRoom !== 2) throw new SkiError('One or two guests per room.');
    if (!Number.isInteger(units) || units < 1 || units > 20) throw new SkiError('Sell between 1 and 20 packages.');
    const promo = str(form, 'promo').toUpperCase();
    if (!/^[A-Z0-9]{1,20}$/.test(promo)) throw new SkiError('The promo code is letters and digits, up to 20.');
    const packageId = str(form, 'package_id').toUpperCase() || null;
    if (packageId && !/^[A-Z0-9]{1,20}$/.test(packageId)) throw new SkiError('The MyPMS package ID is letters and digits.');
    const roomTypes = str(form, 'room_types').toUpperCase().split(/[\s,]+/).filter(Boolean);
    if (roomTypes.some((t) => !/^[A-Z0-9]{1,12}$/.test(t))) throw new SkiError('Room types are BookingCenter codes like K, KVIEW.');
    const endsOn = str(form, 'ends_on');
    if (endsOn && !DATE.test(endsOn)) throw new SkiError('Pick the last day it shows.');
    const title = str(form, 'title');
    if (!title) throw new SkiError('Give it a name guests will see.');
    const roomLabel = str(form, 'room_label');
    if (!roomLabel) throw new SkiError('Say which rooms, as guests will read it.');
    const roomTotalRaw = str(form, 'room_total');
    await createOffer(
      {
        source: 'manual',
        title,
        blurb: str(form, 'blurb') || null,
        promo,
        packageId,
        roomTypes,
        roomLabel,
        guestsPerRoom,
        nights,
        arrivals: [...new Set(arrivals)].sort(),
        units,
        ticketPriceCents: dollarsToCents(str(form, 'ticket_price'), 'the ticket price'),
        roomTotalCents: roomTotalRaw ? dollarsToCents(roomTotalRaw, 'the room total') : null,
        reason: str(form, 'reason') || null,
        // Shows through the end of its last day, Tahoe time (8 AM UTC the next day covers PST and PDT).
        endsAt: endsOn ? new Date(`${endsOn}T23:59:00-08:00`) : null,
      },
      editor(),
    );
  }, 'Saved as a suggestion. Publish it when MyPMS is ready.');
}

export async function publish(id: string) {
  guard();
  await run(() => publishOffer(id, editor()), 'Live on the Packages page. Its tickets are held.');
}

export async function decline(id: string) {
  guard();
  await run(() => declineOffer(id, editor()), 'Declined.');
}

export async function endNow(id: string) {
  guard();
  await run(() => endOffer(id, 'ended', editor()), 'Ended. Unsold tickets are back in stock.');
}

export async function withdraw(id: string) {
  guard();
  await run(() => endOffer(id, 'withdrawn', editor()), 'Withdrawn. Unsold tickets are back in stock.');
}

export async function booked(form: FormData) {
  guard();
  await run(async () => {
    const arrival = str(form, 'arrival');
    if (!DATE.test(arrival)) throw new SkiError('Pick the arrival date.');
    const confirmation = str(form, 'confirmation').replace(/^#/, '') || null;
    if (confirmation && !/^[A-Za-z0-9-]{1,30}$/.test(confirmation)) throw new SkiError('The confirmation is BookingCenter’s booking ID, like 10714711.');
    await markBooked(
      {
        offerId: str(form, 'offer_id'), arrival, rooms: Number(str(form, 'rooms')), guests: Number(str(form, 'guests')), confirmation,
        roomType: str(form, 'room_type'), nights: Number(str(form, 'nights')), passes: Number(str(form, 'passes')),
        entryId: str(form, 'entry_id') || undefined,
      },
      editor(),
    );
  }, 'Booked. Its tickets moved from held to booked.');
}

export async function issued(bookingId: string) {
  guard();
  await run(() => markIssued(bookingId, editor()), 'Tickets handed over.');
}

export async function cancelled(bookingId: string) {
  guard();
  await run(() => cancelBooking(bookingId, editor()), 'Cancelled. Its tickets are back in stock.');
}

export async function adjust(form: FormData) {
  guard();
  await run(() => adjustStock(str(form, 'period'), Number(str(form, 'qty')), str(form, 'note'), editor()), 'Stock adjusted.');
}

export async function move(form: FormData) {
  guard();
  await run(() => moveStock(str(form, 'from'), str(form, 'to'), Number(str(form, 'qty')), str(form, 'note'), editor()), 'Moved.');
}

export async function pause(paused: boolean) {
  guard();
  await run(() => setPaused(paused, editor()), paused ? 'Paused. Nothing new goes live; offers already up stay up until you end them.' : 'Resumed.');
}

export async function mode(m: 'suggest' | 'auto') {
  guard();
  await run(() => setMode(m, editor()), m === 'auto' ? 'Auto: the evaluator can publish within the limits.' : 'Suggest: every offer waits for a yes here.');
}

export async function display(form: FormData) {
  guard();
  const b = str(form, 'banner');
  const banner = b === 'top' || b === 'bottom' ? b : 'off';
  const home = str(form, 'home') === 'on';
  await run(() => setDisplay({ banner, home }, editor()),
    `Saved. Banner: ${banner === 'off' ? 'off' : `${banner} of the page`}. Home page card: ${home ? 'on' : 'off'}. Both show only while a deal is live.`);
}
