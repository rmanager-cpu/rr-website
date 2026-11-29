import Image from 'next/image';
import { Lines } from '@/components/fl/Lines';
import { photos } from '@/content/photos';
import { business, fullAddress } from '@/content/site';
import { clockLabel, saleWeekday, turkeySale, turkeyWays, type TurkeyPhase } from '@/content/turkey';

const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${business.name}, ${fullAddress}`)}`;

/** The leftover-Thanksgiving plate (content/turkey.ts), from two days before the sale until it closes or
 *  sells out. The /turkey page and /dine/menus/order both show it; the caller works out the phase on every
 *  visit (force-dynamic), so "Order online" appears at opening time. */
export function TurkeyPlate({ phase }: { phase: Exclude<TurkeyPhase, 'off'> }) {
  const open = phase === 'open';
  const opens = clockLabel(turkeySale.opensAt);
  const day = phase === 'soon' ? saleWeekday() : 'Today';
  const when = open ? 'Serving now, until they’re gone' : `${day} from ${opens} until they’re gone`;
  const count = open ? `We started with about ${turkeySale.plates}.` : `There are about ${turkeySale.plates}.`;
  return (
    <section className="section section--snow">
      <div className="container split">
        <div className="stack">
          <p className="label label--accent" data-reveal>Leftover Thanksgiving · {day} only</p>
          <Lines as="h1" className="display-l" lines={['Thanksgiving,', <em key="w">one more time.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="150">
            The plate we served on Thanksgiving: {turkeySale.plate}. {count} When they’re gone, they’re gone.
          </p>
          <div className="btn-row" data-reveal data-reveal-delay="200">
            {open && <a href={turkeySale.orderUrl} className="btn">Order online</a>}
            <a href={`tel:${business.phoneE164}`} className={open ? 'btn btn--ghost' : 'btn'}>{business.phone}</a>
          </div>
          {!open && (
            <p className="small" data-reveal data-reveal-delay="250">Online ordering opens at {opens}: the Order online button shows up right here.</p>
          )}
          <dl className="fl-facts" data-reveal data-reveal-delay="300">
            <div><dt>When</dt><dd>{when}</dd></div>
            {turkeySale.price ? <div><dt>Price</dt><dd>${turkeySale.price} a plate for dine in and carryout</dd></div> : null}
            <div><dt>How</dt><dd>{turkeyWays().replace(/\.$/, '')}</dd></div>
            <div><dt>Where</dt><dd><a className="text-link" href={mapsUrl} rel="noopener">{business.address.street}, {business.address.city}</a></dd></div>
          </dl>
        </div>
        <figure className="frame frame--tall frame--arch" style={{ width: '100%', maxWidth: 480, justifySelf: 'center' }} data-reveal="clip">
          <Image src={photos.thanksgivingPlate.src} alt={photos.thanksgivingPlate.alt} fill priority sizes="(max-width: 860px) 100vw, 45vw" />
        </figure>
      </div>
    </section>
  );
}
