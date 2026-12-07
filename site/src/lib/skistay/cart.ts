import type { ReleaseSummary } from './live';

// One lift ticket is one skier for one day (Alex, Dec 6 2026). Ski days are the nights minus one: a 4-night stay
// (in Monday, out Friday) skis Tuesday, Wednesday and Thursday, so one guest needs 3 tickets and two guests need 6.
// The MyPMS packages are named by ticket count: SKIT6 is the room plus 6 tickets, priced at the ticket price × 6.
// So the plan is <room>-<prefix><tickets>, and the price shown is per ticket.

/** Use the price and the allocated plan prefix from the same stay length and room. `requested` is a ticket count. */
export function skiCart(offer: ReleaseSummary | undefined, room: string, nights: number, guests: number, requested: number | null) {
  if (!offer) return null;
  const tier = offer.release.tiers[nights];
  const prefix = tier?.packageMap[room];
  if (!tier || !prefix) return null;

  const skiDays = nights - 1;
  const full = guests * skiDays;
  const limit = Math.min(full, offer.release.maxTickets, offer.release.ticketsLeft);
  if (!Number.isInteger(limit) || limit < 1) return null;
  if (requested !== null && !Number.isInteger(requested)) return null;
  const tickets = requested === null ? limit : Math.max(1, Math.min(requested, limit));
  return {
    limit, full, tickets, skiDays, ticketPriceCents: tier.ticketPriceCents, subtotalCents: tickets * tier.ticketPriceCents,
    plan: room + '-' + prefix + tickets,
  };
}
