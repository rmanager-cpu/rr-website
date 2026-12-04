'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { primeRib, primeRibWays } from '@/content/prime-rib';
import { usePrimeRib } from './usePrimeRib';
import './turkey-bar.css';

/** The Thursday Night Carve bar along the bottom of every public page (content/prime-rib.ts), the same
 *  strip the turkey sale used. Shows the two days before a night and on the night; no price (prices go
 *  with their categories and fine print, on /prime-rib and the home band). Hideable for the visit. */
export function PrimeRibBar() {
  const pathname = usePathname();
  const { phase, night, ordering } = usePrimeRib();
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const key = `rr-prime-rib-bar-hidden-${night}`;

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(key) === '1');
    } catch {
      // Storage blocked: the bar just stays.
    }
  }, [key]);

  const showing = (phase === 'soon' || phase === 'today' || phase === 'open') && !hidden && !pathname?.startsWith('/prime-rib');

  useEffect(() => {
    const bar = barRef.current;
    if (!showing || !bar || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBarHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, [showing]);

  if (!showing) return null;

  const hide = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Hidden for this page view only.
    }
  };

  const when = phase === 'open' ? 'Serving now' : phase === 'today' ? 'Tonight from 5' : 'Thursday from 5';
  return (
    <>
      <div className="turkey-bar-spacer" aria-hidden="true" style={barHeight ? { height: barHeight } : undefined} />
      <aside ref={barRef} className="turkey-bar" aria-label="Thursday Night Carve prime rib">
        <p className="turkey-bar__text">
          <strong>Thursday Night Carve: prime rib</strong>
          <span>{when} · {primeRibWays().toLowerCase()}</span>
        </p>
        {ordering && primeRib.onlineOrdering ? (
          <a className="btn btn--sm turkey-bar__btn" href={primeRib.orderUrl}>
            <span className="turkey-bar__long">Order takeout or delivery</span>
            <span className="turkey-bar__short" aria-hidden="true">Order now</span>
          </a>
        ) : (
          <Link className="btn btn--sm turkey-bar__btn" href="/prime-rib">Details</Link>
        )}
        <button type="button" className="turkey-bar__close" onClick={hide} aria-label="Hide the prime rib bar">×</button>
      </aside>
    </>
  );
}
