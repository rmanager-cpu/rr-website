'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { loggedBookingLink, type CartLine } from './handoff';
import type { HandoffDetails } from '@/lib/bookingcenter/handoff-log';
import { reportCheckout, withArrival } from '@/lib/ads/browser';

/** Native link navigation, including middle-click and opening the destination from the context menu. */
export function BookingCenterLink({ children, href, details, lines, staffPreview, onClick, ...props }:
  ComponentPropsWithoutRef<'a'> & { href: string; details?: HandoffDetails; lines?: CartLine[]; staffPreview?: boolean }) {
  return (
    <a
      {...props}
      href={staffPreview ? href : loggedBookingLink(href, details, lines)}
      onClick={(e) => {
        onClick?.(e);
        // A button that opens checkout itself (bookOnBookingCenter) has already been counted.
        if (staffPreview || e.defaultPrevented) return;
        e.currentTarget.href = withArrival(e.currentTarget.href);
        if (details && details.source !== 'dates') reportCheckout(details.total ?? details.roomAfterTax);
      }}
    >
      {children}
    </a>
  );
}
