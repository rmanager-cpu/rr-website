import { Lines } from '@/components/fl/Lines';
import { shortStayNights } from '@/lib/bookingcenter/short-stays';
import { ShortStayBook } from './ShortStayBook';

// Short stays on /stay/packages: the nights in the next month that MyPMS has opened to a one-night stay (the GAP
// rate plans), live from BookingCenter. The section is simply absent when none are open, or when BookingCenter
// doesn't answer: nothing else on the page depends on it. COPY IS A DRAFT until management okays it.

const SHOW = 8;
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });
const monthDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

export async function ShortStays() {
  const nights = (await shortStayNights()).slice(0, SHOW);
  if (!nights.length) return null;
  return (
    <section className="section section--frost" id="short-stays" aria-labelledby="short-h">
      <div className="container">
        <div className="section-head">
          <p className="label label--accent" data-reveal>Short stays</p>
          <Lines id="short-h" className="display-l" lines={['Just one night?', <em key="d">Done.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="150">
            Most nights here have a two-night minimum. Not these. They’re the gaps between other bookings, open to a single night.
          </p>
        </div>
        <div className="sst-grid">
          {nights.map((n) => (
            <article className="card sst-night" key={n.night} data-reveal>
              <div className="card__body">
                <p className="sst-night__date"><span>{weekday(n.night)}</span> <b>{monthDay(n.night)}</b></p>
                <ul className="sst-rooms">
                  {n.rooms.map((r) => (
                    <li key={r.plan}>
                      <div className="sst-room__what">
                        <b>{r.roomName}</b>
                        <small>{r.left === 1 ? 'Last one' : `${r.left} left`}</small>
                      </div>
                      <div className="sst-room__price">
                        <b>{usd(r.afterTax)}</b>
                        <small>one night, with tax</small>
                        {r.deposit !== null && <small>{usd(r.deposit)} to book</small>}
                      </div>
                      <ShortStayBook
                        night={n.night} checkOut={n.checkOut} roomType={r.roomType} plan={r.plan}
                        adults={Math.max(1, Math.min(2, r.sleeps))} afterTax={r.afterTax} deposit={r.deposit}
                        label={`Book ${monthDay(n.night)}`}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
        <p className="sst-note small" data-reveal>Book opens our secure checkout in a new tab. Want a different night? <a className="text-link" href="#book">Search your dates</a>.</p>
      </div>
    </section>
  );
}
