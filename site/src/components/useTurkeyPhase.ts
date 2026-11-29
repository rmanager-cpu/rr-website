'use client';

import { useEffect, useState } from 'react';
import { previewOnline, previewPhase, turkeyPhase, turkeySale, type TurkeyPhase } from '@/content/turkey';

export type TurkeyState = { phase: TurkeyPhase; online: boolean };

/** Where the leftover-turkey sale is (content/turkey.ts, and nothing else), worked out in the browser so
 *  cached pages never need rebuilding, and checked again every minute so the order button turns on at
 *  opening time without a reload. It starts 'off', so the server render and the first browser render
 *  always match. ?turkeyPreview=soon|today|open|off and ?turkeyOnline=1|0 work on local and preview
 *  copies only. */
export function useTurkeyPhase(): TurkeyState {
  const [state, setState] = useState<TurkeyState>({ phase: 'off', online: false });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const preview = previewPhase(params.get('turkeyPreview'));
    const online = previewOnline(params.get('turkeyOnline')) ?? turkeySale.onlineOrdering;
    const check = () => setState({ phase: preview ?? turkeyPhase(), online });
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return state;
}
