// Booking itself happens on BookingCenter's own pages: this builds the link that opens their results with the
// dates applied. From there the guest puts rooms in BookingCenter's cart (several at once is fine) and pays the
// deposit on their Payment step. Live prices on our pages come from lib/bookingcenter/api.ts. BookingCenter
// ignores room counts in the link, so a group picks its rooms again on their page (checked 2026-11-21).
const RESULTS_URL = 'https://book.bookingcenter.com/02/chk_availability.php';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Reformats the picker's string directly: a Date in local time can land a day off in California.
function toBookingCenterDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
}

export function bookingLinkDates(href: string) {
  const q = new URL(href).searchParams;
  const iso = (key: string) => {
    const [d, m, y] = (q.get(key) ?? '').split('-');
    return `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d}`;
  };
  return { checkIn: iso('check_in_date'), checkOut: iso('check_out_date'), roomType: q.get('room_type') ?? '', promo: cleanPromo(q.get('promo')) };
}

/** checkIn and checkOut are 'YYYY-MM-DD' from a date input. roomType pins that type at the top of the results;
 *  promo fills BookingCenter's promo code box (a deal like STAYDINE). */
export function bookingCenterUrl(opts: { checkIn: string; checkOut: string; roomType?: string; promo?: string }): string {
  const params = new URLSearchParams({
    site: 'RIVERR',
    check_in_date: toBookingCenterDate(opts.checkIn),
    check_out_date: toBookingCenterDate(opts.checkOut),
  });
  if (opts.roomType) params.set('room_type', opts.roomType);
  if (opts.promo) params.set('promo', opts.promo);
  return `${RESULTS_URL}?${params.toString()}`;
}

/** A 'YYYY-MM-DD' date moved by some days, in the same format. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The day after a 'YYYY-MM-DD' date, in the same format. */
export const nextDay = (iso: string) => addDays(iso, 1);

/** Nights between two 'YYYY-MM-DD' dates. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const at = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(checkOut) - at(checkIn)) / 86_400_000);
}

/** A promo code from a link (?promo=staydine), if it looks like one: letters and digits, up to 20. */
export function cleanPromo(raw: string | null | undefined): string {
  const v = (raw ?? '').trim();
  return /^[A-Za-z0-9]{1,20}$/.test(v) ? v.toLowerCase() : '';
}
