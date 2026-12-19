'use client';

import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import { bookingCenterUrl } from '@/lib/bookingcenter';

type Props = { night: string; checkOut: string; roomType: string; plan: string; adults: number; afterTax: number; deposit: number | null; label: string };

/** A short stay's Book button: BookingCenter's Payment step with that room's short-stay plan in the cart, the same
 *  handoff the Rooms page and the ski rack use. If the cart post doesn't take, the guest is on BookingCenter's
 *  Select Room step for that night, which lists the short-stay rate. */
export function ShortStayBook({ night, checkOut, roomType, plan, adults, afterTax, deposit, label }: Props) {
  const details = { source: 'short-stay' as const, guests: adults, roomAfterTax: afterTax, deposit: deposit ?? undefined };
  const lines = [{ plan, rooms: 1, adults }];
  return (
    <BookingCenterLink
      className="btn btn--sm"
      href={bookingCenterUrl({ checkIn: night, checkOut, roomType })}
      details={details}
      lines={lines}
      onClick={(e) => {
        e.preventDefault();
        bookOnBookingCenter({ checkIn: night, checkOut, roomType, details, lines });
      }}
    >
      {label}
    </BookingCenterLink>
  );
}
