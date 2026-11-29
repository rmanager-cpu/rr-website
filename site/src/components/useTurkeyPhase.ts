'use client';

import { useEffect, useState } from 'react';
import { fileSwitches, previewOnline, previewPhase, turkeyPhase, type TurkeyPhase, type TurkeySwitches } from '@/content/turkey';

export type TurkeyState = { phase: TurkeyPhase; online: boolean };

/** Where the leftover-turkey sale is (content/turkey.ts), worked out in the browser so cached pages never
 *  need rebuilding, and checked again every minute so "Order online" turns on at opening time without a
 *  reload. While the sale is near, it also asks /api/turkey for the day's switches (sold out, online
 *  ordering ready), and shows nothing until they arrive so a sold-out sale never flashes up. It starts
 *  'off', so the server render and the first browser render always match.
 *  ?turkeyPreview=soon|today|open|off and ?turkeyOnline=1|0 work on local and preview copies only. */
export function useTurkeyPhase(): TurkeyState {
  const [state, setState] = useState<TurkeyState>({ phase: 'off', online: false });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const preview = previewPhase(params.get('turkeyPreview'));
    const onlinePreview = previewOnline(params.get('turkeyOnline'));
    let switches: TurkeySwitches | null = null;
    let alive = true;

    const check = async () => {
      if ((preview ?? turkeyPhase()) !== 'off') {
        try {
          const res = await fetch('/api/turkey', { cache: 'no-store' });
          if (res.ok) switches = (await res.json()) as TurkeySwitches;
        } catch {
          // Offline or the route failed: keep the last answer, or the file's.
        }
        switches ??= fileSwitches();
      }
      if (!alive) return;
      const now = switches ?? fileSwitches();
      const phase = preview ?? turkeyPhase(new Date(), now.soldOut);
      setState({ phase, online: onlinePreview ?? now.online });
    };

    void check();
    const timer = window.setInterval(() => void check(), 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);
  return state;
}
