'use client';

import { useEffect, useState } from 'react';
import { previewPrimeRib, primeRibState, type PrimeRibNight, type PrimeRibPhase } from '@/content/prime-rib';

/** Where the prime rib special is (content/prime-rib.ts), worked out in the browser and again every minute,
 *  so cached pages never need rebuilding. Starts 'off' so the server and first browser render match. */
export function usePrimeRib(): { phase: PrimeRibPhase; night: PrimeRibNight | null } {
  const [state, setState] = useState<{ phase: PrimeRibPhase; night: PrimeRibNight | null }>({ phase: 'off', night: null });
  useEffect(() => {
    const preview = previewPrimeRib(new URLSearchParams(window.location.search).get('primeRibPreview'));
    const check = () => {
      const s = primeRibState();
      setState(preview ? { phase: preview, night: s.night ?? '2026-12-10' } : s);
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return state;
}
