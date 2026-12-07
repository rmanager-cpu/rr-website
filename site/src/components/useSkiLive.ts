'use client';

import { useEffect, useState } from 'react';
import type { SkiLiveSummary } from '@/app/api/ski/live/route';

// One fetch of /api/ski/live per page view, shared by the site-wide bar, the home banner and the Stay strip.
let pending: Promise<SkiLiveSummary> | null = null;

export function useSkiLive(): SkiLiveSummary | null {
  const [v, setV] = useState<SkiLiveSummary | null>(null);
  useEffect(() => {
    const off: SkiLiveSummary = { on: false, rack: null, snowInches: null };
    pending ??= fetch('/api/ski/live').then((r) => (r.ok ? r.json() : off)).catch(() => off);
    let live = true;
    pending.then((x) => live && setV(x));
    return () => { live = false; };
  }, []);
  return v;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 6" or "Dec 6–8" for the arrival dates. */
export function arrivalsText(a: string, b: string): string {
  const [, m1, d1] = a.split('-').map(Number);
  const [, m2, d2] = b.split('-').map(Number);
  if (a === b) return `${MON[m1 - 1]} ${d1}`;
  return m1 === m2 ? `${MON[m1 - 1]} ${d1}–${d2}` : `${MON[m1 - 1]} ${d1}–${MON[m2 - 1]} ${d2}`;
}
export const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function skiPriceLine(deal: Extract<SkiLiveSummary, { on: true }>) {
  const nights = deal.stayLengths ? new Intl.ListFormat('en-US', { type: 'disjunction' }).format(deal.stayLengths.map(String)) : deal.nights;
  const tickets = deal.stayLengths ? 'with Palisades ski passes' : `+ ${deal.tickets} Palisades lift ticket${deal.tickets > 1 ? 's' : ''}`;
  const price = deal.fromCents === null ? '' : `, ${deal.stayLengths ? 'from ' : ''}${usd(deal.fromCents)} all in`;
  return `${nights} nights ${tickets}${price}`;
}
