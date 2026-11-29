'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clockLabel, previewPhase, saleWeekday, turkeyPhase, turkeySale, type TurkeyPhase } from '@/content/turkey';
import './turkey-bar.css';

const HIDDEN_KEY = `rr-turkey-bar-hidden-${turkeySale.date}`;

/** The leftover-turkey bar along the bottom of every public page (content/turkey.ts). It works out the
 *  phase in the browser, so cached pages never need rebuilding, and checks again every minute, so it turns
 *  into "Order online" at opening time without a reload. A guest can hide it for the rest of their visit.
 *  It stays off the order page itself, which says all of this already. */
export function TurkeyBar() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<TurkeyPhase>('off');
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(HIDDEN_KEY) === '1');
    } catch {
      // Storage blocked (private window): the bar just stays.
    }
    const check = () => setPhase(previewPhase(new URLSearchParams(window.location.search).get('turkeyPreview')) ?? turkeyPhase());
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (phase === 'off' || hidden || pathname?.startsWith('/dine/menus/order')) return null;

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
      <div className="turkey-bar-spacer" aria-hidden="true" />
      <aside className="turkey-bar" aria-label="Leftover Thanksgiving plates">
        <p className="turkey-bar__text">
          <strong>Leftover Thanksgiving plates{turkeySale.price ? ` · $${turkeySale.price}` : ''}</strong>
          <span>{when}</span>
        </p>
        {phase === 'open' ? (
          <a className="btn btn--sm turkey-bar__btn" href={turkeySale.orderUrl}>Order online</a>
        ) : (
          <Link className="btn btn--sm turkey-bar__btn" href="/dine/menus/order">Details</Link>
        )}
        <button type="button" className="turkey-bar__close" onClick={hide} aria-label="Hide this">
          ×
        </button>
      </aside>
    </>
  );
}
