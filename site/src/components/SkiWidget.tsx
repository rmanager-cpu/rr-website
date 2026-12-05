'use client';

import { useState } from 'react';
import type { LiveOffer, SkiLive } from '@/lib/skistay/live';
import { inches, type Mood } from '@/lib/skistay/widget';
import { MoodMark, SkiScene } from './SkiScene';
import './ski-widget.css';

// The Ski & Stay widget on /stay/packages: a picture of the day (SkiScene) with last night's snow, today's sky
// and snowfall, the wind and the snowpack, then the deal with an all-in price for each arrival date. Data comes
// from lib/skistay/live.ts at render; this part only switches dates. The weather is never bad here: see
// lib/skistay/widget.ts for the moods and their words.

const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = (d: string) => d.split('-').map(Number);
const wd = (d: string) => { const [y, m, dd] = ymd(d); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); };
const addDays = (d: string, n: number) => { const [y, m, dd] = ymd(d); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
const range = (a: string, b: string) => {
  const [, m1, d1] = ymd(a), [, m2, d2] = ymd(b);
  return m1 === m2 ? `${MON[m1 - 1]} ${d1}–${d2}` : `${MON[m1 - 1]} ${d1}–${MON[m2 - 1]} ${d2}`;
};
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** What the forecast says about a stay's ski day, in a few words. */
const SKI_DAY: Record<Mood, string> = {
  bluebird: 'bluebird in the forecast',
  powder: 'fresh snow in the forecast',
  sunny: 'sunshine in the forecast',
  cruiser: 'an easy cruiser in the forecast',
};

function Book({ o, sel, onPick }: { o: LiveOffer; sel: number | null; onPick: (i: number) => void }) {
  const i = sel ?? 0;
  const d = o.dates[i];
  const q = d.quote;
  const people = o.guestsPerRoom === 2 ? 'two' : 'one';
  const ski = W[wd(addDays(d.arrival, 1))];
  const tickets = `${o.ticketsPerUnit} ticket${o.ticketsPerUnit > 1 ? 's' : ''} × ${usd(o.ticketPriceCents)}`;
  return (
    <div className="skw-book">
      <div>
        {o.left <= 2 && <span className="skw-left">{o.left} left</span>}
        <h3>{o.title}</h3>
        <p>{o.blurb ?? `${o.roomLabel} for ${people}, ${o.nights} nights, plus ${o.ticketsPerUnit} Palisades Tahoe lift ticket${o.ticketsPerUnit > 1 ? 's' : ''} waiting at the front desk.`}</p>
        {o.dates.length > 1 && (
          <div className="skw-dates" role="group" aria-label="Arrival dates">
            {o.dates.map((x, k) => (
              <button key={x.arrival} type="button" aria-pressed={k === i} onClick={() => onPick(k)}>
                {range(x.arrival, x.checkOut)}
                <small>{x.look && <MoodMark mood={x.look.mood} />}ski {W[wd(addDays(x.arrival, 1))]}{x.quote ? ` · ${usd(x.quote.allInCents)}` : ''}</small>
              </button>
            ))}
          </div>
        )}
        {d.look && <p className="skw-skiday"><MoodMark mood={d.look.mood} />{ski}, your ski day: {SKI_DAY[d.look.mood]}.</p>}
      </div>
      <div className="skw-price">
        {q ? (
          <>
            <span className="lbl">All in</span>
            <b>{usd(q.allInCents)}</b>
            <small>Room {usd(q.roomCents)} with tax + {tickets}</small>
            <small>Live price from our booking system{q.depositCents !== null ? ` · ${usd(q.depositCents)} deposit to book` : ''}</small>
          </>
        ) : (
          <small>Room at our regular rate + {tickets}</small>
        )}
        <a className="btn" href={d.href}>Book {range(d.arrival, d.checkOut)}</a>
      </div>
      <p className="skw-fine">
        The deal code is already applied on the booking page. {o.guestsPerRoom === 2 ? 'Maximum two overnight guests per room.' : 'For one guest.'} Ski days are the days between check-in and check-out.
      </p>
    </div>
  );
}

export function SkiWidget({ data }: { data: SkiLive }) {
  const [sel, setSel] = useState<{ offer: number; date: number }>({ offer: 0, date: 0 });
  const t = data.today;
  const day = t?.when === 'tomorrow' ? 'Tomorrow' : 'Today';

  return (
    <div className="skw">
      {t && (
        <div className={`skw-panel skw-panel--${t.mood}`}>
          <div className="skw-art"><SkiScene mood={t.mood} /></div>
          <div className="skw-say">
            <h3 className="skw-title">{t.headline}</h3>
            <p className="skw-line">{t.line}</p>
            <div className="skw-stats">
              <div className="skw-stat">
                <small>Last night</small>
                <b>{inches(t.lastNight)}</b>
                <small>new snow, measured</small>
              </div>
              <div className="skw-stat">
                <small>{day}</small>
                <b>{t.sky ?? '—'}</b>
                <small>{t.snow === null ? 'forecast' : `${inches(t.snow)} of new snow`}</small>
              </div>
              <div className="skw-stat">
                <small>Wind</small>
                <b>{t.gust === null ? '—' : `${t.gust} mph`}</b>
                <small>top gust up high{t.gustLodge !== null ? ` · ${t.gustLodge} at the lodge` : ''}</small>
              </div>
              <div className="skw-stat">
                <small>Snowpack</small>
                <b>{inches(t.depth)}</b>
                <small>on the ground at 8,010 ft</small>
              </div>
            </div>
            {t.tonight !== null && <p className="skw-tonight">Tonight: about {t.tonight}″ on the way.</p>}
            <p className="skw-foot">
              Last night and the snowpack are measured at the USDA&apos;s Squaw Valley G.C. SNOTEL station. Sky, snowfall and wind are the
              National Weather Service forecast for the upper mountain. We aren&apos;t God and can&apos;t promise weather.
            </p>
          </div>
        </div>
      )}
      {data.offers.map((x, k) => (
        <Book key={x.id} o={x} sel={sel.offer === k ? sel.date : null} onPick={(date) => setSel({ offer: k, date })} />
      ))}
    </div>
  );
}
