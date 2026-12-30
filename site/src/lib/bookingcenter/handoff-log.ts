import { isArrival } from '@/lib/ads/arrival';

export type HandoffDetails = {
  source: 'rack' | 'rooms' | 'group' | 'dates' | 'short-stay';
  releaseId?: string;
  guests?: number;
  guestsPerRoom?: number;
  requestedRooms?: number;
  tickets?: number;
  passes?: number;
  skiDays?: number;
  dogs?: number;
  ticketPrice?: number;
  roomBeforeTax?: number;
  roomAfterTax?: number;
  deposit?: number;
  total?: number;
};

const record = (v: unknown): Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const count = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const roomCode = (v: unknown): v is string => typeof v === 'string' && /^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{1,12}$/.test(v);
// Release package prefixes can have 18 characters, followed by a one- or two-digit quantity.
const rateId = (v: string) => /^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{1,20}$/.test(v);
const validDate = (v: unknown): v is string => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/** Only typed booking choices can enter the submission log. Never store the URL, promo text or checkout fields. */
export function handoffFields(input: unknown): Record<string, unknown> | null {
  const event = record(input);
  if (!validDate(event.checkIn) || !validDate(event.checkOut) || event.checkIn >= event.checkOut) return null;
  const details = record(event.details);
  const fields: Record<string, unknown> = {
    'Check-in': event.checkIn, 'Check-out': event.checkOut, Nights: (Date.parse(event.checkOut) - Date.parse(event.checkIn)) / 86_400_000,
    Destination: event.cart === true ? 'Cart requested' : 'Room selection',
    'Promo applied': event.promoApplied === true ? 'Yes' : 'No',
  };
  if (isArrival(event.from)) fields['Came from'] = event.from;
  if (roomCode(event.roomType)) fields.Room = event.roomType;
  if (typeof details.source === 'string' && ['rack', 'rooms', 'group', 'dates', 'short-stay'].includes(details.source)) fields.Source = details.source;
  if (typeof details.releaseId === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(details.releaseId)) fields.Release = details.releaseId;
  if (count(details.guests, 1, 76)) fields.Guests = details.guests;
  if (count(details.guestsPerRoom, 1, 4)) fields['Guests per room'] = details.guestsPerRoom;
  if (count(details.requestedRooms, 1, 19)) fields['Rooms requested'] = details.requestedRooms;
  const passQuote = count(details.passes, 0, 4);
  if (passQuote) {
    fields.Passes = details.passes;
    if (count(details.skiDays, 0, 4)) fields['Ski days'] = details.skiDays;
  } else if (count(details.tickets, 0, 16)) {
    fields['Lift tickets'] = details.tickets;
    if (count(details.skiDays, 1, 4)) fields['Ski days'] = details.skiDays;
  }
  if (count(details.dogs, 0, 2)) fields.Dogs = details.dogs;
  if (Array.isArray(event.lines)) {
    const lines: string[] = [];
    for (const entry of event.lines.slice(0, 19)) {
      const line = record(entry);
      if (typeof line.plan !== 'string') continue;
      const parts = line.plan.split('-');
      if (parts.length === 2 && roomCode(parts[0]) && rateId(parts[1]) && count(line.rooms, 1, 19) && count(line.adults, 1, 76)) {
        lines.push(`${line.plan} · ${line.rooms} room(s) · ${line.adults} guest(s)`);
      }
    }
    if (lines.length) fields['Selected plans'] = lines.join('\n');
  }
  const prices = { ticketPrice: passQuote ? 'Per pass' : 'Per ticket', roomBeforeTax: 'Room before tax', roomAfterTax: 'Room with tax', deposit: 'Quoted deposit', total: 'Quoted total' };
  for (const [key, label] of Object.entries(prices)) {
    const v = details[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1_000_000) fields[label] = '$' + v.toFixed(2);
  }
  return fields;
}
