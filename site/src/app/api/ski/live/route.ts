import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { skiLive, skiWeatherOnly, skiReleases } from '@/lib/skistay/live';
import { nightsBetween } from '@/lib/skistay/policy';
import type { DayTicket } from '@/lib/skistay/widget';

// The live Ski & Stay deal in a few fields, for the site-wide banner, the home-page banner and the Stay-page
// strip (all client components, so static pages don't go stale). Rebuilt at most every five minutes, and right
// away when staff change the deal or the display settings. `rack` is the day's headline and the next four lift
// tickets, there whenever the forecast answers, deal or no deal; `on` is false when no package is live.

export const dynamic = 'force-dynamic';

export type SkiRack = { headline: string; line: string; days: DayTicket[]; /** first ski days with a package on the rack */ dealDays: string[] };
export type SkiLiveSummary =
  | { on: false; rack: SkiRack | null; snowInches: number | null }
  | { on: true; banner: 'top' | 'bottom' | 'off'; home: boolean; title: string; fromCents: number | null; firstArrival: string; lastArrival: string; nights: number; tickets: number; stayLengths: number[] | null; snowInches: number | null; rack: SkiRack | null };

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function liveSummary() {
  let body: SkiLiveSummary = { on: false, rack: null, snowInches: null };
  try {
    const data = (await skiLive().catch(() => null)) ?? (await skiWeatherOnly());
    if (data) {
      const dealDays = data.offers.flatMap((o) => o.dates.map((d) => addDays(d.arrival, 1)));
      const rack: SkiRack | null = data.today && data.days.length
        ? { headline: data.today.headline, line: data.today.line, days: data.days.slice(0, 4), dealDays }
        : null;
      const snowInches = data.snow?.inches ?? null;
      const o = data.offers[0];
      if (o) {
        const prices = o.dates.map((d) => d.quote?.allInCents).filter((c): c is number => typeof c === 'number');
        const availableNights = o.release ? nightsBetween(o.dates[0].arrival, o.release.lastCheckout) : 0;
        body = {
          on: true, banner: data.display.banner, home: data.display.home, title: o.title,
          fromCents: prices.length ? Math.min(...prices) : null,
          firstArrival: o.dates[0].arrival, lastArrival: o.dates[o.dates.length - 1].arrival,
          nights: o.nights, tickets: o.ticketsPerUnit,
          stayLengths: o.release ? Object.keys(o.release.tiers).map(Number).filter((n) => n <= availableNights).sort((a, b) => a - b) : null,
          snowInches, rack,
        };
      } else {
        body = { on: false, rack, snowInches };
      }
    }
  } catch (e) {
    console.error('ski live:', e instanceof Error ? e.message : e);
  }
  return body;
}

const banner = unstable_cache(liveSummary, ['ski-live-banner-v3'], { revalidate: 300, tags: ['ski-live-banner'] });

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('releases') === '1') {
    const headers = { 'Cache-Control': 'no-store' };
    try {
      return NextResponse.json({ offers: await skiReleases() }, { headers });
    } catch {
      return NextResponse.json({ offers: [] }, { headers, status: 503 });
    }
  }
  return NextResponse.json(await banner());
}
