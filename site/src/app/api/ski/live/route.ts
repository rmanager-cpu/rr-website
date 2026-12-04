import { NextResponse } from 'next/server';
import { skiLive } from '@/lib/skistay/live';

// The live Ski & Stay deal in a few fields, for the site-wide banner and the home-page card (both client
// components, so static pages don't go stale). Rebuilt at most every five minutes, and right away when staff
// change the deal or the display settings. { on: false } whenever there's nothing to show.

export const revalidate = 300;

export type SkiLiveSummary =
  | { on: false }
  | { on: true; banner: 'top' | 'bottom' | 'off'; home: boolean; title: string; fromCents: number | null; firstArrival: string; lastArrival: string; nights: number; tickets: number; snowInches: number | null };

export async function GET() {
  let body: SkiLiveSummary = { on: false };
  try {
    const data = await skiLive({ weather: false });
    const o = data?.offers[0];
    if (data && o) {
      const prices = o.dates.map((d) => d.quote?.allInCents).filter((c): c is number => typeof c === 'number');
      body = {
        on: true, banner: data.display.banner, home: data.display.home, title: o.title,
        fromCents: prices.length ? Math.min(...prices) : null,
        firstArrival: o.dates[0].arrival, lastArrival: o.dates[o.dates.length - 1].arrival,
        nights: o.nights, tickets: o.ticketsPerUnit, snowInches: data.snow?.inches ?? null,
      };
    }
  } catch (e) {
    console.error('ski live:', e instanceof Error ? e.message : e);
  }
  return NextResponse.json(body);
}
