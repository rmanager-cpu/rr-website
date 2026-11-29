import { NextResponse } from 'next/server';
import { turkeySwitches } from '@/lib/turkey-live';

// The leftover-Thanksgiving switches (lib/turkey-live.ts) for the bar and the home page band, which work
// out the sale in the browser and ask here once a minute while it's on. Cached at the edge for 20 seconds
// so a busy day costs a handful of Edge Config reads a minute, not one per visitor.
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await turkeySwitches(), {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=40' },
  });
}
