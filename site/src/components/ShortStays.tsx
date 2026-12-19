import { Lines } from '@/components/fl/Lines';
import { shortStayArrivals } from '@/lib/bookingcenter/short-stays';
import { ShortStayBook } from './ShortStayBook';

// Short stays on /stay/packages: the one- and two-night stays MyPMS has opened in the next month (the GAP rate
// plans), live from BookingCenter, grouped by arrival date. The section is simply absent when none are open, or
// when BookingCenter doesn't answer: nothing else on the page depends on it. COPY IS A DRAFT until management
// okays it.

const SHOW = 8;
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });
const monthDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const nightsLabel = (n: number) => (n === 1 ? '1 night' : `${n} nights`);

export async function ShortStays() {
  const arrivals = (await shortStayArrivals()).slice(0, SHOW);
  if (!arrivals.length) return null;
  return (
    <section className="section section--frost" id="short-stays" aria-labelledby="short-h">
      <div className="container">
        <div className="section-head">
          <p className="label label--accent" data-reveal>Short stays</p>
          <Lines id="short-h" className="display-l" lines={['A night or two?', <em key="d">Done.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="150">
            Most stays here come with a minimum. Not these. They’re the gaps between other bookings, open for one night or two.
          </p>
        </div>
        <div className="sst-grid">
          {arrivals.map((a) => (
            <article className="card sst-night" key={a.arrival} data-reveal>
              <div className="card__body">
                <p className="sst-night__date"><span>Arrive {weekday(a.arrival)}</span> <b>{monthDay(a.arrival)}</b></p>
                <ul className="sst-rooms">
                  {a.rooms.map((r) => {
                    const left = Math.max(...r.options.map((o) => o.left));
                    return (
                      <li key={r.roomType}>
                        <div className="sst-room__what">
                          <b>{r.roomName}</b>
                          <small>{left === 1 ? 'Last one' : `${left} left`}</small>
                        </div>
                        <div className="sst-options">
                          {r.options.map((o) => (
                            <div className="sst-option" key={o.nights}>
                              <span className="sst-option__n">{nightsLabel(o.nights)}</span>
                              <div className="sst-room__price">
                                <b>{usd(o.afterTax)}</b>
                                <small>with tax{o.deposit !== null && <> · {usd(o.deposit)} to book</>}</small>
                              </div>
                              <ShortStayBook
                                checkIn={a.arrival} checkOut={o.checkOut} roomType={r.roomType} plan={r.plan}
                                adults={Math.max(1, Math.min(2, r.sleeps))} afterTax={o.afterTax} deposit={o.deposit}
                                label="Book"
                                ariaLabel={`Book ${r.roomName}, ${nightsLabel(o.nights)} from ${monthDay(a.arrival)}`}
                              />
                            </div>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </article>
          ))}
        </div>
        <p className="sst-note small" data-reveal>Book opens our secure checkout in a new tab. Want different dates? <a className="text-link" href="#book">Search your dates</a>.</p>
      </div>
    </section>
  );
}
