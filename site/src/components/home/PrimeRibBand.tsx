'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Lines } from '@/components/fl/Lines';
import { usePrimeRib } from '@/components/usePrimeRib';
import { photos } from '@/content/photos';
import { business } from '@/content/site';
import { nightTab, ordersOpenLabel, primeRib, primeRibPrices, primeRibWays, whenLabel } from '@/content/prime-rib';

/** Thursday Night Carve under the home page hero (content/prime-rib.ts), in the turkey band's card. Shows
 *  the two days before a night and on the night; the order button on the night itself. */
export function PrimeRibBand() {
  const { phase, night, ordering } = usePrimeRib();
  if (!night || !(phase === 'soon' || phase === 'today' || phase === 'open')) return null;
  const tonight = phase !== 'soon';
  const orderOnline = tonight && primeRib.onlineOrdering;
  const tab = nightTab(night);
  return (
    <section className="section hm-turkey" id="prime-rib" aria-labelledby="prime-rib-h">
      <div className="container">
        <div className="hm-turkey__card" data-reveal>
          <Link className="frame hm-turkey__photo" href="/prime-rib" tabIndex={-1} aria-hidden="true">
            <Image src={photos.fireplaceRoom.src} alt="" fill sizes="(max-width: 860px) 100vw, 52vw" />
            <span className="hm-next__date"><b>{tab.num}</b><span>{tab.month}</span></span>
          </Link>
          <div className="hm-turkey__body">
            <p className="label label--accent">Thursday Night Carve</p>
            <Lines as="h2" id="prime-rib-h" className="display-m hm-turkey__title" delay={150} lines={['Prime rib,', <em key="w">Thursday night.</em>]} />
            <p className="hm-turkey__plate">Slow-roasted prime rib, carved to order. About {primeRib.plates} a night.</p>
            <p className="hm-turkey__when">{whenLabel(phase, night)}</p>
            <div className="hm-turkey__price">
              <ul className="hm-turkey__prices">
                {primeRibPrices().map((p) => <li key={p.label}>{p.label}: <em>{p.price}</em></li>)}
              </ul>
              <p className="hm-turkey__fine">{primeRib.finePrint}</p>
            </div>
            <p className="hm-turkey__ways">{primeRibWays()}.</p>
            <div className="btn-row">
              {orderOnline ? (
                <>
                  {ordering
                    ? <a className="btn" href={primeRib.orderUrl}>Order takeout or delivery</a>
                    : <span className="btn btn--wait" aria-disabled="true">{ordersOpenLabel}</span>}
                  <Link className="btn btn--ghost" href="/prime-rib">Details</Link>
                </>
              ) : (
                <>
                  <Link className="btn" href="/prime-rib">Details</Link>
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
