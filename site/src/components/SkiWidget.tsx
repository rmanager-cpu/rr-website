'use client';

import { useState } from 'react';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import type { LiveDate, LiveOffer, SkiLive } from '@/lib/skistay/live';
import { inches, type DayTicket, type Mood } from '@/lib/skistay/widget';
import { MON, TicketFace, W, ticketClass, ticketFont, wd, ymd } from './SkiTicket';
import './ski-widget.css';

// The Ski & Stay widget on /stay/packages: the tickets are the page (management, Dec 5). One blue band in the
// look of a lift-ticket rack: the day's headline and three measured numbers, then a tear-off lift ticket for
// each of the next eight days (its new snow as a bar, the high, the wind). Tap a ticket and the panel under
// the rack says how to book that day.
//
// Every day is a deal, and each ticket says which kind (management, Dec 4 and 5): the PACKAGE (stamped days:
// one set price for the room and real lift tickets handed over at check-in) or the PROMO CODE (every other
// day: guests book any room and buy their own tickets online with our Palisades code). The code itself is
// never printed here. Data comes from lib/skistay/live.ts at render; this part only switches days. The ticket
// itself is components/SkiTicket.tsx, shared with the home-page banner.
// The weather is never bad here: see lib/skistay/widget.ts for the moods and their words.

