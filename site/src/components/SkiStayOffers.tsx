import { bookingCenterUrl } from '@/lib/bookingcenter';
import { dbReady } from '@/lib/db/pool';
import { todayInTahoe } from '@/lib/events/recurrence';
import { skiForecast } from '@/lib/skistay/forecast';
import { addDays, dollars, GUEST_CAP_NOTE } from '@/lib/skistay/policy';
import { bookableNow, listOffers, type Offer } from '@/lib/skistay/store';
import { SkiForecastStrip } from './SkiForecastStrip';

// Live Ski & Stay offers on /stay/packages. Shows nothing when there's no live offer, the database isn't
// set up, or anything goes wrong: the rest of the page never depends on it. Booking happens on
// BookingCenter, through the offer's promo code, where the package is priced at that day's full room rate
// plus the tickets. So this card states the parts (room at our regular rate, tickets at their price) and
// never a total or a saving it can't check.

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return { wd: new Date(Date.UTC(y, m - 1, dd)).getUTCDay(), m, dd };
};
const longDay = (d: string) => {
  const p = parts(d);
  return `${DAY[p.wd]}, ${MON[p.m - 1]} ${p.dd}`;
};
const shortDay = (d: string) => {
  const p = parts(d);
  return `${SHORT[p.wd]} ${MON[p.m - 1]} ${p.dd}`;
};

function OfferCard({ o, arrivals, left }: { o: Offer; arrivals: string[]; left: number }) {
  const skiDays = o.nights - 1;
  const people = o.guestsPerRoom === 2 ? 'two' : 'one';
  const first = arrivals[0];
  return (
    <article className="card sty-package" data-reveal>
      <div className="card__body">
        <p className="label label--accent">Ski &amp; Stay{left <= 2 ? ` · ${left} left` : ''}</p>
        <h3 className="display-m">{o.title}</h3>
        {o.blurb && <p className="lede">{o.blurb}</p>}
        <ul className="sty-ski-facts">
          <li>{o.roomLabel} for {people}, {o.nights} nights, at our regular rate.</li>
          <li>
            {o.ticketsPerUnit} Palisades Tahoe lift ticket{o.ticketsPerUnit > 1 ? 's' : ''} ({skiDays === 1 ? 'one ski day' : `${skiDays} ski days`}{o.guestsPerRoom === 2 ? ' each' : ''}) at {dollars(o.ticketPriceCents)} a ticket, waiting at the front desk.
          </li>
          <li>Check in from 3 PM the night before you ski. {arrivals.length === 1 ? `Arrive ${longDay(first)}, ski ${longDay(addDays(first, 1))}${skiDays > 1 ? ' on' : ''}, head home ${longDay(addDays(first, o.nights))}.` : 'Pick your arrival below.'}</li>
        </ul>
        <p className="btn-row">
          {arrivals.map((d) => (
            <a key={d} className="btn" href={bookingCenterUrl({ checkIn: d, checkOut: addDays(d, o.nights), roomType: o.roomTypes[0], promo: o.promo.toLowerCase() })}>
              {arrivals.length === 1 ? 'Book it' : `Arrive ${shortDay(d)}`}
            </a>
          ))}
        </p>
        <p className="sty-ski-fine">
          Code {o.promo} is already applied on the booking page. {o.guestsPerRoom === 2 ? GUEST_CAP_NOTE : 'For one guest.'} Ski days are the days between check-in and check-out.
        </p>
      </div>
    </article>
  );
}

export async function SkiStayOffers() {
  try {
    if (!(await dbReady())) return null;
    const today = todayInTahoe();
    const offers = (await listOffers(['live']))
      .map((o) => ({ o, ...bookableNow(o, today) }))
      .filter((x) => x.ok);
    if (!offers.length) return null;
    const forecast = await skiForecast(addDays(today, 1)).catch(() => null);
    const skiDays = new Set(offers.flatMap(({ o, arrivals }) => arrivals.flatMap((a) => Array.from({ length: o.nights - 1 }, (_, i) => addDays(a, i + 1)))));
    return (
      <section className="section section--frost" id="ski-deal" aria-labelledby="ski-deal-h">
        <div className="container">
          <div className="section-head">
            <p className="label label--accent" data-reveal>Right now</p>
            <h2 id="ski-deal-h" className="display-l">Lift tickets, <em>sorted.</em></h2>
          </div>
          <div className="stack-l">
            {offers.map(({ o, arrivals, left }) => <OfferCard key={o.id} o={o} arrivals={arrivals} left={left} />)}
          </div>
          {forecast && <SkiForecastStrip forecast={forecast} skiDays={skiDays} />}
        </div>
      </section>
    );
  } catch (e) {
    console.error('ski offers:', e instanceof Error ? e.message : e);
    return null;
  }
}
