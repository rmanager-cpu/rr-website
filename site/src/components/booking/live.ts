'use client';

import { useEffect, useRef, useState } from 'react';

// The browser side of live prices: asks /api/stay/availability for a stay and keeps the answer. Shared by the
// Rooms finder and the group builder. Every figure comes from BookingCenter; nothing is priced here.

export type LiveRoom = {
  code: string;
  name: string;
  plan: string;
  unitsLeft: number;
  sleeps: number;
  beforeTax: number;
  afterTax: number;
  deposit: number | null;
};

export type LiveAnswer = {
  status: 'ok';
  nights: number;
  test: boolean;
  checkedAt: string;
  rooms: LiveRoom[];
  closed: { code: string; reason: string }[];
  minNights: number | null;
  policy: string | null;
};

/** idle: no dates yet. off: live prices aren't available, so fall back to the handoff to BookingCenter. */
export type LiveState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'off' } | { kind: 'invalid' } | { kind: 'ok'; answer: LiveAnswer; checkIn: string; checkOut: string; guests: number };

export function useLiveRates(checkIn: string, checkOut: string, guests: number, enabled = true): LiveState {
  const [state, setState] = useState<LiveState>({ kind: 'idle' });
  const asked = useRef(0);
  useEffect(() => {
    const id = ++asked.current;
    if (!enabled || !checkIn || !checkOut || checkOut <= checkIn) {
      setState({ kind: 'idle' });
      return;
    }
    setState({ kind: 'loading' });
    // A short pause so stepping through dates doesn't send a search per click.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stay/availability?${new URLSearchParams({ checkIn, checkOut, guests: String(guests) })}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({ status: 'off' }));
        if (asked.current !== id) return;
        if (data.status === 'ok') setState({ kind: 'ok', answer: data as LiveAnswer, checkIn, checkOut, guests });
        else if (data.status === 'invalid') setState({ kind: 'invalid' });
        else setState({ kind: 'off' });
      } catch {
        if (asked.current === id) setState({ kind: 'off' });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      asked.current++;
    };
  }, [checkIn, checkOut, guests, enabled]);
  return state;
}

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export const nightsLabel = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;

/** "Fri, Dec 11" from 'YYYY-MM-DD', read as a calendar date (no time zone drift). */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}