const addDays = (d: string, n: number) => { const [y, m, dd] = ymd(d); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
const range = (a: string, b: string) => {
  const [, m1, d1] = ymd(a), [, m2, d2] = ymd(b);
  return m1 === m2 ? `${MON[m1 - 1]} ${d1}–${d2}` : `${MON[m1 - 1]} ${d1}–${MON[m2 - 1]} ${d2}`;
};
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** A dry day in a sentence, for the panel under the rack. */
const DRY_DAY: Record<Mood, string> = { bluebird: 'Blue sky on fresh snow.', powder: 'Fresh snow.', sunny: 'Sunshine on fresh groomers.', cruiser: 'Soft light and easy turns.' };
type Stay = { o: LiveOffer; d: LiveDate };

/** The picked day in a sentence: its snow or its sky, then the high and the top gust. */
function dayLine(t: DayTicket): string {
  const snow = t.total > 0 ? `${t.est ? 'About ' : ''}${t.total}″ of new snow${t.mood === 'bluebird' ? ' under a blue sky' : ''}.` : DRY_DAY[t.mood];
  const facts = [t.hiF !== null ? `High ${t.est ? 'about ' : ''}${t.hiF}°` : null, t.gust !== null ? `gusts ${t.gust}` : null].filter(Boolean).join(', ');
  return [snow, facts ? `${facts}.` : null, t.est ? 'Our estimate, this far out.' : null].filter(Boolean).join(' ');
}

/** A package stay: what it is, its all-in price, and the button that books it. */
function StayRow({ o, d }: Stay) {
  const q = d.quote;
  const people = o.guestsPerRoom === 2 ? 'two' : 'one';
  const tickets = `${o.ticketsPerUnit} ticket${o.ticketsPerUnit > 1 ? 's' : ''} × ${usd(o.ticketPriceCents)}`;
  const stay = range(d.arrival, d.checkOut);
  return (
    <div className="skw-stay">
      <div className="skw-stay__what">
        <span className="skw-tag skw-tag--pkg">Ski &amp; Stay · tickets included</span>
        <p><b>{o.title}.</b> {o.blurb ?? `${o.roomLabel} for ${people}. Your lift tickets are real ones, waiting at the front desk.`}</p>
        <small>Stay {stay}{o.left <= 2 ? ` · ${o.left} left` : ''} · {o.guestsPerRoom === 2 ? 'Maximum two overnight guests per room.' : 'For one guest.'}</small>
      </div>
      <div className="skw-stay__price">
        {q ? (
          <div>
            <b>{usd(q.allInCents)}</b>
            <small>all in: room {usd(q.roomCents)} with tax + {tickets}</small>
            {q.depositCents !== null && <small>{usd(q.depositCents)} deposit to book</small>}
          </div>
        ) : (
          <div><small>Room at our regular rate + {tickets}</small></div>
        )}
        <a
          className="btn"
          href={d.href}
          onClick={(e) => {
            const c = d.cart;
            if (!c) return; // no package plan: the link opens BookingCenter's results, as before
            e.preventDefault();
            bookOnBookingCenter({ checkIn: d.arrival, checkOut: d.checkOut, roomType: c.roomType, promo: c.promo, lines: [{ plan: c.plan, rooms: 1, adults: o.guestsPerRoom }] });
          }}
        >
          Book {stay}
        </a>
        {d.cart && <small>Opens our secure checkout in a new tab.</small>}
      </div>
    </div>
  );
}

/** Any other day: the promo code, as a coupon. The code itself is never printed. */
function CodeRow() {
  return (
    <div className="skw-stay">
      <div className="skw-coupon"><b>Promo code</b><small>Lift tickets for less</small></div>
      <div className="skw-stay__what">
        <p><b>Lift tickets cost less with our Palisades Tahoe promo code.</b> Book any room for this day and ask us for the code. You buy your own lift tickets online, at a discount.</p>
      </div>
      <div className="skw-stay__price"><a className="btn skw-btn--plain" href="/stay/packages#book">Book a room</a></div>
    </div>
  );
}

export function SkiWidget({ data }: { data: SkiLive }) {
  const [sel, setSel] = useState<string | null>(null);
  const t = data.today;
  // Every ski day a live package covers (the days between check-in and check-out), and the stays that cover it.
  const deals = new Map<string, Stay[]>();
  const skiDays = (o: LiveOffer, d: LiveDate) => Array.from({ length: Math.max(0, o.nights - 1) }, (_, k) => addDays(d.arrival, k + 1));
  for (const o of data.offers) for (const d of o.dates) for (const day of skiDays(o, d)) deals.set(day, [...(deals.get(day) ?? []), { o, d }]);
  // Stays no ticket on the rack reaches (further out, or the forecast is down): listed so they can still be booked.
  const shown = new Set(data.days.map((x) => x.date));
  const later: Stay[] = data.offers.flatMap((o) => o.dates.filter((d) => !skiDays(o, d).some((x) => shown.has(x))).map((d) => ({ o, d })));
  // The rack opens on the first package day, else on the first ticket.
  const day = data.days.find((x) => x.date === sel) ?? data.days.find((x) => deals.has(x.date)) ?? data.days[0];
  const stays = day ? deals.get(day.date) ?? [] : [];

  return (
    <div className={`skw ${ticketFont.variable}`}>
      <div className="skw-band">
        <div className="skw-admit" aria-hidden="true">{'Admit one · '.repeat(14)}</div>
        {t && (
          <div className="skw-top">
            <div className="skw-hello">
              <h3 className="skw-title">{t.headline}</h3>
              <p className="skw-line">{t.line}{t.tonight !== null && <b className="skw-tonight"> Tonight: about {t.tonight}″ on the way.</b>}</p>
            </div>
            <dl className="skw-stats">
              {/* A number we don't have is left off, never shown as a dash. */}
              {t.lastNight !== null && <div className="skw-stat"><dt>Last night</dt><dd>{inches(t.lastNight)}</dd></div>}
              {t.depth !== null && <div className="skw-stat"><dt>On the ground</dt><dd>{inches(t.depth)}</dd></div>}
              {t.gust !== null && <div className="skw-stat"><dt>Top gust{t.when === 'tomorrow' ? ', tomorrow' : ''}</dt><dd>{t.gust} mph</dd></div>}
            </dl>
          </div>
        )}
        {day && (
          <>
            <p className="skw-band__head">
              <b>Every day’s a deal.</b>
              <span>
                {deals.size > 0
                  ? 'Stamped days come with lift tickets. Every other day, our promo code takes money off yours.'
                  : 'Our Palisades Tahoe promo code takes money off your lift tickets, any day.'} Tap a ticket.
              </span>
            </p>
            <div className="skw-rail" role="group" aria-label="Snow and weather, day by day">
              {data.days.map((x) => (
                <button key={x.date} type="button" className={ticketClass(x, deals.has(x.date))} aria-pressed={x.date === day.date} onClick={() => setSel(x.date)}>
                  <TicketFace x={x} deal={deals.has(x.date)} />
                </button>
              ))}
            </div>
            <div className="skw-drawer" aria-live="polite">
              <div className="skw-day">
                <b>{W[wd(day.date)]} · {MON[ymd(day.date)[1] - 1]} {ymd(day.date)[2]}</b>
                <p>{dayLine(day)}</p>
              </div>
              <div className="skw-how">
                {stays.length > 0 ? stays.map((s) => <StayRow key={`${s.o.id}-${s.d.arrival}`} {...s} />) : <CodeRow />}
              </div>
            </div>
          </>
        )}
        {later.length > 0 && (
          <div className="skw-drawer skw-drawer--list">
            <div className="skw-how">
              {later.map((s) => <StayRow key={`${s.o.id}-${s.d.arrival}`} {...s} />)}
            </div>
          </div>
        )}
        <p className="skw-foot">
          {day && <>
            Each ticket: new snow from 6 PM the night before (dark) through the ski day (light), the day&apos;s high and the top gust, from the National
            Weather Service forecast for the upper mountain{data.days.some((d) => d.est) ? '; a ticket with a dashed edge is our estimate from NOAA’s GFS model (snow at 10 inches per inch of water; its high moved up to the upper mountain)' : ''}.
            Last night&apos;s snow and the snow on the ground are measured at the USDA&apos;s Squaw Valley G.C. SNOTEL station, at 8,010 ft.{' '}
          </>}
          {data.offers.length > 0 && <>Package ski days are the days between check-in and check-out. </>}
          We aren&apos;t God and can&apos;t promise weather.
        </p>
      </div>
    </div>
  );
}
