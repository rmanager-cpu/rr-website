'use client';

import { useState } from 'react';
import { Big_Shoulders_Display } from 'next/font/google';
import type { LiveOffer, SkiLive } from '@/lib/skistay/live';
import { inches, type DayTicket, type Mood } from '@/lib/skistay/widget';
import './ski-widget.css';

// The Ski & Stay widget on /stay/packages: the day's headline with last night's snow, today's sky and
// snowfall, the wind and the snowpack; then eight days as tear-off lift tickets (each with its snow as a
// bar, the high and the wind; Ski & Stay days are stamped and pick that stay); then the deal with an all-in
// price for each arrival date.
//
// Two ways to get lift tickets, kept visibly apart (management, Dec 4): the PACKAGE (stamped days: one set
// price for the room and real tickets handed over at check-in) and the PROMO CODE (every other day: guests buy
// their own tickets online with our Palisades code). Every ticket says which one it is. The code itself is
// never printed here. Data comes from lib/skistay/live.ts at render; this part only switches dates.
// The weather is never bad here: see lib/skistay/widget.ts for the moods and their words. The tickets borrow
// the look of the "Lift Ticket" site concept (management, Dec 4), so they bring their own poster typeface.

const ticketFont = Big_Shoulders_Display({ subsets: ['latin'], weight: ['800', '900'], display: 'swap', variable: '--font-ticket' });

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

/** A small mark for a coming ski day (on the date buttons and the dry-day tickets). */
function MoodMark({ mood }: { mood: Mood }) {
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
const MOOD_WORD: Record<Mood, string> = { bluebird: 'Bluebird', powder: 'Powder', sunny: 'Sunshine', cruiser: 'Cruiser' };
type Pick = { offer: number; date: number };

function Tickets({ days, deals, stay, onPick }: { days: DayTicket[]; deals: Map<string, Pick>; stay: Set<string>; onPick: (to: Pick) => void }) {
  const full = 12; // inches for a full bar; deeper days just fill it
  /** The bar's two parts in pixels: night-before snow under the ski day's, the whole capped at a full bar. */
  const bar = (t: DayTicket) => {
    const h = Math.max(7, Math.round(Math.min(1, t.total / full) * 60));
    const n = Math.round(h * ((t.night ?? 0) / t.total));
    return { n, d: h - n };
  };
  return (
    <div className="skw-band">
      <p className="skw-band__head">
        <b>{days.length === 8 ? 'Eight days, eight lift tickets.' : 'The days ahead.'}</b>
        {deals.size > 0 && <span>The stamped ones are Ski &amp; Stay package days. Tear one off.</span>}
      </p>
      <div className="skw-rail" role="group" aria-label="Snow and weather, day by day">
        {days.map((t) => {
          const [, m, dd] = ymd(t.date);
          const to = deals.get(t.date);
          const facts = [t.hiF !== null ? `${t.hiF}°` : null, t.gust !== null ? `gusts ${t.gust}` : null, t.est ? 'estimate' : null].filter(Boolean).join(' · ');
          const stamp = to ? 'Ski & Stay' : t.stamp;
          const cls = `skw-tkt skw-tkt--${t.mood}${t.est ? ' skw-tkt--est' : ''}${to ? ' skw-tkt--deal' : ''}${stamp ? ' skw-tkt--stamped' : ''}`;
          const b = t.total > 0 ? bar(t) : null;
          const body = (
            <>
              <span className="skw-tkt__top">
                <span className="skw-tkt__head"><span>{W[wd(t.date)]}</span><i className="skw-tkt__hole" /><span>{MON[m - 1]}</span></span>
                <span className="skw-tkt__main">
                  <span className="skw-tkt__num">{dd}</span>
                  <span className="skw-tkt__plot" aria-hidden="true">
                    {b
                      ? <span className="skw-tkt__bar"><span className="d" style={{ height: b.d }} /><span className="n" style={{ height: b.n }} /></span>
                      : <MoodMark mood={t.mood} />}
                  </span>
                </span>
                <span className="skw-tkt__type">{t.sky ?? ' '}</span>
              </span>
              <span className="skw-tkt__stub">
                <b>{t.total > 0 ? `${t.est ? '~' : ''}${t.total}″ new` : MOOD_WORD[t.mood]}</b>
                <small>{facts || ' '}</small>
                <em className={to ? 'skw-tkt__how skw-tkt__how--pkg' : 'skw-tkt__how'}>{to ? 'Tickets included' : 'Promo code'}</em>
              </span>
              {stamp && <span className={`skw-tkt__stamp${to ? ' skw-tkt__stamp--deal' : ''}`}>{stamp}</span>}
            </>
          );
          return to
            ? <button key={t.date} type="button" className={cls} aria-pressed={stay.has(t.date)} onClick={() => onPick(to)}>{body}</button>
            : <div key={t.date} className={cls}>{body}</div>;
        })}
      </div>
      <div className="skw-ways">
        {deals.size > 0 && (
          <div className="skw-way skw-way--pkg">
            <span className="skw-way__tag">Tickets included</span>
            <p><b>The Ski &amp; Stay package.</b> Stamped days. One price covers the room and your lift tickets: real tickets, in your hand at check-in.</p>
          </div>
        )}
        <div className="skw-way skw-way--code">
          <span className="skw-way__tag">Promo code</span>
          <p><b>Every other day.</b> Book any room and ask us for our Palisades Tahoe promo code. You buy your own lift tickets online, at a discount.</p>
        </div>
      </div>
      <p className="skw-foot">
        Each ticket: new snow from 6 PM the night before (dark) through the ski day (light), the day&apos;s high and the top gust, from the National
        Weather Service forecast for the upper mountain{days.some((d) => d.est) ? '; a ticket marked "estimate" is ours, from NOAA’s GFS model at 10 inches of snow per inch of water' : ''}.
        Last night&apos;s snow and the snowpack are measured at the USDA&apos;s Squaw Valley G.C. SNOTEL station. We aren&apos;t God and can&apos;t promise weather.
      </p>
    </div>
  );
}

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
            <span className="lbl">Package price, all in</span>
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
        The booking page opens with this package already picked. Your lift tickets are real ones, waiting at the front desk: no promo code needed. {o.guestsPerRoom === 2 ? 'Maximum two overnight guests per room.' : 'For one guest.'} Ski days are the days between check-in and check-out.
      </p>
    </div>
  );
}

