import localFont from 'next/font/local';
import Image from 'next/image';
import type { DayTicket, Mood, Sky } from '@/lib/skistay/widget';

// The full rack and homepage use the same tear-off ticket face: Big Shoulders Display (SIL Open Font License),
// weights 800–900, Latin. The file lives in the repo because Google Fonts started handing Vercel's build machine
// a font link next/font/google can't read (Dec 29, 2026: every production build failed on it).
export const ticketFont = localFont({ src: './fonts/big-shoulders-display-latin.woff2', weight: '800 900', display: 'swap', variable: '--font-ticket' });

export const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ymd = (d: string) => d.split('-').map(Number);
export const wd = (d: string) => { const [y, m, dd] = ymd(d); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); };

export function PalisadesLogo() {
  return <Image className="skw-partner-logo" src="/art/palisades-tahoe-logo.svg" alt="Palisades Tahoe" width={211} height={56} />;
}

/** What a dry day's ticket says where a snowy one gives its inches. */
export const MOOD_WORD: Record<Mood, string> = { bluebird: 'Bluebird', powder: 'Powder', sunny: 'Sunshine', cruiser: 'Cruiser' };

export function ticketClass(x: DayTicket, deal: boolean): string {
  return `skw-tkt skw-tkt--${x.mood}${x.est ? ' skw-tkt--est' : ''}${deal ? ' skw-tkt--deal' : ''}`;
}

export function riderPoses(days: DayTicket[], hasPackage: (date: string) => boolean): Map<string, number> {
  const poses = new Map<string, number>();
  for (const day of days) {
    if (hasPackage(day.date) && (day.total > 0 || day.sky === 'Snow')) {
      poses.set(day.date, poses.size % 4);
    }
  }
  return poses;
}

function WeatherMark({ sky }: { sky: Sky | 'Fresh snow' | null }) {
  if (!sky) return <span className="skw-tkt__weather" aria-hidden="true">—</span>;
  const sun = sky === 'Sunny' || sky === 'Partly sunny';
  const falling = sky === 'Snow' || sky === 'Mix';
  return (
    <svg className="skw-tkt__weather" viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      {sun && <g transform={sky === 'Sunny' ? undefined : 'translate(2 0) scale(.72)'} stroke="#99641a">
        <path d="M24 3v5m0 32v5M3 24h5m32 0h5M9 9l3.5 3.5m23 23L39 39M39 9l-3.5 3.5m-23 23L9 39" />
        <circle cx="24" cy="24" r="10.5" fill="#efbd57" />
      </g>}
      {sky !== 'Sunny' && sky !== 'Fresh snow' &&
        <path transform={falling ? 'translate(0 -6)' : undefined} d="M12 36a8.5 8.5 0 0 1-.9-17 11 11 0 0 1 21-1.4A9.3 9.3 0 1 1 35 36Z" fill="#dcebf1" stroke="#476374" />}
      {falling && <g stroke="#447c9a">
        <path d="M15 33v10m-4.3-7.5 8.6 5m0-5-8.6 5" />
        {sky === 'Snow' ? <path d="M32 34v10m-4.3-7.5 8.6 5m0-5-8.6 5" /> : <path d="m31 35-3 6m11-6-3 6" />}
      </g>}
      {sky === 'Fresh snow' && <g stroke="#447c9a">
        {[0, 60, 120, 180, 240, 300].map(angle =>
          <path key={angle} transform={`rotate(${angle} 24 24)`} d="M24 24V5m-5 5 5 5 5-5" />)}
      </g>}
    </svg>
  );
}

export function TicketFace({ x, deal, riderPose }: { x: DayTicket; deal: boolean; riderPose?: number }) {
  const [year, month, day] = ymd(x.date);
  const utcDate = Date.UTC(year, month - 1, day);
  const sky = x.sky ?? (x.total > 0 ? 'Fresh snow' : null);
  return (
    <>
      <span className="skw-tkt__top">
        <time className="skw-tkt__head" dateTime={x.date} title={x.stamp ?? undefined}>
          <span>{W[new Date(utcDate).getUTCDay()]}</span>
          <i className="skw-tkt__hole" aria-hidden="true" />
          <span className="skw-tkt__date">{MON[month - 1]} <b>{day}</b></span>
        </time>
        <span className={deal ? 'skw-tkt__how skw-tkt__how--pkg' : 'skw-tkt__how'}>
          {deal ? 'Lift Ticket Package available' : 'Promo code'}
        </span>
        <span className="skw-tkt__main">
          <span className={riderPose === undefined ? 'skw-tkt__scene' : 'skw-tkt__scene skw-tkt__scene--rider'}>
            <WeatherMark sky={sky} />
            {riderPose !== undefined && <span className="skw-tkt__rider" data-pose={riderPose} aria-hidden="true" />}
          </span>
        </span>
        <span className="skw-tkt__caption">
          {sky ?? 'Sky unavailable'}
        </span>
      </span>
      <span className="skw-tkt__stub">
        <b>{x.total > 0 ? `${x.est ? '~' : ''}${x.total}″ new` : MOOD_WORD[x.mood]}</b>
        <small>
          {x.hiF !== null ? `${x.est ? '~' : ''}${x.hiF}°` : x.gust === null ? (x.est ? 'estimate' : ' ') : null}
          {x.gust !== null && <span className={x.hiF !== null ? 'skw-wide' : undefined}>{x.hiF !== null ? ' · ' : ''}gusts {x.gust}</span>}
        </small>
      </span>
    </>
  );
}
