'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { arrivalsText, skiPriceLine, useSkiLive } from './useSkiLive';
import { usePrimeRib } from './usePrimeRib';
import './ski-widget.css';

/** The Ski & Stay deal strip, top or bottom of every public page (management picks on /admin/ski). Shows only
 *  while a deal is live, never on Packages itself (the full widget is there), and hides for the visit when
 *  closed. When the prime rib bar has the bottom, this one moves to the top. */
export function SkiBanner() {
  const pathname = usePathname();
  const deal = useSkiLive();
  const { phase } = usePrimeRib();
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const [h, setH] = useState<number | null>(null);
  const key = deal?.on ? `rr-ski-bar-hidden-${deal.firstArrival}` : 'rr-ski-bar-hidden';

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(key) === '1');
    } catch {
      // Storage blocked: the bar just stays.
    }
  }, [key]);

  const showing = Boolean(deal?.on && deal.banner !== 'off' && !hidden && !pathname?.startsWith('/stay/packages'));
  const primeRibOn = phase === 'soon' || phase === 'today' || phase === 'open';
  const where = deal?.on && deal.banner === 'bottom' && !primeRibOn ? 'bottom' : 'top';

  useEffect(() => {
    const bar = barRef.current;
    if (!showing || !bar || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setH(bar.offsetHeight));
    ro.observe(bar);
    return () => ro.disconnect();
  }, [showing]);

  // Tells the delivery bar (TakeoutBar) to step aside while this bar holds the bottom of the screen.
  const atBottom = showing && where === 'bottom';
  useEffect(() => {
    if (!atBottom) return;
    document.documentElement.dataset.skiBar = 'bottom';
    return () => {
      delete document.documentElement.dataset.skiBar;
    };
  }, [atBottom]);

  if (!showing || !deal?.on) return null;
  const hide = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Hidden for this page view only.
    }
  };
  return (
    <>
      {where === 'bottom' && <div className="ski-bar-spacer" aria-hidden="true" style={h ? { height: h } : undefined} />}
      <aside ref={barRef} className={`ski-bar ski-bar--${where}`} aria-label="Ski and Stay deal">
        <p>
          <strong>Ski &amp; Stay · {skiPriceLine(deal)}</strong>
          <span>Arrive {arrivalsText(deal.firstArrival, deal.lastArrival)}{deal.snowInches ? ` · ${deal.snowInches}″ on the mountain` : ''}</span>
        </p>
        <Link className="btn btn--sm" href="/stay/packages#ski-deal">See the deal</Link>
        <button type="button" className="ski-bar__close" onClick={hide} aria-label="Hide the ski deal bar">×</button>
      </aside>
    </>
  );
}
