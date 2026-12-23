import Image from 'next/image';
import { business } from '@/content/site';
import { skiPackageWeeks } from '@/lib/skistay/packages';
import { SkiPackages } from './SkiPackages';
import { ticketFont } from './SkiTicket';
import './ski-packages.css';

// Ski & Stay on /stay/packages, front and center under the hero (Alex, Dec 22 2026, replacing the weather
// calendar): every guest's lift ticket promo code, then the package wizard with only the weeks, nights and rooms
// BookingCenter has open for a package. With no package open, the promo code still shows.
//
// Its own look, apart from the rest of the site (Alex, Dec 22): the gondola photo behind it, bright ski oranges,
// yellows (pink only as a small accent), and plain words that Palisades Tahoe and Alpine Meadows are the same resort.
//
// The promo code itself is never printed (Alex): guests get it from the front desk once they've booked.
// Discounts as Palisades Tahoe's partner page gave them on Dec 22, 2026: up to 40% Sunday to Friday, 35%
// Saturdays, 20% holidays, online by 11:59 PM the night before, not at the ticket window.

export function LiftTicketCode() {
  return (
    <div className="skp-code">
      <div className="skp-code__coupon" aria-hidden="true"><b>Up to 40% off</b><small>Lift tickets</small></div>
      <div className="skp-code__what">
        <h3>Every guest gets our Palisades Tahoe promo code.</h3>
        <p>
          Staying with us, package or not? Our partner code takes up to 40% off daily lift tickets Sunday to Friday,
          35% on Saturdays and 20% on holidays. Buy your tickets online by 11:59 PM the night before you ski; the
          discount isn’t offered at the ticket window. Book your room, then ask the front desk for the code.
        </p>
        <p className="skp-code__links">
          <a href="#book">Book a room</a> · <a href={'tel:' + business.phoneE164}>Call {business.phone}</a>
        </p>
      </div>
    </div>
  );
}

function fmt(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

export async function SkiStayOffers() {
  const { weeks, forecast } = await skiPackageWeeks();
  const snow = weeks.find((w) => w.snow)?.snow ?? null;
  return (
    <section className={`section section--dark skp-section ${ticketFont.variable}`} id="ski-deal" aria-labelledby="ski-deal-h" data-forecast={forecast}>
      <div className="skp-backdrop" aria-hidden="true">
        <Image src="/photos/home/wash-gondola.jpg" alt="" fill sizes="100vw" quality={70} />
      </div>
      <div className="container">
        <div className="skp-head">
          <p className="skp-kicker">Ski &amp; Stay packages</p>
          <h2 id="ski-deal-h" className="skp-title">Ski Palisades Tahoe. <em>Lift tickets, sorted.</em></h2>
          <div className="skp-same">
            <Image className="skp-same__logo" src="/art/palisades-tahoe-logo.svg" alt="Palisades Tahoe" width={211} height={56} />
            <p>
              <b>Palisades Tahoe and Alpine Meadows are the same resort.</b> Alpine Meadows is one of its two bases
              (Olympic Valley is the other), and it’s minutes up the road from us. One lift ticket skis both.
            </p>
          </div>
          {weeks.length > 0 && (
            <p className="skp-lede">Your room and lift tickets in one booking. Pick a week, a night and a room. Your tickets wait at the front desk.</p>
          )}
        </div>
        <LiftTicketCode />
        {weeks.length > 0 ? (
          <>
            <SkiPackages weeks={weeks} />
            <p className="skp-foot">
              Only package nights with a room open are shown. One lift ticket is one skier for one day, and your ski days
              are the days between check-in and check-out.
              {snow && <>
                {' '}Snow forecast for the upper mountain:
                {snow.nwsThrough && <> the National Weather Service through {fmt(snow.nwsThrough)}{snow.estimate ? ', then' : '.'}</>}
                {snow.estimate && <> our estimate from NOAA’s long-range GFS model, at ten inches of snow per inch of water. Long-range forecasts change.</>}
                {' '}We aren’t God and can’t promise weather.
              </>}
            </p>
          </>
        ) : (
          <p className="skp-none">No Ski &amp; Stay packages are open right now. The promo code works every night you stay.</p>
        )}
      </div>
    </section>
  );
}
