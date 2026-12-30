// Where a visitor came from, worked out from the address they landed on: a Google ad adds gclid (or gbraid/wbraid on
// iPhones), and our own email, posts and flyer carry utm_source. Pure, so tests/ads-arrival.test.mjs runs it directly.
// Only the label is kept, never Google's click ID.

export const ARRIVALS = ['Google ad', 'Email', 'Instagram', 'Facebook', 'Flyer'] as const;
export type Arrival = (typeof ARRIVALS)[number];

const BY_SOURCE: Record<string, Arrival> = { email: 'Email', instagram: 'Instagram', facebook: 'Facebook', flyer: 'Flyer' };

export function arrivalFrom(search: string): Arrival | null {
  const q = new URLSearchParams(search);
  if (['gclid', 'gbraid', 'wbraid'].some((k) => q.get(k))) return 'Google ad';
  const source = (q.get('utm_source') ?? '').toLowerCase();
  return Object.hasOwn(BY_SOURCE, source) ? BY_SOURCE[source] : null;
}

export const isArrival = (v: unknown): v is Arrival => ARRIVALS.includes(v as Arrival);

/** How long a visit counts as coming from that place: people look, then book days later. */
export const ARRIVAL_DAYS = 30;

/** The label saved in the browser, or null once it's too old or unreadable. */
export function savedArrival(raw: string | null, nowMs: number): Arrival | null {
  try {
    const v = JSON.parse(raw ?? 'null') as { from?: unknown; at?: unknown } | null;
    if (!v || !isArrival(v.from) || typeof v.at !== 'number') return null;
    const age = nowMs - v.at;
    return age >= 0 && age < ARRIVAL_DAYS * 86_400_000 ? v.from : null;
  } catch {
    return null;
  }
}
