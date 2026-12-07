'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { loggedBookingLink, rememberBookingCenterVisit, type CartLine } from './handoff';
import type { HandoffDetails } from '@/lib/bookingcenter/handoff-log';

/** Native link navigation, including middle-click and opening the destination from the context menu. */
export function BookingCenterLink({ children, href, details, lines, staffPreview, onClick, onAuxClick, onContextMenu, ...props }:
  ComponentPropsWithoutRef<'a'> & { href: string; details?: HandoffDetails; lines?: CartLine[]; staffPreview?: boolean }) {
  return (
    <a
      {...props}
      href={staffPreview ? href : loggedBookingLink(href, details, lines)}
      onClick={(event) => { rememberBookingCenterVisit(); onClick?.(event); }}
      onAuxClick={(event) => { if (event.button === 1) rememberBookingCenterVisit(); onAuxClick?.(event); }}
      onContextMenu={(event) => { rememberBookingCenterVisit(); onContextMenu?.(event); }}
    >
      {children}
    </a>
  );
}
