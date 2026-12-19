'use client';

import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import { bookingCenterUrl } from '@/lib/bookingcenter';

type Props = { checkIn: string; checkOut: string; roomType: string; plan: string; adults: number; afterTax: number; deposit: number | null; label: string; ariaLabel?: string };

/** A short stay's Book button: BookingCenter's Payment step with that room's short-stay plan in the cart, the same
 *  handoff the Rooms page and the ski rack use. If the cart post doesn't take, the guest is on BookingCenter's
 *  Select Room step for those dates, which lists the short-stay rate. */
export function ShortStayBook({ checkIn, checkOut, roomType, plan, adults, afterTax, deposit, label, ariaLabel }: Props) {
  const details = { source: 'short-stay' as const, guests: adults, roomAfterTax: afterTax, deposit: deposit ?? undefined };
  const lines = [{ plan, rooms: 1, adults }];
  return (
    <BookingCenterLink
      className="btn btn--sm"
      href={bookingCenterUrl({ checkIn, checkOut, roomType })}
      aria-label={ariaLabel}
      details={details}
      lines={lines}
      onClick={(e) => {
        e.preventDefault();
        bookOnBookingCenter({ checkIn, checkOut, roomType, details, lines });
      }}
    >
      {label}
    </BookingCenterLink>
  );
}
