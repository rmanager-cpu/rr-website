import Image from 'next/image';
import { Lines } from '@/components/fl/Lines';
import { photos } from '@/content/photos';
import { business, fullAddress } from '@/content/site';
import { nightLabel, ordersOpen, ordersOpenLabel, primeRib, primeRibPrices, primeRibWays, whenLabel, type PrimeRibNight, type PrimeRibPhase } from '@/content/prime-rib';
import './turkey-plate.css';

const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${business.name}, ${fullAddress}`)}`;

/** Thursday Night Carve on /prime-rib (content/prime-rib.ts). The order button shows on the night itself,
 *  while online ordering is on; otherwise the phone number leads. Prices always by category, fine print under. */
export function PrimeRibPlate({ phase, night }: { phase: Exclude<PrimeRibPhase, 'off'>; night: PrimeRibNight }) {
  const tonight = phase === 'today' || phase === 'open';
  const orderOnline = tonight && primeRib.onlineOrdering;
  const others = primeRib.nights.filter((n) => n > night && !primeRib.soldOut.includes(n));
  return (
    <section className="section section--snow">
      <div className="container split">
        <div className="stack">
          <p className="label label--accent" data-reveal>Thursday Night Carve · {tonight ? 'Tonight' : nightLabel(night)}</p>
          <Lines as="h1" className="display-l" lines={['Prime rib,', <em key="w">Thursday night.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="150">
            Slow-roasted prime rib, carved to order, about {primeRib.plates} a night. In the dining room, pair it with {primeRib.pairing}. When it’s gone, it’s gone.
          </p>
          <div className="btn-row" data-reveal data-reveal-delay="200">
            {orderOnline && (ordersOpen(phase)
              ? <a href={primeRib.orderUrl} className="btn">Order takeout or delivery</a>
              : <span className="btn btn--wait" aria-disabled="true">{ordersOpenLabel}</span>)}
            <a href={`tel:${business.phoneE164}`} className={orderOnline ? 'btn btn--ghost' : 'btn'}>{business.phone}</a>
          </div>
          {!tonight && primeRib.onlineOrdering && <p className="small" data-reveal data-reveal-delay="250">Takeout and delivery orders open {nightLabel(night)} at 5 PM.</p>}
          <dl className="fl-facts" data-reveal data-reveal-delay="300">
            <div><dt>When</dt><dd>{whenLabel(phase, night)}{others.length ? `. Also ${others.map(nightLabel).join(', ')}.` : ''}</dd></div>
            <div>
              <dt>Price</dt>
              <dd className="tp-prices">
                {primeRibPrices().map((p) => <span key={p.label}>{p.label}: {p.price}</span>)}
                <small>{primeRib.finePrint}</small>
              </dd>
            </div>
            <div><dt>How</dt><dd>{primeRibWays()}</dd></div>
            <div><dt>Where</dt><dd><a className="text-link" href={mapsUrl} rel="noopener">{business.address.street}, {business.address.city}</a></dd></div>
          </dl>
        </div>
        <figure className="frame frame--tall frame--arch" style={{ width: '100%', maxWidth: 480, justifySelf: 'center' }} data-reveal="clip">
          <Image src={photos.fireplaceRoom.src} alt={photos.fireplaceRoom.alt} fill priority sizes="(max-width: 860px) 100vw, 45vw" />
        </figure>
      </div>
    </section>
  );
}
