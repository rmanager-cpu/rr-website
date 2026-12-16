'use client';

import { useEffect, useState } from 'react';
import { barOpensLabel, nightOffDay, nightOffPhase, previewNightOff, type NightOffPhase } from '@/content/night-off';

/** The "kitchen's closed, bar opens at 8" notice on the home page hero (content/night-off.ts). Like the
 *  turkey band it works out the phase in the browser, and again every minute, so the cached home page never
 *  needs rebuilding. It starts 'off', so the server render and the first browser render always match. */
export function NightOffNotice() {
  const [phase, setPhase] = useState<NightOffPhase>('off');
  useEffect(() => {
    const preview = previewNightOff(new URLSearchParams(window.location.search).get('nightOff'));
    const check = () => setPhase(preview ?? nightOffPhase());
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  if (phase === 'off') return null;

  const bar = barOpensLabel();
  return (
    <aside className="hm-off" aria-label="Tonight at River Ranch">
      <p className="hm-off__when">{phase === 'soon' ? nightOffDay() : 'Tonight'}</p>
      <p className="hm-off__head">
        Kitchen&rsquo;s closed. <em>{phase === 'bar-open' ? 'The bar’s open.' : `Bar opens at ${bar}.`}</em>
      </p>
      <p className="hm-off__line">
        It&rsquo;s our staff party. Friends are welcome at the bar from {bar}, and if we haven&rsquo;t met yet, we will by last call.
      </p>
    </aside>
  );
}
