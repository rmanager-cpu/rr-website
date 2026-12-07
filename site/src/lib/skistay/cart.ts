import type { ReleaseSummary } from './live';

/** Use the price and the allocated plan prefix from the same stay length and room. */
export function skiCart(offer: ReleaseSummary | undefined, room: string, nights: number, guests: number, requested: number | null) {
  if (!offer) return null;
  const tier = offer.release.tiers[nights];
  const prefix = tier?.packageMap[room];
  if (!tier || !prefix) return null;

  const limit = Math.min(guests, offer.release.maxTickets, offer.release.ticketsLeft);
  if (!Number.isInteger(limit) || limit < 1) return null;
  if (requested !== null && !Number.isInteger(requested)) return null;
  const passes = requested === null ? limit : Math.max(1, Math.min(requested, limit));
  return {
    limit, passes, passPriceCents: tier.ticketPriceCents, subtotalCents: passes * tier.ticketPriceCents,
    plan: room + '-' + prefix + passes,
  };
}
