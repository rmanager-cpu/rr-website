'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { takeout } from '@/content/takeout';
import './turkey-bar.css';

const HIDDEN_KEY = 'rr-takeout-bar-hidden';

/** A small "we deliver" strip along the bottom of every public page while takeout and its bar are on
 *  (content/takeout.ts), in the turkey bar's styles. It stays off the order page (which says all of this) and
 *  steps aside while the Ski & Stay bar sits at the bottom (SkiBanner sets html[data-ski-bar="bottom"]; Ski &
 *  Stay leads in winter). A guest can hide it for the rest of their visit. The spacer under the footer takes
 *  the bar's height, so it never covers the end of the page. */
export function TakeoutBar() {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(true);
  const barRef = useRef<HTMLElement>(null);
  const [barHeight, setBarHeight] = useState<number | null>(null);

  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(HIDDEN_KEY) === '1');
    } catch {
      setHidden(false); // Storage blocked (private window): the bar just stays.
    }
  }, []);

  const showing = takeout.on && takeout.bar && !hidden && !pathname?.startsWith('/dine/menus/order');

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

  return (
    <>
      <div className="turkey-bar-spacer togo-bar-spacer" aria-hidden="true" style={barHeight ? { height: barHeight } : undefined} />
      <aside ref={barRef} className="turkey-bar togo-bar" aria-label="Takeout and delivery">
        <p className="turkey-bar__text">
          <strong>Did you know we deliver?</strong>
          <span>Takeout or delivery, order online nightly from {takeout.opensLabel}</span>
        </p>
        <Link className="btn btn--sm turkey-bar__btn" href="/dine/menus/order">Order online</Link>
        <button type="button" className="turkey-bar__close" onClick={hide} aria-label="Hide the delivery bar">
          ×
        </button>
      </aside>
    </>
  );
}
