'use client';

import { useEffect, useState } from 'react';
import { previewPhase, turkeyPhase, type TurkeyPhase } from '@/content/turkey';

/** Where the leftover-turkey sale is (content/turkey.ts), worked out in the browser so cached pages never
 *  need rebuilding, and checked again every minute so "Order online" turns on at opening time without a
 *  reload. It starts 'off', so the server render and the first browser render always match.
 *  ?turkeyPreview=soon|today|open|off works on local and preview copies only. */
export function useTurkeyPhase(): TurkeyPhase {
  const [phase, setPhase] = useState<TurkeyPhase>('off');
  useEffect(() => {
    const check = () => setPhase(previewPhase(new URLSearchParams(window.location.search).get('turkeyPreview')) ?? turkeyPhase());
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return phase;
}
