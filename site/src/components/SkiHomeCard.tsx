'use client';

import Link from 'next/link';
import { arrivalsText, usd, useSkiLive } from './useSkiLive';
import './ski-widget.css';

/** A small Ski & Stay card for the home page, on only when management switches it on (/admin/ski) and a deal is
 *  live. Snow on the ground is measured (SNOTEL, 8,010 ft); the price is the live all-in total. */
export function SkiHomeCard() {
  const deal = useSkiLive();
  if (!deal?.on || !deal.home) return null;
  return (
    <section className="section section--snow" aria-label="Ski and Stay deal">
      <div className="container">
        <div className="skw-mini">
          {deal.snowInches ? (
            <div><span className="big">{deal.snowInches}″</span><small>on the ground at 8,010 ft</small></div>
          ) : <div />}
          <div>
            <h3>Ski &amp; Stay: {deal.nights} nights + {deal.tickets} Palisades lift ticket{deal.tickets > 1 ? 's' : ''}</h3>
            <p>Arrive {arrivalsText(deal.firstArrival, deal.lastArrival)}{deal.fromCents !== null ? ` · ${usd(deal.fromCents)} all in` : ''}</p>
          </div>
          <Link className="btn" href="/stay/packages#ski-deal">See the deal</Link>
        </div>
      </div>
    </section>
  );
}
