// A night the restaurant closes for something of our own (the staff party, Dec 2026). The notice on the
// home page hero (components/home/NightOffNotice.tsx) reads this file and nothing else. It works by the
// clock in the browser: it shows a couple of days ahead with the date, says "Tonight" on the day, flips
// from "Bar opens at 8 PM" to "The bar's open" at `barOpens`, and comes down by itself at midnight, so a
// forgotten revert does no harm. Set `date` to null to take it down early.

type NightOff = {
  /** The night in Tahoe time, YYYY-MM-DD, or null for no notice. */
  date: string | null;
  /** When the bar opens to guests, 24-hour Tahoe time. */
  barOpens: string;
  /** How many days ahead the notice starts showing (0 = the day itself only). */
  daysAhead: number;
};

export const nightOff: NightOff = {
  // Off. Last used 2026-12-15 (staff party: kitchen closed, bar open to guests at 8 PM); taken down
  // Dec 16 at management's word.
  date: null,
  barOpens: '20:00',
  daysAhead: 2,
};

export type NightOffPhase = 'off' | 'soon' | 'tonight' | 'bar-open';

const tahoeClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Whole days since 1970 for a YYYY-MM-DD date, so two dates can be subtracted. */
const dayNumber = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000;

/** Where the night is at a moment, in Tahoe time. */
export function nightOffPhase(now: Date = new Date()): NightOffPhase {
  if (!nightOff.date) return 'off';
  const part = Object.fromEntries(tahoeClock.formatToParts(now).map((p) => [p.type, p.value]));
  const today = `${part.year}-${part.month}-${part.day}`;
  const away = dayNumber(nightOff.date) - dayNumber(today);
  if (away < 0 || away > nightOff.daysAhead) return 'off';
  if (away > 0) return 'soon';
  return `${part.hour}:${part.minute}` >= nightOff.barOpens ? 'bar-open' : 'tonight';
}

/** Lets a reviewer see each phase (?nightOff=soon|tonight|bar-open|off), local and preview copies only. */
export function previewNightOff(value: string | null | undefined): NightOffPhase | null {
  const allowed = !(process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview');
  if (!allowed || !value) return null;
  return value === 'soon' || value === 'tonight' || value === 'bar-open' || value === 'off' ? value : null;
}

/** "Tuesday, Dec 15" for the night. */
export function nightOffDay() {
  const d = new Date(`${nightOff.date}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(d);
}

/** "8 PM" from "20:00"; "8:30 PM" from "20:30". */
export function barOpensLabel() {
  const [h, m] = nightOff.barOpens.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
