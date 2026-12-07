'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { loggedBookingLink, type CartLine } from './handoff';
import type { HandoffDetails } from '@/lib/bookingcenter/handoff-log';

/** Native link navigation, including middle-click and opening the destination from the context menu. */
export function BookingCenterLink({ children, href, details, lines, staffPreview, ...props }:
  ComponentPropsWithoutRef<'a'> & { href: string; details?: HandoffDetails; lines?: CartLine[]; staffPreview?: boolean }) {
  return (
    <a {...props} href={staffPreview ? href : loggedBookingLink(href, details, lines)}>
      {children}
    </a>
  );
}
