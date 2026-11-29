'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Lines } from '@/components/fl/Lines';
import { useTurkeyPhase } from '@/components/useTurkeyPhase';
import { photos } from '@/content/photos';
import { business } from '@/content/site';
import { clockLabel, saleDayTab, saleWeekday, turkeySale, turkeyWays } from '@/content/turkey';

/** The leftover-Thanksgiving band right under the home page hero (content/turkey.ts): a white card on the
 *  Palisades wash, the plate, the day and the way in. Like the bar along the bottom it works out the phase
 *  in the browser (and again every minute), so the cached home page never needs rebuilding: it points to
 *  /turkey and the phone, and from opening straight to Toast once online ordering is switched on. Off the
 *  rest of the year. */
export function TurkeyBand() {
  const { phase, online } = useTurkeyPhase();
  if (phase === 'off') return null;

  const orderOnline = phase === 'open' && online;
  const opens = clockLabel(turkeySale.opensAt);
  const day = phase === 'soon' ? saleWeekday() : 'Today';
  const when = phase === 'open' ? 'Serving now until they’re gone' : `${day === 'Today' ? 'From' : `${day} from`} ${opens} until they’re gone`;
  const tab = saleDayTab();

  return (
    <section className="section hm-turkey" id="turkey" aria-labelledby="turkey-h">
      <div className="container">
        <div className="hm-turkey__card" data-reveal>
          <Link className="frame hm-turkey__photo" href="/turkey" tabIndex={-1} aria-hidden="true">
            <Image src={photos.thanksgivingPlate.src} alt="" fill sizes="(max-width: 860px) 100vw, 52vw" />
            <span className="hm-next__date">
              <b>{tab.num}</b>
              <span>{tab.month}</span>
            </span>
          </Link>
          <div className="hm-turkey__body">
            <p className="label label--accent">{day} only</p>
            <Lines as="h2" id="turkey-h" className="display-m hm-turkey__title" delay={150} lines={['Thanksgiving,', <em key="w">one more time.</em>]} />
            <p className="hm-turkey__plate">The plate we served on Thanksgiving: {turkeySale.plate}.</p>
            <p className="hm-turkey__when">
              {when}
              {turkeySale.price ? <> · <em>${turkeySale.price}</em></> : null}
            </p>
            <p className="hm-turkey__ways">{turkeyWays(online)}</p>
            <div className="btn-row">
              {orderOnline ? (
                <>
                  <a className="btn" href={turkeySale.orderUrl}>Order online</a>
                  <Link className="btn btn--ghost" href="/turkey">Details</Link>
                </>
              ) : (
                <>
                  <Link className="btn" href="/turkey">Details</Link>
                  <a className="btn btn--ghost" href={`tel:${business.phoneE164}`}>{business.phone}</a>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
