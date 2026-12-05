'use client';

import Link from 'next/link';
import type { SkiLiveSummary } from '@/app/api/ski/live/route';
import { ticketFont } from './SkiTicket';
import { arrivalsText, usd, useSkiLive } from './useSkiLive';
import './ski-widget.css';

/** The lift-ticket strip on /stay, under the hero: a coupon, one sentence, and the way to the rack on
 *  /stay/packages. There whenever the rack is (a live package, or just the forecast): every day has a deal on
 *  lift tickets, the package's own or the promo code. The code itself is never printed. */
export function SkiStayStripView({ deal }: { deal: SkiLiveSummary }) {
  return (
    <div className={`skw skw-strip ${ticketFont.variable}`}>
      <div className="skw-coupon"><b>Lift ticket deals</b><small>Every day you stay</small></div>
      <p>
        <b>Skiing Palisades Tahoe?</b>{' '}
        {deal.on
          ? <>Ski &amp; Stay is on: {deal.nights} nights + {deal.tickets} lift ticket{deal.tickets > 1 ? 's' : ''}{deal.fromCents !== null ? `, ${usd(deal.fromCents)} all in` : ''}, arriving {arrivalsText(deal.firstArrival, deal.lastArrival)}. Any other day, our promo code takes money off your lift tickets.</>
          : <>Our promo code takes money off your lift tickets, any day you stay.</>}
        {deal.snowInches ? ` ${deal.snowInches}″ on the ground right now.` : ''}
      </p>
      <Link className="btn" href="/stay/packages#ski-deal">See the week</Link>
    </div>
  );
}

export function SkiStayStrip() {
  const deal = useSkiLive();
  if (!deal || (!deal.on && !deal.rack)) return null;
  return (
    <section className="section section--frost section--tight" aria-label="Lift ticket deals">
      <div className="container"><SkiStayStripView deal={deal} /></div>
    </section>
  );
}
