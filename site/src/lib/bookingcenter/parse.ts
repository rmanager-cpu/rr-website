// Reads BookingCenter's availability answer (OTA_HotelAvailRS). Pure: no network, no settings, so it can be
// tested on its own (tests/bookingcenter-parse.test.mjs) and shared by the guest pages and the staff check.
//
// What production sends (seen 2026-11-21):
// - An open room type: NumberOfUnits = rooms of that type left for the WHOLE stay, NumberOfGuests = how many it
//   sleeps, and Base AmountBeforeTax / AmountAfterTax = the total for the whole stay (not a nightly rate).
//   GuaranteePayment's AmountPercent Amount is the deposit (one night, before tax).
// - A room type closed for these dates: NumberOfUnits="0", IsAvailable="N", no price, and usually a
//   RateRestriction saying why ("Minimum Stay is 3 Nights").
// - A sold-out room type: left out of the answer altogether.
// - One room type can come back once per rate plan (the ADA room has two); each type keeps its lowest price.

export type OpenRoom = {
  code: string;
  name: string;
  /** rate plan code, as BookingCenter's own booking page names it (KDVIEW-K) */
  plan: string;
  unitsLeft: number;
  sleeps: number;
  /** totals for the whole stay */
  beforeTax: number;
  afterTax: number;
  /** the deposit BookingCenter takes at booking, before tax; null when it doesn't say */
  deposit: number | null;
  policy: string | null;
};

export type ClosedRoom = { code: string; name: string; reason: string };

export type Availability = {
  rooms: OpenRoom[];
  closed: ClosedRoom[];
  /** the smallest minimum stay among the closed rooms, when a minimum is what closed them */
  minNights: number | null;
};

export const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

const blocks = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`, 'g')) ?? [];
const attr = (xml: string, tag: string, name: string) => xml.match(new RegExp(`<${tag}\\b[^>]*?\\b${name}="([^"]*)"`))?.[1] ?? '';
const textIn = (xml: string, tag: string) => {
  const inner = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1];
  return inner === undefined ? '' : decode(inner.replace(/<(?!!\[CDATA\[)[^>]*>/g, ''));
};
/** A number BookingCenter sent. Totals of $1,000 or more come with a comma ("1,068.75"). */
const amount = (s: string) => {
  const plain = s.trim().replace(/,(?=\d{3}(?:\D|$))/g, '');
  const n = Number(plain);
  return plain !== '' && Number.isFinite(n) ? n : null;
};

/** The nights in a minimum-stay note ("Minimum Stay is 2 Nights"), else null. */
export function minStayNights(note: string): number | null {
  const m = note.match(/minimum\s+stay\s+(?:is\s+)?(\d+)/i);
  return m ? Number(m[1]) : null;
}

export class BookingCenterError extends Error {}

export function parseAvailability(xml: string): Availability {
  const error = attr(xml, 'Error', 'ShortText');
  if (error) {
    // Nothing open is an answer, not a failure. Anything else (a bad key, say) is a failure.
    if (/no\s+(rooms?\s+)?availab/i.test(error)) return { rooms: [], closed: [], minNights: null };
    throw new BookingCenterError(`BookingCenter availability: ${error}`);
  }
  if (!xml.includes('OTA_HotelAvailRS')) throw new BookingCenterError('BookingCenter availability: unreadable reply');

  const open = new Map<string, OpenRoom>();
  const closed = new Map<string, ClosedRoom>();
  for (const stay of blocks(xml, 'RoomStay')) {
    const code = attr(stay, 'RoomType', 'RoomTypeCode');
    if (!code) continue;
    const name = textIn(stay, 'RoomTypeName') || code;
    const unitsLeft = amount(attr(stay, 'RoomType', 'NumberOfUnits')) ?? 0;
    const beforeTax = amount(attr(stay, 'Base', 'AmountBeforeTax'));
    const afterTax = amount(attr(stay, 'Base', 'AmountAfterTax'));
    const isAvailable = attr(stay, 'RatePlan', 'IsAvailable') !== 'N';
    if (!isAvailable || unitsLeft <= 0 || beforeTax === null || afterTax === null) {
      const reason = textIn(stay, 'RateRestriction');
      if (!closed.has(code)) closed.set(code, { code, name, reason });
      else if (reason && !closed.get(code)!.reason) closed.get(code)!.reason = reason;
      continue;
    }
    const payment = stay.match(/<GuaranteePayment\b[\s\S]*?<\/GuaranteePayment>/)?.[0] ?? '';
    const room: OpenRoom = {
      code,
      name,
      plan: attr(stay, 'RatePlan', 'RatePlanCode'),
      unitsLeft,
      sleeps: amount(attr(stay, 'RoomType', 'NumberOfGuests')) ?? 0,
      beforeTax,
      afterTax,
      deposit: amount(attr(payment, 'AmountPercent', 'Amount')),
      policy: textIn(stay.match(/<GuaranteeDescription\b[\s\S]*?<\/GuaranteeDescription>/)?.[0] ?? '', 'Text') || null,
    };
    const had = open.get(code);
    if (!had || room.afterTax < had.afterTax) open.set(code, { ...room, unitsLeft: Math.max(room.unitsLeft, had?.unitsLeft ?? 0) });
    else had.unitsLeft = Math.max(had.unitsLeft, room.unitsLeft);
  }

  const shut = [...closed.values()].filter((c) => !open.has(c.code));
  const mins = shut.map((c) => minStayNights(c.reason)).filter((n): n is number => n !== null);
  return {
    rooms: [...open.values()].sort((a, b) => a.afterTax - b.afterTax),
    closed: shut,
    minNights: mins.length ? Math.min(...mins) : null,
  };
}
