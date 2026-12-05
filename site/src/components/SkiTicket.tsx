import type { CSSProperties } from 'react';
import { Big_Shoulders_Display } from 'next/font/google';
import type { DayTicket, Mood } from '@/lib/skistay/widget';

// The tear-off lift ticket every Ski & Stay piece shares (the rack on /stay/packages, the home-page banner):
// the day, its new snow as a bar (night-before snow under the ski day's) or a sun on a dry day, the high and
// the wind, and a tag for how you get lift tickets that day: the package's own, or the promo code.
// The tickets bring their own poster typeface (the "Lift Ticket" site concept).

export const ticketFont = Big_Shoulders_Display({ subsets: ['latin'], weight: ['800', '900'], display: 'swap', variable: '--font-ticket' });

export const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ymd = (d: string) => d.split('-').map(Number);
export const wd = (d: string) => { const [y, m, dd] = ymd(d); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); };

/** The mark a dry day's ticket carries where a snowy one has its bar. */
export function MoodMark({ mood }: { mood: Mood }) {
  return (
    <svg className="skw-mark" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      {mood === 'powder' ? (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 1.5v13M2.4 4.8l11.2 6.4M13.6 4.8L2.4 11.2" /></g>
      ) : mood === 'cruiser' ? (
        <path d="M1 13 L6 5 L8.5 9 L10.5 6.5 L15 13Z" fill="currentColor" />
      ) : (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="8" cy="8" r="3.2" fill="currentColor" stroke="none" />
          <path d="M8 1v1.8M8 13.2V15M1 8h1.8M13.2 8H15M3 3l1.3 1.3M11.7 11.7L13 13M13 3l-1.3 1.3M4.3 11.7L3 13" />
        </g>
      )}
    </svg>
  );
}

/** What a dry day's ticket says where a snowy one gives its inches. */
export const MOOD_WORD: Record<Mood, string> = { bluebird: 'Bluebird', powder: 'Powder', sunny: 'Sunshine', cruiser: 'Cruiser' };

/** The ticket's classes: its mood colours, a dashed edge for our own estimates, yellow for a package day. */
export function ticketClass(x: DayTicket, deal: boolean): string {
  return `skw-tkt skw-tkt--${x.mood}${x.est ? ' skw-tkt--est' : ''}${deal ? ' skw-tkt--deal' : ''}${deal || x.stamp ? ' skw-tkt--stamped' : ''}`;
}

/** Everything printed on a ticket. The caller wraps it in a button (the rack) or a plain box (the banner). */
export function TicketFace({ x, deal }: { x: DayTicket; deal: boolean }) {
  const [, m, dd] = ymd(x.date);
  const stamp = deal ? 'Ski & Stay' : x.stamp;
  // The bar as a share of a full one (12 inches fills it; deeper days just fill it): night-before snow under the ski day's.
  const h = x.total > 0 ? Math.max(0.12, Math.min(1, x.total / 12)) : 0;
  const n = x.total > 0 ? h * ((x.night ?? 0) / x.total) : 0;
  return (
    <>
      <span className="skw-tkt__top">
        <span className="skw-tkt__head"><span>{W[wd(x.date)]}</span><i className="skw-tkt__hole" /><span>{MON[m - 1]}</span></span>
        <span className="skw-tkt__main">
          <span className="skw-tkt__num">{dd}</span>
          <span className="skw-tkt__plot" aria-hidden="true">
            {x.total > 0
              ? <span className="skw-tkt__bar"><span className="d" style={{ '--f': h - n } as CSSProperties} /><span className="n" style={{ '--f': n } as CSSProperties} /></span>
              : <MoodMark mood={x.mood} />}
          </span>
        </span>
        <span className="skw-tkt__type">{x.sky ?? ' '}</span>
      </span>
      <span className="skw-tkt__stub">
        <b>{x.total > 0 ? `${x.est ? '~' : ''}${x.total}″ new` : MOOD_WORD[x.mood]}</b>
        <small>
          {x.hiF !== null ? `${x.est ? '~' : ''}${x.hiF}°` : x.gust === null ? (x.est ? 'estimate' : ' ') : null}
          {x.gust !== null && <span className={x.hiF !== null ? 'skw-wide' : undefined}>{x.hiF !== null ? ' · ' : ''}gusts {x.gust}</span>}
        </small>
        <em className={deal ? 'skw-tkt__how skw-tkt__how--pkg' : 'skw-tkt__how'}>
          {deal ? <><span className="skw-wide">Tickets included</span><span className="skw-narrow">Ski &amp; Stay</span></> : 'Promo code'}
        </em>
      </span>
      {stamp && <span className={`skw-tkt__stamp${deal ? ' skw-tkt__stamp--deal' : ''}`}>{stamp}</span>}
    </>
  );
}
