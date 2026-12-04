import { skiLive } from '@/lib/skistay/live';
import { SkiWidget } from './SkiWidget';

// Live Ski & Stay offers on /stay/packages, in the Ski & Stay widget (weather, then the deal with an all-in
// price per date). Shows nothing when there's no live offer, the database isn't set up, or anything goes
// wrong: the rest of the page never depends on it. The all-in price is BookingCenter's live room total with
// tax plus the lift tickets; where BookingCenter doesn't answer, the card states the parts and no total.

export async function SkiStayOffers() {
  try {
    const data = await skiLive();
    if (!data) return null;
    return (
      <section className="section section--frost" id="ski-deal" aria-labelledby="ski-deal-h">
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
