import { skiLive, skiWeatherOnly } from '@/lib/skistay/live';
import { SkiWidget } from './SkiWidget';

// The Ski & Stay widget on /stay/packages, front and center under the hero, on a dark ember band (management, Dec 5): the week as
// lift tickets, each saying how to get lift tickets that day (a live package's all-in price, or the promo
// code). With no live package, or before the ski tables exist, the rack still shows with the promo code on
// every day. Shows nothing when the forecast doesn't answer or anything goes wrong: the rest of the page
// never depends on it. The all-in price is BookingCenter's live room total with
// tax plus the lift tickets; where BookingCenter doesn't answer, the card states the parts and no total.

export async function SkiStayOffers() {
  try {
    const data = (await skiLive().catch(() => null)) ?? (await skiWeatherOnly());
    if (!data) return null;
    return (
      <section className="section section--ember" id="ski-deal" aria-labelledby="ski-deal-h">
        <div className="container">
          <div className="section-head">
            <p className="label label--accent" data-reveal>Right now</p>
            <h2 id="ski-deal-h" className="display-l">Lift tickets, <em>sorted.</em></h2>
          </div>
          <SkiWidget data={data} />
        </div>
      </section>
    );
  } catch (e) {
    console.error('ski offers:', e instanceof Error ? e.message : e);
    return null;
  }
}
