'use client';

import { useState } from 'react';
import type { LiveOffer, SkiLive } from '@/lib/skistay/live';
import { inches, type WxCell } from '@/lib/skistay/widget';
import './ski-widget.css';

// The Ski & Stay widget on /stay/packages: 15 days of weather (upper mountain by default, lodge on the toggle),
// each day labeled with its source, then the deal with an all-in price for each arrival date. Data comes
// from lib/skistay/live.ts at render; this part only switches views and dates.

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
const SKY_CLASS: Record<string, string> = { Sunny: 'sun', Snow: 'snow' };
/** Short words for the narrow day columns. */
const SKY_SHORT: Record<string, string> = { 'Some cloud': 'Partly' };

function Col({ c, stay }: { c: WxCell; stay: boolean }) {
  const est = c.source === 'gfs';
  const max = 12; // inches for a full bar; deeper days just fill it
  const px = (v: number | null) => Math.round(Math.min(1, (v ?? 0) / max) * 80);
  const [, , dd] = ymd(c.date);
  return (
    <div className={`skw-col${est ? ' est' : ''}${stay ? ' stay' : ''}`}>
      <span className="dn">{W[wd(c.date)]}</span>
      <span className="dd">{dd}</span>
      <span className="skw-plot" aria-hidden="true">
        {c.bluebird && <span className="skw-tag">BLUEBIRD</span>}
        <span className="skw-stack"><span className="d" style={{ height: px(c.day) }} /><span className="n" style={{ height: px(c.night) }} /></span>
      </span>
      <span className="v">{inches(c.night, est)}</span>
      <span className="v">{inches(c.day, est)}</span>
      <span className={`sky ${c.sky ? SKY_CLASS[c.sky] ?? '' : ''}`}>{c.sky ? SKY_SHORT[c.sky] ?? c.sky : '—'}</span>
      <span>{c.pop === null ? '—' : `${c.pop}%`}</span>
      <span>{c.gust ?? '—'}</span>
      <span className="skw-src">{c.source === 'nws' ? 'NWS' : c.source === 'gfs' ? 'GFS est.' : '—'}</span>
    </div>
  );
}

function Book({ o, sel, onPick }: { o: LiveOffer; sel: number | null; onPick: (i: number) => void }) {
  const i = sel ?? 0;
  const d = o.dates[i];
  const q = d.quote;
  const people = o.guestsPerRoom === 2 ? 'two' : 'one';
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
                <small>ski {W[wd(addDays(x.arrival, 1))]}{x.quote ? ` · ${usd(x.quote.allInCents)}` : ''}</small>
              </button>
            ))}
          </div>
        )}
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
  const [at, setAt] = useState<'ward' | 'lodge'>('ward');
  const [sel, setSel] = useState<{ offer: number; date: number }>({ offer: 0, date: 0 });
  const o = data.offers[sel.offer] ?? data.offers[0];
  const d = o.dates[sel.date] ?? o.dates[0];
  const stay = new Set(Array.from({ length: o.nights - 1 }, (_, k) => addDays(d.arrival, k + 1)));
  const v = data.wx?.[at];
  const elev = data.wx?.elevations[at];
  const where = at === 'ward' ? 'upper mountain' : 'lodge';

  return (
    <div className="skw">
      {data.wx && v && (
        <div className="skw-panel">
          <div className="skw-top">
            <h3 className="skw-title">Snow &amp; weather</h3>
            <div className="skw-switch" role="group" aria-label="Forecast point">
              <button type="button" aria-pressed={at === 'ward'} onClick={() => setAt('ward')}>Upper mountain</button>
              <button type="button" aria-pressed={at === 'lodge'} onClick={() => setAt('lodge')}>Lodge</button>
            </div>
          </div>
          <div className="skw-stats">
            <div className="skw-stat">
              <small>Snow on the ground</small>
              <span className="big">{data.snow ? `${data.snow.inches}″` : '—'}</span>
              <small>Measured at 8,010 ft (SNOTEL)</small>
            </div>
            <div className="skw-stat">
              <small>New snow, next 15 days · {where}</small>
              <span className="big">{v.total}″</span>
              <small>{v.upTo > v.total ? `Up to ${v.upTo}″. ` : ''}{v.hasEstimates ? 'Includes GFS estimates.' : 'NWS forecast.'}</small>
            </div>
            <div className="skw-stat">
              <small>Next 72 hours</small>
              <b>{v.next72 === null ? '—' : `${v.next72}″`}</b>
              <small>NWS forecast</small>
            </div>
            <div className="skw-stat">
              <small>Top gust, next 3 days</small>
              <b>{v.gust === null ? '—' : `${v.gust} mph`}</b>
              <small>{at === 'ward' ? 'Ward Peak' : 'At the lodge'}</small>
            </div>
          </div>
          <div className="skw-chart">
            <h3>
              15 days · {where}{elev ? ` (${elev.toLocaleString()} ft)` : ''}
              <span className="skw-legend">
                <span><i style={{ background: 'var(--nightc)' }} />Night before</span>
                <span><i style={{ background: 'var(--ice)' }} />Ski day</span>
                <span><i style={{ outline: '1px dashed currentColor' }} />Estimate</span>
                <span><i style={{ border: '1px solid var(--stayc)' }} />Your ski days</span>
              </span>
            </h3>
            <div className="skw-scroll">
              <div className="skw-grid">
                <div className="skw-rl" aria-hidden="true"><span /><span /><span /><span>Night before</span><span>Ski day</span><span>Sky</span><span>Precip. chance</span><span>Gusts · mph</span><span>Source</span></div>
                {v.cells.map((c) => <Col key={c.date} c={c} stay={stay.has(c.date)} />)}
              </div>
            </div>
            <div className="skw-foot">
              <p><b>NWS</b>: National Weather Service forecast for {at === 'ward' ? 'Ward Peak' : 'the lodge'}{elev ? ` (${elev.toLocaleString()} ft)` : ''}. Night before is 6 PM–6 AM, ski day 6 AM–6 PM.</p>
              {v.hasEstimates && (
                <p><b>GFS est.</b> (dashed, ~): our estimate from NOAA&apos;s long-range GFS model, not a forecaster&apos;s call. The model&apos;s precipitation for the area, times the share falling as snow, at 10 inches of snow per inch of water. One number for the whole area, the same on both tabs.</p>
              )}
              <p><b>Snow on the ground</b>: measured at the USDA&apos;s Squaw Valley G.C. SNOTEL station.</p>
              <p>We aren&apos;t God and can&apos;t promise weather. The further out you look, the more it can change.</p>
            </div>
          </div>
        </div>
      )}
      {data.offers.map((x, k) => (
        <Book key={x.id} o={x} sel={sel.offer === k ? sel.date : null} onPick={(date) => setSel({ offer: k, date })} />
      ))}
    </div>
  );
}
