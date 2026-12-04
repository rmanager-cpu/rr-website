import { NextResponse } from 'next/server';
import { dbReady } from '@/lib/db/pool';
import { evaluate } from '@/lib/skistay/evaluate';
import { skiTablesReady } from '@/lib/skistay/store';

// Ski & Stay's evaluator (lib/skistay/evaluate.ts). Vercel Cron calls it twice a day (vercel.json) with
// "Authorization: Bearer <CRON_SECRET>". In suggest mode it only files a suggestion in /admin/ski and emails
// rmanager@; nothing reaches the public page until management publishes it.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!(await dbReady())) return NextResponse.json({ action: 'skipped', note: 'database not set up' });
  if (!(await skiTablesReady())) return NextResponse.json({ action: 'skipped', note: 'Ski & Stay tables not set up yet (supabase/site_skistay.sql)' });
  try {
    return NextResponse.json(await evaluate({ force: new URL(req.url).searchParams.get('force') === '1' }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('ski evaluate:', msg);
    return NextResponse.json({ action: 'error', note: msg }, { status: 500 });
  }
}
