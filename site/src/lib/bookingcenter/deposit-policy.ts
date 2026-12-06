// The deposit's refund rule, worked out for the guest's own dates. BookingCenter's Payment page only quotes the
// general rule ("non-refundable within 7 days of arrival during peak seasons, and within 3 days during the
// off-season"), so the guest is left to work out which season they're in. This does it for them.
//
// The season is the season of the ARRIVAL date. Dates are 'YYYY-MM-DD' calendar days in Tahoe; no clocks or
// time zones are involved. A date outside the table below gets no answer (`known: false`), and the page falls
// back to BookingCenter's own policy text. Add the next season here before its dates go on sale.
//
// Confirmed by management (Dec 5, 2026): the last refundable day is 8 days out in peak season (4 off-season),
// and holidays (Christmas, Presidents' week and the like) follow the peak rule, with no separate holiday terms.

export type Season = 'peak' | 'off';

/** Seasons as the lodge publishes them. `to` is the last night of the season. */
export const SEASONS: readonly { name: string; season: Season; from: string; to: string }[] = [
  { name: 'Summer 2026', season: 'peak', from: '2026-06-05', to: '2026-09-19' },
  { name: 'Fall 2026', season: 'off', from: '2026-09-20', to: '2026-12-10' },
  { name: 'Winter 2026/27', season: 'peak', from: '2026-12-11', to: '2027-04-10' },
  { name: 'Spring 2027', season: 'off', from: '2027-04-11', to: '2027-06-03' },
];

/** Days before arrival inside which the deposit stops being refundable. */
export const NOTICE_DAYS: Record<Season, number> = { peak: 7, off: 3 };

const DAY_MS = 86_400_000;
const dayOf = (s: string): number | null => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(at).toISOString().slice(0, 10) === s ? at : null;
};
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The season a night falls in, or null when the table doesn't cover it. */
export function seasonOn(date: string): { name: string; season: Season } | null {
  if (dayOf(date) === null) return null;
  const s = SEASONS.find((x) => x.from <= date && date <= x.to);
  return s ? { name: s.name, season: s.season } : null;
}

export type DepositTerms =
  | {
      known: true;
      season: Season;
      seasonName: string;
      noticeDays: number;
      /** The last day a cancellation still gets the deposit back. */
      refundBy: string;
      /** Whether, booking today, there's still time to cancel for a refund. */
      refundableNow: boolean;
    }
  | { known: false };

/**
 * The refund terms for a stay arriving `checkIn`, booked on `today`. "Non-refundable within 7 days of arrival"
 * means a cancellation 7 days out or closer keeps the deposit, so the last refundable day is 8 days out (4 in
 * the off-season).
 */
export function depositTerms(checkIn: string, today: string): DepositTerms {
  const arrive = dayOf(checkIn);
  const now = dayOf(today);
  const s = seasonOn(checkIn);
  if (arrive === null || now === null || !s) return { known: false };
  const noticeDays = NOTICE_DAYS[s.season];
  const refundBy = isoOf(arrive - (noticeDays + 1) * DAY_MS);
  return { known: true, season: s.season, seasonName: s.name, noticeDays, refundBy, refundableNow: today <= refundBy };
}

/**
 * The deposit the lodge actually charges: one night plus tax. BookingCenter quotes the deposit BEFORE tax (its
 * Payment page says "Rooms Deposit $200.00" for a $200 night), and the desk adds the tax when it charges the card
 * (management, Dec 5, 2026). The tax rate is the room's own, read from its before- and after-tax totals.
 */
export function depositWithTax(depositBeforeTax: number, stayBeforeTax: number, stayAfterTax: number): number {
  if (stayBeforeTax <= 0) return depositBeforeTax;
  return Math.round(depositBeforeTax * (stayAfterTax / stayBeforeTax) * 100) / 100;
}

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** One plain line for the guest, or null when the dates aren't covered (show BookingCenter's text instead). */
export function depositLine(t: DepositTerms): string | null {
  if (!t.known) return null;
  const season = t.season === 'peak' ? 'Peak season' : 'Off-season';
  return t.refundableNow
    ? `${season}: cancel by ${shortDate(t.refundBy)} and your deposit comes back.`
    : `${season}: you arrive within ${t.noticeDays} days, so the deposit is non-refundable.`;
}
