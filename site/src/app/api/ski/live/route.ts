import { NextResponse } from 'next/server';
import { skiLive, skiWeatherOnly } from '@/lib/skistay/live';
import type { DayTicket } from '@/lib/skistay/widget';

// The live Ski & Stay deal in a few fields, for the site-wide banner, the home-page banner and the Stay-page
// strip (all client components, so static pages don't go stale). Rebuilt at most every five minutes, and right
// away when staff change the deal or the display settings. `rack` is the day's headline and the next four lift
// tickets, there whenever the forecast answers, deal or no deal; `on` is false when no package is live.

export const revalidate = 300;

export type SkiRack = { headline: string; line: string; days: DayTicket[]; /** the tickets a live package covers */ dealDays: string[] };
export type SkiLiveSummary =
  | { on: false; rack: SkiRack | null; snowInches: number | null }
  | { on: true; banner: 'top' | 'bottom' | 'off'; home: boolean; title: string; fromCents: number | null; firstArrival: string; lastArrival: string; nights: number; tickets: number; snowInches: number | null; rack: SkiRack | null };

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function GET() {
  let body: SkiLiveSummary = { on: false, rack: null, snowInches: null };
  try {
    const data = (await skiLive().catch(() => null)) ?? (await skiWeatherOnly());
    if (data) {
      const dealDays = data.offers.flatMap((o) => o.dates.flatMap((d) => Array.from({ length: Math.max(0, o.nights - 1) }, (_, k) => addDays(d.arrival, k + 1))));
      const rack: SkiRack | null = data.today && data.days.length
        ? { headline: data.today.headline, line: data.today.line, days: data.days.slice(0, 4), dealDays }
        : null;
      const snowInches = data.snow?.inches ?? null;
      const o = data.offers[0];
      if (o) {
        const prices = o.dates.map((d) => d.quote?.allInCents).filter((c): c is number => typeof c === 'number');
        body = {
          on: true, banner: data.display.banner, home: data.display.home, title: o.title,
          fromCents: prices.length ? Math.min(...prices) : null,
          firstArrival: o.dates[0].arrival, lastArrival: o.dates[o.dates.length - 1].arrival,
          nights: o.nights, tickets: o.ticketsPerUnit, snowInches, rack,
        };
      } else {
        body = { on: false, rack, snowInches };
      }
    }
  } catch (e) {
    console.error('ski live:', e instanceof Error ? e.message : e);
  }
  return NextResponse.json(body);
}
