'use client';

import { useEffect, useState } from 'react';
import { ordersOpen, previewPrimeRib, primeRibState, type PrimeRibNight, type PrimeRibPhase } from '@/content/prime-rib';

/** Where the prime rib special is (content/prime-rib.ts), worked out in the browser and again every minute,
 *  so cached pages never need rebuilding. Starts 'off' so the server and first browser render match. */
type PrimeRibNow = { phase: PrimeRibPhase; night: PrimeRibNight | null; ordering: boolean };

export function usePrimeRib(): PrimeRibNow {
  const [state, setState] = useState<PrimeRibNow>({ phase: 'off', night: null, ordering: false });
  useEffect(() => {
    const preview = previewPrimeRib(new URLSearchParams(window.location.search).get('primeRibPreview'));
    const check = () => {
      const s = primeRibState();
      const phase = preview ?? s.phase;
      setState({ phase, night: preview ? s.night ?? '2026-12-10' : s.night, ordering: ordersOpen(phase) });
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return state;
}
