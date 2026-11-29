'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { clockLabel, saleWeekday, turkeySale } from '@/content/turkey';
import { useTurkeyPhase } from './useTurkeyPhase';
import './turkey-bar.css';

const HIDDEN_KEY = `rr-turkey-bar-hidden-${turkeySale.date}`;

/** The leftover-turkey bar along the bottom of every public page (content/turkey.ts). It works out the
 *  phase in the browser, so cached pages never need rebuilding, and checks again every minute, so it turns
 *  into "Order online" at opening time (once online ordering is switched on) without a reload. A guest can
 *  hide it for the rest of their visit. It stays off /turkey and the order page, which say all of this
 *  already. The spacer under the footer takes the bar's measured height, so a bar that wraps onto more
 *  lines on a narrow phone still never covers the end of the page. */
export function TurkeyBar() {
  const pathname = usePathname();
  const { phase, online } = useTurkeyPhase();
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const [barHeight, setBarHeight] = useState<number | null>(null);

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(HIDDEN_KEY) === '1');
    } catch {
      // Storage blocked (private window): the bar just stays.
    }
  }, []);

  const ownPage = pathname === '/turkey' || pathname?.startsWith('/turkey/') || pathname?.startsWith('/dine/menus/order');
  const showing = phase !== 'off' && !hidden && !ownPage;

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
      sessionStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // Hidden for this page view only.
    }
  };

  const opens = clockLabel(turkeySale.opensAt);
  const when = phase === 'open' ? 'Serving now, while they last' : phase === 'today' ? `Today from ${opens}` : `${saleWeekday()} from ${opens}`;

  return (
    <>
      <div className="turkey-bar-spacer" aria-hidden="true" style={barHeight ? { height: barHeight } : undefined} />
      <aside ref={barRef} className="turkey-bar" aria-label="Leftover Thanksgiving plates">
        <p className="turkey-bar__text">
          <strong>Leftover Thanksgiving plates{turkeySale.price ? ` · $${turkeySale.price}` : ''}</strong>
          <span>{when}</span>
        </p>
        {phase === 'open' && online ? (
          <a className="btn btn--sm turkey-bar__btn" href={turkeySale.orderUrl}>Order online</a>
        ) : (
          <Link className="btn btn--sm turkey-bar__btn" href="/turkey">Details</Link>
        )}
        <button type="button" className="turkey-bar__close" onClick={hide} aria-label="Hide the Thanksgiving plates bar">
          ×
        </button>
      </aside>
    </>
  );
}
