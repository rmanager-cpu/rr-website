'use client';

import Link from 'next/link';
import type { SkiLiveSummary } from '@/app/api/ski/live/route';
import { PalisadesLogo, TicketFace, riderPoses, ticketClass, ticketFont } from './SkiTicket';
import { arrivalsText, skiPriceLine, useSkiLive } from './useSkiLive';
import './ski-widget.css';

/** The Ski & Stay banner on the home page: the day's headline, the live package in a line, and the next four
 *  days as lift tickets, in the look of the rack on /stay/packages. On only when management switches it on
 *  (/admin/ski) and a package is live. */
export function SkiHomeBanner({ deal }: { deal: Extract<SkiLiveSummary, { on: true }> }) {
  const rack = deal.rack;
  const covered = new Set(rack?.dealDays ?? []);
  const poses = riderPoses(rack?.days ?? [], (date) => covered.has(date));
  return (
    <div className={`skw skw-home ${ticketFont.variable}`}>
      <div className="skw-home__say">
        <div className="skw-home__intro">
          <p className="skw-home__kicker">Ski &amp; Stay{deal.snowInches ? ` · ${deal.snowInches}″ on the mountain` : ''}</p>
          <PalisadesLogo />
        </div>
        <h3 className="skw-title">{rack?.headline ?? 'Ski all day. Sleep at the Ranch.'}</h3>
        <p className="skw-line">
          <b>{skiPriceLine(deal)}.</b>{' '}
          Arrive {arrivalsText(deal.firstArrival, deal.lastArrival)}. Any other day, our promo code takes money off your lift tickets.
        </p>
        <Link className="btn" href="/stay/packages#ski-deal">See the week</Link>
      </div>
      {rack && (
        <div className="skw-rail skw-rail--mini" role="group" aria-label="Snow and weather, the next four days">
          {rack.days.map((x) => (
            <div key={x.date} className={ticketClass(x, covered.has(x.date))}>
              <TicketFace x={x} deal={covered.has(x.date)} riderPose={poses.get(x.date)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SkiHomeCard() {
  const deal = useSkiLive();
  if (!deal?.on || !deal.home) return null;
  return (
    <section className="section section--snow" aria-label="Ski and Stay deal">
      <div className="container"><SkiHomeBanner deal={deal} /></div>
    </section>
  );
}