export function SkiWidget({ data }: { data: SkiLive }) {
  const [sel, setSel] = useState<Pick>({ offer: 0, date: 0 });
  const t = data.today;
  // Every ski day a live deal covers (the days between check-in and check-out), and the stay it belongs to.
  const deals = new Map<string, Pick>();
  data.offers.forEach((o, offer) => o.dates.forEach((d, date) => {
    for (let k = 1; k < o.nights; k++) { const day = addDays(d.arrival, k); if (!deals.has(day)) deals.set(day, { offer, date }); }
  }));
  const picked = data.offers[sel.offer]?.dates[sel.date];
  const stay = new Set(picked ? Array.from({ length: data.offers[sel.offer].nights - 1 }, (_, k) => addDays(picked.arrival, k + 1)) : []);
  const day = t?.when === 'tomorrow' ? 'Tomorrow' : 'Today';

  return (
    <div className={`skw ${ticketFont.variable}`}>
      {t && (
        <div className={`skw-panel skw-panel--${t.mood}`}>
          <div className="skw-say">
            <div className="skw-hello">
              <h3 className="skw-title">{t.headline}</h3>
              <p className="skw-line">{t.line}</p>
              {t.tonight !== null && <p className="skw-tonight">Tonight: about {t.tonight}″ on the way.</p>}
            </div>
            <div className="skw-stats">
              <div className="skw-stat">
                <small>Last night</small>
                <b>{inches(t.lastNight)}</b>
                <small>new snow, measured</small>
              </div>
              <div className="skw-stat">
                <small>{day}</small>
                <b>{t.sky ?? '—'}</b>
                <small>{[t.snow === null ? null : `${inches(t.snow)} of new snow`, t.hiF === null ? null : `high ${t.hiF}°`].filter(Boolean).join(' · ') || 'forecast'}</small>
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
          </div>
          {data.days.length > 0 && <Tickets days={data.days} deals={deals} stay={stay} onPick={setSel} />}
        </div>
      )}
      {data.offers.map((x, k) => (
        <Book key={x.id} o={x} sel={sel.offer === k ? sel.date : null} onPick={(date) => setSel({ offer: k, date })} />
      ))}
    </div>
  );
}
