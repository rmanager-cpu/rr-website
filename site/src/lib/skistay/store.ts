import 'server-only';
import type { PoolClient } from 'pg';
import { db } from '@/lib/db/pool';
import { roomTypes } from '@/content/rooms';
import {
  addDays, balances, canPledge, packagePlan, ticketsByPeriod,
  type LedgerEntry, type Period, type PeriodBalance,
} from './policy';

// Ski & Stay data: settings, the ticket journal, offers and bookings (supabase/site_skistay.sql).
// Every change that moves tickets runs in one transaction that first locks the settings row, so two
// staff clicks (or a click and the evaluator) can't spend the same tickets twice.

export type SkiSettings = {
  season: string;
  periods: Period[];
  sellableRooms: number;
  targetShare: number;
  ticketTiersCents: number[];
  minTicketCents: number;
  unitsPerRelease: number;
  maxUnitsPerRelease: number;
  maxNewTicketsPer7Days: number;
  offerTtlHours: number;
  promo: string;
};

export type SkiState = { settings: SkiSettings; mode: 'suggest' | 'auto'; paused: boolean; updatedAt: Date };

export type OfferStatus = 'suggested' | 'live' | 'ended' | 'withdrawn' | 'declined';

export type WeeklyRelease = {
  minNights: number;
  maxNights: number;
  lastCheckout: string;
  tiers: Record<string, { ticketPriceCents: number; packageMap: Record<string, string> }>;
  maxTickets: number;
  ticketsLeft: number;
};

export type Offer = {
  id: string;
  createdAt: Date;
  status: OfferStatus;
  source: 'manual' | 'evaluator';
  title: string;
  blurb: string | null;
  promo: string;
  packageId: string | null;
  roomTypes: string[];
  roomLabel: string;
  guestsPerRoom: number;
  nights: number;
  arrivals: string[];
  units: number;
  ticketPriceCents: number;
  roomTotalCents: number | null;
  ticketsPerUnit: number;
  pledge: Record<string, number>;
  reason: string | null;
  endsAt: Date | null;
  publishedAt: Date | null;
  endedAt: Date | null;
  decidedBy: string | null;
  /** rooms booked on it that still count (booked or issued) */
  sold: number;
  release: WeeklyRelease | null;
};

export type Booking = {
  id: string;
  createdAt: Date;
  offerId: string;
  arrival: string;
  nights: number;
  guests: number;
  rooms: number;
  tickets: number;
  confirmation: string | null;
  status: 'booked' | 'issued' | 'cancelled';
  note: string | null;
};

export class SkiError extends Error {}

const ymd = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));

