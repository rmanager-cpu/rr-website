import Image from 'next/image';
import Link from 'next/link';
import { Lines } from '@/components/fl/Lines';
import { photos } from '@/content/photos';
import { takeout } from '@/content/takeout';

/** The takeout and delivery band on the home page (content/takeout.ts): a white card on the Palisades wash,
 *  a plate on one side, "Did you know we deliver?" and the way to order on the other. Shows while takeout is
 *  on; turning `takeout.on` off takes it down with the rest. The delivery fee always sits with the fine print. */
export function TakeoutBand() {
  if (!takeout.on) return null;
  return (
    <section className="section hm-togo" id="takeout" aria-labelledby="togo-home-h">
      <div className="container">
        <div className="hm-togo__card" data-reveal>
          <div className="frame hm-togo__photo">
            <Image src={photos.ravioli.src} alt={photos.ravioli.alt} fill sizes="(max-width: 860px) 100vw, 46vw" />
          </div>
          <div className="hm-togo__body">
            <p className="label label--accent">Takeout &amp; delivery</p>
            <Lines as="h2" id="togo-home-h" className="display-m hm-togo__title" delay={150} lines={['Did you know', <em key="w">we deliver?</em>]} />
            <p className="hm-togo__line">Dinner off the river, brought to your door or ready for pickup. Order online nightly from {takeout.opensLabel}.</p>
            <div className="hm-togo__price">
              <p>Delivery from ${takeout.deliveryFrom}, a little more past 6 miles.</p>
              <p className="hm-togo__fine">{takeout.finePrint}</p>
            </div>
            <div className="btn-row">
              <a className="btn" href={takeout.orderUrl}>Order online</a>
              <Link className="btn btn--ghost" href="/dine/menus/dinner">See the dinner menu</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
