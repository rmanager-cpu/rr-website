'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { holidayBar } from '@/content/holiday-menus';
import { holidayHours } from '@/content/site';
import './turkey-bar.css';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (d: string) => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const tahoeToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** The holiday menu bar along the bottom of every public page (content/holiday-menus.ts), in the turkey bar's
 *  styles. It works out the Tahoe date in the browser, so cached pages never need rebuilding, and comes down by
 *  itself after `until`. It stays off the menu's own page, steps aside while the Ski & Stay bar holds the bottom
 *  (as the delivery bar did), and a guest can hide it for the rest of their visit. */
export function HolidayMenuBar() {
  const pathname = usePathname();
  const [today, setToday] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const key = `rr-holiday-bar-hidden-${holidayBar?.slug}`;

  useEffect(() => {
    setToday(tahoeToday());
    const t = setInterval(() => setToday(tahoeToday()), 5 * 60_000);
    try {
      setHidden(sessionStorage.getItem(key) === '1');
    } catch {
      // Storage blocked (private window): the bar just stays.
    }
    return () => clearInterval(t);
  }, [key]);

  const bar = holidayBar;
  const showing = Boolean(bar && today && today <= bar.until && !hidden && !pathname?.startsWith(`/dine/menus/${bar.slug}`));

  useEffect(() => {
    const el = barRef.current;
    if (!showing || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBarHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [showing]);

  if (!showing || !bar || !today) return null;

  const hide = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Hidden for this page view only.
    }
  };

  const [first, second] = bar.days;
  const when = today === second ? 'Tonight' : today === first ? 'Tonight & tomorrow' : `${day(first)} & ${day(second)}`;

  return (
    <>
      <div className="turkey-bar-spacer hol-bar-spacer" aria-hidden="true" style={barHeight ? { height: barHeight } : undefined} />
      <aside ref={barRef} className="turkey-bar hol-bar" aria-label="Holiday menu">
        <p className="turkey-bar__text">
          <strong>{bar.title}</strong>
          <span>{when}, {holidayHours.time}</span>
        </p>
        <Link className="btn btn--sm turkey-bar__btn" href={`/dine/menus/${bar.slug}`}>See the menu</Link>
        <button type="button" className="turkey-bar__close" onClick={hide} aria-label="Hide the holiday menu bar">
          ×
        </button>
      </aside>
    </>
  );
}
