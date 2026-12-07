'use client';

import { useState } from 'react';
import { BookingWizard } from '@/components/booking/BookingWizard';
import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { addDays } from '@/lib/bookingcenter';
import { shortDate } from '@/components/booking/live';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import type { LiveDate, LiveOffer, SkiLive } from '@/lib/skistay/live';
import { inches, type DayTicket, type Mood } from '@/lib/skistay/widget';
import { MON, PalisadesLogo, TicketFace, W, riderPoses, ticketClass, ticketFont, wd, ymd } from './SkiTicket';
import './ski-widget.css';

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
  const split = t.night !== null && t.day !== null ? ` (${t.night}″ overnight, ${t.day}″ during the ski day)` : '';
  const snow = t.total > 0 ? `${t.est ? 'About ' : ''}${t.total}″ of new snow${split}.` : DRY_DAY[t.mood];
  const facts = [t.hiF !== null ? `High ${t.est ? 'about ' : ''}${t.hiF}°` : null, t.gust !== null ? `gusts ${t.gust}` : null].filter(Boolean).join(', ');
  return [snow, facts ? `${facts}.` : null, t.est ? 'Our estimate, this far out.' : null].filter(Boolean).join(' ');
}

/** A package stay: what it is, its all-in price, and the button that books it. */
function StayRow({ o, d }: Stay) {
  if (o.release) return <BookingWizard checkIn={d.arrival} checkOut={d.checkOut} rackOffer={o} />;
  const q = d.quote;
  const people = o.guestsPerRoom === 2 ? 'two' : 'one';
  const tickets = `${o.ticketsPerUnit} ticket${o.ticketsPerUnit > 1 ? 's' : ''} × ${usd(o.ticketPriceCents)}`;
  const stay = range(d.arrival, d.checkOut);
  const details = {
    source: 'rack' as const, releaseId: o.id, guests: o.guestsPerRoom,
    tickets: o.ticketsPerUnit, ticketPrice: o.ticketPriceCents / 100,
    roomAfterTax: q ? q.roomCents / 100 : undefined, total: q ? q.allInCents / 100 : undefined,
  };
  const lines = d.cart ? [{ plan: d.cart.plan, rooms: 1, adults: o.guestsPerRoom }] : [];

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
        <BookingCenterLink
          className="btn"
          details={details} lines={lines}
          href={d.href}
          onClick={(e) => {
            const c = d.cart;
            if (!c) return; // no package plan: the link opens BookingCenter's results, as before
            e.preventDefault();
            bookOnBookingCenter({ checkIn: d.arrival, checkOut: d.checkOut, roomType: c.roomType, promo: c.promo, details, lines });
          }}
        >
          Book {stay}
        </BookingCenterLink>
        {d.cart && <small>Opens our secure checkout in a new tab.</small>}
      </div>
    </div>
  );
}

/** Any other day: the promo code, as a coupon. The code itself is never printed. */
function CodeRow({ day }: { day: string }) {
  const query = new URLSearchParams({ checkin: addDays(day, -1), checkout: addDays(day, 1) });
  return (
    <div className="skw-stay">
      <div className="skw-coupon"><b>Promo code</b><small>Lift tickets for less</small></div>
      <div className="skw-stay__what">
        <p><b>Lift tickets cost less with our Palisades Tahoe promo code.</b> Book any room for this day and ask us for the code. You buy your own lift tickets online, at a discount.</p>
      </div>
      <div className="skw-stay__price"><a className="btn skw-btn--plain" href={'/stay/rooms?' + query + '#finder'}>Book a room</a></div>
    </div>
  );
}

export function SkiWidget({ data }: { data: SkiLive }) {
  const [sel, setSel] = useState<string | null>(null);
  const t = data.today;
  // Each rack ticket means the first ski day of one stay.
  const deals = new Map<string, Stay[]>();
  for (const o of data.offers) for (const d of o.dates) {
    const day = addDays(d.arrival, 1);
    deals.set(day, [...(deals.get(day) ?? []), { o, d }]);
  }
  const poses = riderPoses(data.days, (date) => deals.has(date));
  const forecastDates = data.days.map((x) => x.date);
  const extraDates = [...deals.keys()].filter((date) => !forecastDates.includes(date)).sort();
  const activeDate = sel ?? forecastDates.find((date) => deals.has(date)) ?? extraDates[0] ?? forecastDates[0];
  const day = data.days.find((x) => x.date === activeDate);
  const stays = deals.get(activeDate) ?? [];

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
              {t.depth !== null && <div className="skw-stat"><dt>On the mountain</dt><dd>{inches(t.depth)}</dd></div>}
              {t.gust !== null && <div className="skw-stat"><dt>Top gust{t.when === 'tomorrow' ? ', tomorrow' : ''}</dt><dd>{t.gust} mph</dd></div>}
            </dl>
          </div>
        )}
        {activeDate && (
          <>
            <p className="skw-band__head">
              <b>Lift ticket calendar</b>
              <PalisadesLogo />
              <span>
                {deals.size > 0
                  ? 'Orange tickets have lift ticket packages. On every other day, ask for our Palisades Tahoe promo code to save on lift tickets.'
                  : 'Our Palisades Tahoe promo code takes money off your lift tickets, any day.'} Tap a ticket.
              </span>
            </p>
            <div className="skw-rail" role="group" aria-label="Snow and weather, day by day">
              {data.days.map((x) => (
                <button key={x.date} type="button" className={ticketClass(x, deals.has(x.date))} aria-pressed={x.date === activeDate} onClick={() => setSel(x.date)}>
                  <TicketFace x={x} deal={deals.has(x.date)} riderPose={poses.get(x.date)} />
                </button>
              ))}
            </div>
            {extraDates.length > 0 && <div className="skw-extra" role="group" aria-label="More package ski days">
              {extraDates.map((date) => <button className="btn btn--sm" type="button" key={date} aria-pressed={activeDate === date} onClick={() => setSel(date)}>{shortDate(date)} · Lift Ticket Package available</button>)}
            </div>}
            <div className="skw-drawer">
              <div className="skw-day">
                <b>{W[wd(activeDate)]} · {MON[ymd(activeDate)[1] - 1]} {ymd(activeDate)[2]}</b>
                {day && <p>{dayLine(day)}</p>}
              </div>
              <div className="skw-how">
                {stays.length > 0 ? stays.map((s) => <StayRow key={`${s.o.id}-${s.d.arrival}`} {...s} />) : <CodeRow day={activeDate} />}
              </div>
            </div>
          </>
        )}
        <p className="skw-foot">
          {day && <>
            Each ticket counts inches of new snow from 6 PM the night before through the ski day. The National Weather Service forecasts snow, highs and gusts for the upper mountain.{' '}
            {data.days.some((d) => d.est) && <>Dashed tickets use our estimates from NOAA’s GFS model, with ten inches of snow per inch of water and the high adjusted for elevation. </>}
            The USDA&apos;s Squaw Valley G.C. SNOTEL station measures overnight snow and snow depth on the mountain at 8,010 ft.{' '}
          </>}
          {data.offers.length > 0 && <>Package ski days are the days between check-in and check-out. </>}
          We aren&apos;t God and can&apos;t promise weather.
        </p>
      </div>
    </div>
  );
}
