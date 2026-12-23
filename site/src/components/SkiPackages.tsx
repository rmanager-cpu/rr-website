'use client';

import { useState } from 'react';
import { BookingWizard } from '@/components/booking/BookingWizard';
import { shortDate } from '@/components/booking/live';
import type { PackageWeek, WeekSnow } from '@/lib/skistay/package-weeks';
import './ski-packages.css';

// The Ski & Stay package wizard on /stay/packages (Alex, Dec 22 2026; it replaces the weather calendar): pick a
// package week, pick an arrival night, then the room and lift tickets. Only what BookingCenter will sell is here
// (lib/skistay/package-weeks.ts): arrivals with a package room open, and from each one only the stay lengths open.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};
/** "Jan 3–8", or "Jan 29–Feb 2" across a month. */
function span(a: string, b: string) {
  const x = parts(a), y = parts(b);
  return x.m === y.m ? `${MON[x.m - 1]} ${x.d}–${y.d}` : `${MON[x.m - 1]} ${x.d}–${MON[y.m - 1]} ${y.d}`;
}
const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const nightsText = (ns: number[]) => {
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return lo === hi ? `${lo} ${lo === 1 ? 'night' : 'nights'}` : ns.length === 2 ? `${lo} or ${hi} nights` : `${lo} to ${hi} nights`;
};

function SnowNote({ snow }: { snow: WeekSnow }) {
  const amount = `${snow.estimate ? 'About ' : ''}${snow.inches}″ of new snow forecast ${span(snow.from, snow.to)}`;
  return (
    <span className={snow.pow ? 'skp-snow skp-snow--pow' : 'skp-snow'}>
      {snow.pow && <span className="skp-pow"><span aria-hidden="true">❄ </span>Fresh pow</span>}
      <span>{amount}, the week before.</span>
    </span>
  );
}

function WeekCard({ w, on, pick }: { w: PackageWeek; on: boolean; pick: () => void }) {
  const first = w.arrivals[0].arrival;
  const last = w.arrivals[w.arrivals.length - 1].arrival;
  const outs = w.arrivals.flatMap((a) => a.stays.map((s) => s.checkOut)).sort();
  const lastOut = outs[outs.length - 1];
  const nights = [...new Set(w.arrivals.flatMap((a) => a.stays.map((s) => s.nights)))];
  const [base, ...cheaper] = w.prices;
  const left = w.release.ticketsLeft;
  return (
    <button type="button" className={`skp-week${w.snow?.pow ? ' skp-week--pow' : ''}`} aria-pressed={on} onClick={pick}>
      <span className="skp-week__dates">{span(first, lastOut)}</span>
      <span className="skp-week__line">Arrive {first === last ? WD[parts(first).wd] : `${WD[parts(first).wd]}–${WD[parts(last).wd]}`} · {nightsText(nights)}</span>
      <span className="skp-week__price">
        <b>{usd(base.ticketPriceCents)}</b> a lift ticket
        {cheaper.map((p) => <span key={p.fromNights}> · <b>{usd(p.ticketPriceCents)}</b> on {p.fromNights}+ nights</span>)}
      </span>
      {w.snow && <SnowNote snow={w.snow} />}
      {left <= 5 && <span className="skp-week__left">{left === 1 ? 'Last lift ticket' : `Only ${left} lift tickets left`}</span>}
    </button>
  );
}

export function SkiPackages({ weeks }: { weeks: PackageWeek[] }) {
  const [weekId, setWeekId] = useState(weeks[0]?.id ?? '');
  const week = weeks.find((w) => w.id === weekId) ?? weeks[0];
  const [arrival, setArrival] = useState(week?.arrivals[0]?.arrival ?? '');
  if (!week) return null;
  const a = week.arrivals.find((x) => x.arrival === arrival) ?? week.arrivals[0];

  return (
    <div className="skp">
      <div className="skp-step">
        <h3 className="skp-step__head"><span>1</span> Pick your week</h3>
        <div className="skp-weeks" role="group" aria-label="Ski and Stay package weeks">
          {weeks.map((w) => (
            <WeekCard key={w.id} w={w} on={w.id === week.id} pick={() => { setWeekId(w.id); setArrival(w.arrivals[0].arrival); }} />
          ))}
        </div>
      </div>
      <div className="skp-step">
        <h3 className="skp-step__head"><span>2</span> Pick your arrival night</h3>
        <div className="skp-nights" role="group" aria-label={`Arrival nights, ${span(week.arrivals[0].arrival, week.arrivals[week.arrivals.length - 1].arrival)}`}>
          {week.arrivals.map((x) => (
            <button key={x.arrival} type="button" className="skp-night" aria-pressed={x.arrival === a.arrival} onClick={() => setArrival(x.arrival)}>
              <b>{shortDate(x.arrival)}</b>
              <small>{nightsText(x.stays.map((s) => s.nights))}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="skp-step">
        <BookingWizard
          key={`${week.id}/${a.arrival}`}
          checkIn={a.arrival}
          checkOut={a.stays[0].checkOut}
          rackOffer={{ id: week.id, release: week.release }}
          stayLengths={a.stays.map((s) => s.nights)}
          heading="3 · Your room and lift tickets"
        />
      </div>
    </div>
  );
}