/** pg returns `date` columns as local-midnight Dates; read them back as the calendar date they store. */
function pgDate(d: Date | string): string {
  if (typeof d === 'string') return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type OfferRow = {
  id: string; created_at: Date; status: OfferStatus; source: 'manual' | 'evaluator'; title: string; blurb: string | null;
  promo: string; package_id: string | null; room_types: string[]; room_label: string; guests_per_room: number; nights: number;
  arrivals: (Date | string)[]; units: number; ticket_price_cents: number; room_total_cents: number | null; tickets_per_unit: number;
  pledge: Record<string, number>; reason: string | null; ends_at: Date | null; published_at: Date | null; ended_at: Date | null;
  decided_by: string | null; sold: string | number;
  min_nights: number; max_nights: number; last_checkout: Date | string; max_tickets: number;
  night_tiers?: WeeklyRelease['tiers'] | null; held: string | number;
};

function weeklyTiers(row: OfferRow): WeeklyRelease['tiers'] {
  const verified: WeeklyRelease['tiers'] = {};
  for (const [key, tier] of Object.entries(row.night_tiers ?? {})) {
    if (!/^[2-5]$/.test(key) || Number(key) < row.min_nights || Number(key) > row.max_nights ||
        !Number.isSafeInteger(tier?.ticketPriceCents) || tier.ticketPriceCents <= 0) continue;
    const packageMap = Object.fromEntries(Object.entries(tier.packageMap ?? {}).filter(([code, prefix]) =>
      roomTypes.some((room) => room.code === code) && typeof prefix === 'string' && /^[A-Z0-9]{1,18}$/.test(prefix)));
    if (Object.keys(packageMap).length) verified[key] = { ticketPriceCents: tier.ticketPriceCents, packageMap };
  }
  return verified;
}

const toOffer = (r: OfferRow): Offer => ({
  id: r.id,
  createdAt: r.created_at,
  status: r.status,
  source: r.source,
  title: r.title,
  blurb: r.blurb,
  promo: r.promo,
  packageId: r.package_id,
  roomTypes: r.room_types,
  roomLabel: r.room_label,
  guestsPerRoom: r.guests_per_room,
  nights: r.nights,
  arrivals: (r.arrivals ?? []).map(pgDate).sort(),
  units: r.units,
  ticketPriceCents: r.ticket_price_cents,
  roomTotalCents: r.room_total_cents,
  ticketsPerUnit: r.tickets_per_unit,
  pledge: r.pledge ?? {},
  reason: r.reason,
  endsAt: r.ends_at,
  publishedAt: r.published_at,
  endedAt: r.ended_at,
  decidedBy: r.decided_by,
  sold: Number(r.sold ?? 0),
  release: r.min_nights != null ? {
    minNights: r.min_nights, maxNights: r.max_nights, lastCheckout: pgDate(r.last_checkout),
    maxTickets: r.max_tickets, ticketsLeft: Math.max(0, Number(r.held)), tiers: weeklyTiers(r),
  } : null,
});

// `sold` counts rooms: one package is one room.
const OFFER_SELECT = `select o.*, (select coalesce(sum(b.rooms), 0) from site_ski_bookings b where b.offer_id = o.id and b.status <> 'cancelled') as sold,
  (select coalesce(sum(case l.kind when 'pledge' then l.qty when 'unpledge' then -l.qty when 'book' then -l.qty else 0 end), 0)
   from site_ski_ledger l where l.offer_id = o.id) as held
  from site_ski_offers o`;

async function inTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await db().connect();
  try {
    await c.query('begin');
    await c.query('select 1 from site_ski_settings where id = 1 for update');
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// ---- Reads ------------------------------------------------------------------------------------

export async function getState(c: { query: PoolClient['query'] } = db()): Promise<SkiState> {
  const { rows } = await c.query<{ settings: SkiSettings; mode: 'suggest' | 'auto'; paused: boolean; updated_at: Date }>(
    'select settings, mode, paused, updated_at from site_ski_settings where id = 1',
  );
  if (!rows[0]) throw new SkiError('Ski & Stay isn’t set up yet: run supabase/site_skistay.sql.');
  return { settings: rows[0].settings, mode: rows[0].mode, paused: rows[0].paused, updatedAt: rows[0].updated_at };
}

async function journal(c: { query: PoolClient['query'] }): Promise<LedgerEntry[]> {
  const { rows } = await c.query<LedgerEntry>('select kind, period, qty from site_ski_ledger order by id');
  return rows;
}

export async function ledgerBalances(c: { query: PoolClient['query'] } = db()): Promise<{ periods: Period[]; balances: Record<string, PeriodBalance> }> {
  const { settings } = await getState(c);
  return { periods: settings.periods, balances: balances(await journal(c), settings.periods) };
}

export type LedgerRow = { id: number; createdAt: Date; kind: string; period: string; qty: number; note: string | null; byWhom: string; offerId: string | null };

export async function recentLedger(limit = 40): Promise<LedgerRow[]> {
  const { rows } = await db().query<{ id: string; created_at: Date; kind: string; period: string; qty: number; note: string | null; by_whom: string; offer_id: string | null }>(
    'select id, created_at, kind, period, qty, note, by_whom, offer_id from site_ski_ledger order by id desc limit $1',
    [limit],
  );
  return rows.map((r) => ({ id: Number(r.id), createdAt: r.created_at, kind: r.kind, period: r.period, qty: r.qty, note: r.note, byWhom: r.by_whom, offerId: r.offer_id }));
}

export async function listOffers(statuses: OfferStatus[], limit = 50): Promise<Offer[]> {
  const { rows } = await db().query<OfferRow>(`${OFFER_SELECT} where o.status = any($1) order by o.created_at desc limit $2`, [statuses, limit]);
  return rows.map(toOffer);
}

export async function getOffer(id: string, c: { query: PoolClient['query'] } = db()): Promise<Offer | null> {
  const { rows } = await c.query<OfferRow>(`${OFFER_SELECT} where o.id = $1`, [id]);
  return rows[0] ? toOffer(rows[0]) : null;
}

export async function bookingsFor(offerId: string): Promise<Booking[]> {
  const { rows } = await db().query<{
    id: string; created_at: Date; offer_id: string; arrival: Date | string; nights: number; guests: number; rooms: number; tickets: number;
    confirmation: string | null; status: Booking['status']; note: string | null;
  }>('select * from site_ski_bookings where offer_id = $1 order by created_at', [offerId]);
  return rows.map((r) => ({
    id: r.id, createdAt: r.created_at, offerId: r.offer_id, arrival: pgDate(r.arrival), nights: r.nights, guests: r.guests,
    rooms: r.rooms, tickets: r.tickets, confirmation: r.confirmation, status: r.status, note: r.note,
  }));
}

/**
 * Offers a guest can book right now: live, not past their end time, not sold out, with at least one
 * arrival date still ahead (in Tahoe). `todayTahoe` is YYYY-MM-DD.
 */
export function bookableNow(o: Offer, todayTahoe: string, now = new Date()): { ok: boolean; arrivals: string[]; left: number } {
  const left = o.release?.ticketsLeft ?? Math.max(0, o.units - o.sold);
  const release = o.release;
  const arrivals = o.arrivals.filter((d) => d >= todayTahoe && (!release ||
    Object.keys(release.tiers).some((n) => addDays(d, Number(n)) <= release.lastCheckout)));
  const ok = o.status === 'live' && left > 0 && arrivals.length > 0 && (!o.endsAt || o.endsAt > now);
  return { ok, arrivals, left };
}

// ---- Offers -----------------------------------------------------------------------------------

export type NewOffer = {
  source: 'manual' | 'evaluator';
  title: string;
  blurb?: string | null;
  promo: string;
  packageId?: string | null;
  roomTypes: string[];
  roomLabel: string;
  guestsPerRoom: 1 | 2;
  nights: number;
  arrivals: string[];
  units: number;
  ticketPriceCents: number;
  roomTotalCents?: number | null;
  reason?: string | null;
  endsAt?: Date | null;
};

/** The most tickets an offer could need from each period, across all its arrival dates. */
export function offerPledge(o: { guestsPerRoom: number; nights: number; arrivals: string[]; units: number }, periods: Period[]): Record<string, number> {
  const worst: Record<string, number> = {};
  for (const arrival of o.arrivals) {
    const plan = packagePlan({ checkIn: arrival, checkOut: addDays(arrival, o.nights), roomGuests: [o.guestsPerRoom] });
    for (const [p, n] of Object.entries(ticketsByPeriod(plan, periods))) worst[p] = Math.max(worst[p] ?? 0, n * o.units);
  }
  return worst;
}

function checkNewOffer(o: NewOffer, settings: SkiSettings) {
  if (!o.arrivals.length) throw new SkiError('Pick at least one arrival date.');
  if (o.ticketPriceCents < settings.minTicketCents) throw new SkiError(`Tickets can’t go below the floor of $${settings.minTicketCents / 100}.`);
  if (o.units < 1 || o.units > 20) throw new SkiError('Sell between 1 and 20 packages.');
  // Throws on a broken stay (one night, three in a room) or a ski date outside every period.
  offerPledge(o, settings.periods);
}

export async function createOffer(o: NewOffer, by = 'management'): Promise<string> {
  const { settings } = await getState();
  checkNewOffer(o, settings);
  const ticketsPerUnit = (o.nights - 1) * o.guestsPerRoom;
  const { rows } = await db().query<{ id: string }>(
    `insert into site_ski_offers (source, title, blurb, promo, package_id, room_types, room_label, guests_per_room, nights, arrivals,
       units, ticket_price_cents, room_total_cents, tickets_per_unit, reason, ends_at, decided_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date[],$11,$12,$13,$14,$15,$16,$17) returning id`,
    [o.source, o.title, o.blurb ?? null, o.promo, o.packageId ?? null, o.roomTypes, o.roomLabel, o.guestsPerRoom, o.nights, o.arrivals,
      o.units, o.ticketPriceCents, o.roomTotalCents ?? null, ticketsPerUnit, o.reason ?? null, o.endsAt ?? null, o.source === 'manual' ? by : null],
  );
  return rows[0].id;
}

/** Puts an offer on the site: pledges its tickets (every period must cover its own share) and marks it live. */
export async function publishOffer(id: string, by = 'management'): Promise<void> {
  await inTx(async (c) => {
    const o = await getOffer(id, c);
    if (!o) throw new SkiError('That offer is gone.');
    if (o.status !== 'suggested') throw new SkiError(`It’s already ${o.status}.`);
    const { settings, paused } = await getState(c);
    if (paused) throw new SkiError('Ski & Stay is paused. Resume it first.');
    const need = offerPledge(o, settings.periods);
    const check = canPledge(need, balances(await journal(c), settings.periods));
    if (!check.ok) throw new SkiError(`Not enough tickets left in ${check.short.join(', ')}.`);
    for (const [period, qty] of Object.entries(need)) {
      await c.query(
        `insert into site_ski_ledger (kind, period, qty, offer_id, note, by_whom, key) values ('pledge', $1, $2, $3, $4, $5, $6)`,
        [period, qty, id, `Held for "${o.title}"`, by, `pledge-${id}-${period}`],
      );
    }
    await c.query(`update site_ski_offers set status = 'live', pledge = $2, published_at = now(), decided_by = $3 where id = $1`, [id, need, by]);
  });
}

/** Declines a suggestion. Nothing was pledged, so nothing moves. */
export async function declineOffer(id: string, by = 'management'): Promise<void> {
  const { rowCount } = await db().query(`update site_ski_offers set status = 'declined', ended_at = now(), decided_by = $2 where id = $1 and status = 'suggested'`, [id, by]);
  if (!rowCount) throw new SkiError('Only a suggestion can be declined.');
}

/** What an offer still holds per period: its pledge, less what its bookings took. */
async function stillHeld(c: PoolClient, offerId: string): Promise<Record<string, number>> {
  const { rows } = await c.query<{ period: string; held: string }>(
    `select period, sum(case kind when 'pledge' then qty when 'unpledge' then -qty when 'book' then -qty else 0 end) as held
     from site_ski_ledger where offer_id = $1 group by period`,
    [offerId],
  );
  return Object.fromEntries(rows.map((r) => [r.period, Number(r.held)]));
}

/** Takes a live offer off the site and gives back the tickets it didn't sell. Bookings already made stand. */
export async function endOffer(id: string, how: 'ended' | 'withdrawn', by = 'management'): Promise<void> {
  await inTx(async (c) => {
    const o = await getOffer(id, c);
    if (!o) throw new SkiError('That offer is gone.');
    if (o.status !== 'live') throw new SkiError(`It’s ${o.status}, not live.`);
    await releaseHeld(c, o, how === 'ended' ? 'Offer ended' : 'Offer withdrawn', by);
    await c.query(`update site_ski_offers set status = $2, ended_at = now(), decided_by = $3 where id = $1`, [id, how, by]);
  });
}

async function releaseHeld(c: PoolClient, o: Offer, why: string, by: string) {
  const held = await stillHeld(c, o.id);
  const stamp = Date.now();
  for (const [period, qty] of Object.entries(held)) {
    if (qty <= 0) continue;
    await c.query(
      `insert into site_ski_ledger (kind, period, qty, offer_id, note, by_whom, key) values ('unpledge', $1, $2, $3, $4, $5, $6)`,
      [period, qty, o.id, `${why}: "${o.title}"`, by, `unpledge-${o.id}-${period}-${stamp}`],
    );
  }
}

/** Ends live offers whose time is up or whose last arrival date has passed. Returns how many it ended. */
export async function expireOffers(todayTahoe: string): Promise<number> {
  const live = await listOffers(['live']);
  let n = 0;
  for (const o of live) {
    const { left } = bookableNow(o, todayTahoe);
    const timeUp = o.endsAt !== null && o.endsAt <= new Date();
    if (timeUp || !o.arrivals.some((d) => d >= todayTahoe) || (!o.release && left === 0)) {
      try {
        await endOffer(o.id, 'ended', 'automatic');
        n++;
      } catch {
        /* someone else ended it first */
      }
    }
  }
  return n;
}

// ---- Bookings ---------------------------------------------------------------------------------

export type NewBooking = {
  offerId: string; arrival: string; rooms: number; guests: number; confirmation?: string | null; note?: string | null;
  roomType?: string; nights?: number; passes?: number; entryId?: string;
};

function bookingSelection(b: NewBooking, o: Offer, periods: Period[]) {
  if (o.release) {
    const { minNights, maxNights, lastCheckout, tiers, maxTickets } = o.release;
    const nights = b.nights ?? 0;
    if (!Number.isInteger(nights) || nights < minNights || nights > maxNights || addDays(b.arrival, nights) > lastCheckout) {
      throw new SkiError('The stay must fit inside this release.');
    }
    const tier = tiers[nights];
    if (!tier) throw new SkiError('This stay length has no verified package.');
    const room = roomTypes.find((r) => r.code === b.roomType && Object.hasOwn(tier.packageMap, r.code));
    if (!room || b.rooms !== 1) throw new SkiError('Choose a room verified for this stay length.');
    if (!Number.isInteger(b.guests) || b.guests < 1 || b.guests > room.sleeps) throw new SkiError(`This room sleeps up to ${room.sleeps}.`);
    // One ticket is one skier for one day, so a stay can use up to guests × ski days (nights minus one).
    const tickets = b.passes ?? 0;
    const cap = Math.min(b.guests * (nights - 1), maxTickets);
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > cap) throw new SkiError(`Enter the actual lift ticket count, between 1 and ${cap}.`);
    // Each weekly release is funded from one seasonal pile, identified by its pledge.
    const piles = Object.keys(o.pledge);
    if (piles.length !== 1) throw new SkiError('This weekly release needs one ticket pile.');
    return { nights, tickets, need: { [piles[0]]: tickets } };
  }
  if (b.rooms < 1 || b.rooms > o.units - o.sold) throw new SkiError(`This offer has ${Math.max(0, o.units - o.sold)} left.`);
  if (b.guests < b.rooms || b.guests > b.rooms * 2) throw new SkiError('One or two guests per room.');
  const roomGuests = Array.from({ length: b.rooms }, (_, i) => (i < b.guests - b.rooms ? 2 : 1));
  const plan = packagePlan({ checkIn: b.arrival, checkOut: addDays(b.arrival, o.nights), roomGuests });
  return { nights: o.nights, tickets: plan.tickets, need: ticketsByPeriod(plan, periods) };
}

/** Records a package a guest booked: its tickets move from the offer's hold to booked. */
export async function markBooked(b: NewBooking, by = 'management'): Promise<string> {
  return inTx(async (c) => {
    const o = await getOffer(b.offerId, c);
    if (!o) throw new SkiError('That offer is gone.');
    if (o.status !== 'live' && o.status !== 'ended') throw new SkiError('Only a live (or just-ended) offer takes bookings.');
    if (!o.arrivals.includes(b.arrival)) throw new SkiError('That arrival date isn’t on this offer.');
    if (!Number.isInteger(b.rooms) || !Number.isInteger(b.guests)) throw new SkiError('Enter whole numbers for guests and rooms.');
    const settings = (await getState(c)).settings;
    const { nights, tickets, need } = bookingSelection(b, o, settings.periods);
    if (o.release && (b.confirmation || b.entryId)) {
      const prior = await c.query<{ id: string; matches: boolean }>(
        `select id, (offer_id = $2 and arrival = $3 and nights = $4 and guests = $5 and room_type = $6
          and tickets = $7 and confirmation is not distinct from $1 and status <> 'cancelled') as matches
          from site_ski_bookings where confirmation = $1 or id = $8`,
        [b.confirmation || null, o.id, b.arrival, nights, b.guests, b.roomType, tickets, b.entryId || null],
      );
      if (prior.rows.length === 1 && prior.rows[0].matches) return prior.rows[0].id;
      if (prior.rows.length) throw new SkiError('That booking ID is already on a different booking.');
    }
    const held = await stillHeld(c, o.id);
    const bal = balances(await journal(c), settings.periods);
    // Tickets come out of the offer's hold first, then free stock (a booking can be bigger than one unit).
    const extra: Record<string, number> = {};
    for (const [p, n] of Object.entries(need)) if (n > (held[p] ?? 0)) extra[p] = n - Math.max(0, held[p] ?? 0);
    if (o.release && o.status === 'live' && Object.keys(extra).length) {
      throw new SkiError(`This release has ${o.release.ticketsLeft} tickets left. Reconcile its budget first.`);
    }
    if (o.release && o.status === 'ended') {
      const { rows } = await c.query<{ used: string }>(
        "select coalesce(sum(tickets), 0) as used from site_ski_bookings where offer_id = $1 and status <> 'cancelled'", [o.id],
      );
      const budget = Object.values(o.pledge).reduce((total, qty) => total + qty, 0);
      if (Number(rows[0].used) + tickets > budget) throw new SkiError('This booking exceeds the ended release’s ticket budget. Reconcile its bookings first.');
    }
    const check = canPledge(extra, bal);
    if (!check.ok) throw new SkiError(`Not enough tickets in ${check.short.join(', ')} for this booking.`);

    const { rows } = await c.query<{ id: string }>(
      `insert into site_ski_bookings (offer_id, arrival, nights, guests, rooms, tickets, confirmation, by_whom, note, id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10, gen_random_uuid())) returning id`,
      [o.id, b.arrival, nights, b.guests, b.rooms, tickets, b.confirmation || null, by, b.note ?? null, o.release ? b.entryId ?? null : null],
    );
    const bookingId = rows[0].id;
    if (o.release) await c.query('update site_ski_bookings set room_type = $2 where id = $1', [bookingId, b.roomType]);
    for (const [period, qty] of Object.entries(need)) {
      if (extra[period]) {
        await c.query(
          `insert into site_ski_ledger (kind, period, qty, offer_id, booking_id, note, by_whom, key) values ('pledge', $1, $2, $3, $4, $5, $6, $7)`,
          [period, extra[period], o.id, bookingId, 'Extra hold for a larger booking', by, `pledge-${bookingId}-${period}`],
        );
      }
      await c.query(
        `insert into site_ski_ledger (kind, period, qty, offer_id, booking_id, note, by_whom, key) values ('book', $1, $2, $3, $4, $5, $6, $7)`,
        [period, qty, o.id, bookingId, `Booked ${ymd(b.arrival)}${b.confirmation ? ` (#${b.confirmation})` : ''}`, by, `book-${bookingId}-${period}`],
      );
    }
    return bookingId;
  });
}

async function bookingTickets(c: PoolClient, bookingId: string): Promise<Record<string, number>> {
  const { rows } = await c.query<{ period: string; qty: string }>(
    `select period, sum(qty) as qty from site_ski_ledger where booking_id = $1 and kind = 'book' group by period`,
    [bookingId],
  );
  return Object.fromEntries(rows.map((r) => [r.period, Number(r.qty)]));
}

/** The desk handed the printed tickets over. Issued tickets are spent for good. */
export async function markIssued(bookingId: string, by = 'management'): Promise<void> {
  await inTx(async (c) => {
    const { rows } = await c.query<{ status: string; offer_id: string }>('select status, offer_id from site_ski_bookings where id = $1', [bookingId]);
    if (!rows[0]) throw new SkiError('That booking is gone.');
    if (rows[0].status !== 'booked') throw new SkiError(`It’s already ${rows[0].status}.`);
    for (const [period, qty] of Object.entries(await bookingTickets(c, bookingId))) {
      await c.query(
        `insert into site_ski_ledger (kind, period, qty, offer_id, booking_id, note, by_whom, key) values ('issue', $1, $2, $3, $4, 'Tickets handed over', $5, $6)`,
        [period, qty, rows[0].offer_id, bookingId, by, `issue-${bookingId}-${period}`],
      );
    }
    await c.query(`update site_ski_bookings set status = 'issued' where id = $1`, [bookingId]);
  });
}

/** A cancellation returns the tickets to a still-live weekly release, otherwise to free stock. */
export async function cancelBooking(bookingId: string, by = 'management'): Promise<void> {
  await inTx(async (c) => {
    const { rows } = await c.query<{ status: string; offer_id: string }>('select status, offer_id from site_ski_bookings where id = $1', [bookingId]);
    if (!rows[0]) throw new SkiError('That booking is gone.');
    if (rows[0].status === 'issued') throw new SkiError('Those tickets were handed over, so they stay spent. Use an adjustment if they came back unused.');
    if (rows[0].status !== 'booked') throw new SkiError(`It’s already ${rows[0].status}.`);
    const offer = await getOffer(rows[0].offer_id, c);
    for (const [period, qty] of Object.entries(await bookingTickets(c, bookingId))) {
      await c.query(
        `insert into site_ski_ledger (kind, period, qty, offer_id, booking_id, note, by_whom, key) values ('unbook', $1, $2, $3, $4, 'Booking cancelled', $5, $6)`,
        [period, qty, rows[0].offer_id, bookingId, by, `unbook-${bookingId}-${period}`],
      );
      if (offer?.release && offer.status === 'live') {
        await c.query(
          `insert into site_ski_ledger (kind, period, qty, offer_id, booking_id, note, by_whom, key)
           values ('pledge', $1, $2, $3, $4, 'Returned to the live weekly release', $5, $6)`,
          [period, qty, offer.id, bookingId, by, `return-${bookingId}-${period}`],
        );
      }
    }
    await c.query(`update site_ski_bookings set status = 'cancelled' where id = $1`, [bookingId]);
  });
}

// ---- Stock ------------------------------------------------------------------------------------

/** Management adds or removes tickets in a period (a count fix, a walk-in sale). */
export async function adjustStock(period: string, qty: number, note: string, by = 'management'): Promise<void> {
  if (!Number.isInteger(qty) || qty === 0) throw new SkiError('Enter a whole number, plus or minus.');
  if (!note.trim()) throw new SkiError('Say why, for the record.');
  await inTx(async (c) => {
    const { settings } = await getState(c);
    if (!settings.periods.some((p) => p.id === period)) throw new SkiError('Unknown period.');
    if (qty < 0) {
      const bal = balances(await journal(c), settings.periods);
      if ((bal[period]?.free ?? 0) + qty < 0) throw new SkiError('That would take free stock below zero.');
    }
    await c.query(`insert into site_ski_ledger (kind, period, qty, note, by_whom) values ('adjust', $1, $2, $3, $4)`, [period, qty, note.trim(), by]);
  });
}

/** Moves free budget from one period to another. Tickets already promised stay where they are. */
export async function moveStock(from: string, to: string, qty: number, note: string, by = 'management'): Promise<void> {
  if (!Number.isInteger(qty) || qty <= 0) throw new SkiError('Move a whole number of tickets.');
  if (from === to) throw new SkiError('Pick two different periods.');
  await inTx(async (c) => {
    const { settings } = await getState(c);
    if (![from, to].every((id) => settings.periods.some((p) => p.id === id))) throw new SkiError('Unknown period.');
    const bal = balances(await journal(c), settings.periods);
    if ((bal[from]?.free ?? 0) < qty) throw new SkiError(`Only ${bal[from]?.free ?? 0} free in that period.`);
    const why = note.trim() || 'Moved between periods';
    await c.query(`insert into site_ski_ledger (kind, period, qty, note, by_whom) values ('move', $1, $2, $3, $4)`, [from, -qty, why, by]);
    await c.query(`insert into site_ski_ledger (kind, period, qty, note, by_whom) values ('move', $1, $2, $3, $4)`, [to, qty, why, by]);
  });
}

export async function setPaused(paused: boolean, by = 'management'): Promise<void> {
  await db().query('update site_ski_settings set paused = $1, updated_at = now(), updated_by = $2 where id = 1', [paused, by]);
}

/** Where the public deal banner and home card show (settings.display); merged into the settings JSON. */
export async function setDisplay(display: { banner: 'top' | 'bottom' | 'off'; home: boolean }, by = 'management'): Promise<void> {
  await db().query(
    `update site_ski_settings set settings = jsonb_set(settings, '{display}', $1::jsonb, true), updated_at = now(), updated_by = $2 where id = 1`,
    [JSON.stringify(display), by],
  );
}

export async function setMode(mode: 'suggest' | 'auto', by = 'management'): Promise<void> {
  await db().query('update site_ski_settings set mode = $1, updated_at = now(), updated_by = $2 where id = 1', [mode, by]);
}

// ---- Evaluator runs ---------------------------------------------------------------------------

export type DecisionRow = { id: string; createdAt: Date; action: string; model: string | null; note: string };

/** The evaluator's last runs, newest first, with the one line that explains each. */
export async function recentDecisions(limit = 10): Promise<DecisionRow[]> {
  const { rows } = await db().query<{ id: string; created_at: Date; action: string; model: string | null; input: { why?: string } | null; output: { reason?: string; why?: string } | null; error: string | null }>(
    `select id, created_at, action, model, input, output, error from site_ski_decisions order by created_at desc limit $1`, [limit],
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    action: r.action,
    model: r.model,
    note: r.error ?? r.output?.reason ?? r.output?.why ?? r.input?.why ?? '',
  }));
}

// ---- Set up yet? ------------------------------------------------------------------------------

let tablesSeen = false;
/** True once supabase/site_skistay.sql has been run. Until then every Ski & Stay feature stays quietly off. */
export async function skiTablesReady(): Promise<boolean> {
  if (tablesSeen) return true;
  try {
    const { rows } = await db().query<{ t: string | null }>(`select to_regclass('public.site_ski_settings')::text as t`);
    tablesSeen = Boolean(rows[0]?.t);
  } catch {
    return false;
  }
  return tablesSeen;
}
