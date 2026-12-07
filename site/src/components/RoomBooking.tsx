'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import { roomTypes } from '@/content/rooms';
import { addDays, bookingCenterUrl, cleanPromo, nextDay } from '@/lib/bookingcenter';
import { lodging } from '@/content/site';
import { BookingWizard } from '@/components/booking/BookingWizard';
import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { followBookingCenterLink } from '@/components/booking/handoff';

function useStayDates() {
  const [today, setToday] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [promo, setPromo] = useState('');

  // Set after load so "today" is the guest's day, not the server's. A link like /stay?checkin=2026-12-24#book
  // (the home page's "Stay this night") arrives with that night picked, unless it is in the past; &checkout=
  // sets the last morning too (the "Pick your nights" band sends both). ?promo=staydine (the emails and posts
  // for a deal) carries the code through to BookingCenter.
  useEffect(() => {
    const now = new Date();
    const t = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setToday(t);
    const q = new URLSearchParams(window.location.search);
    setPromo(cleanPromo(q.get('promo')));
    const asked = q.get('checkin');
    const out = q.get('checkout');
    const isDate = (s: string | null): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
    if (isDate(asked) && asked >= t) {
      setCheckIn(asked);
      setCheckOut(isDate(out) && out > asked ? out : nextDay(asked));
    }
  }, []);

  const pickCheckIn = (value: string) => {
    setCheckIn(value);
    if (value && (!checkOut || checkOut <= value)) setCheckOut(nextDay(value));
  };

  return { today, checkIn, checkOut, promo, pickCheckIn, setCheckOut };
}

type StayDatesState = ReturnType<typeof useStayDates>;

function DateFields({ dates, checkInId }: { dates: StayDatesState; checkInId: string }) {
  const checkOutId = useId();
  return (
    <div className="form-grid rb-dates">
      <label className="field" htmlFor={checkInId}>
        Check in
        <input id={checkInId} name="checkIn" type="date" required min={dates.today || undefined} value={dates.checkIn} onChange={(e) => dates.pickCheckIn(e.target.value)} />
      </label>
      <label className="field" htmlFor={checkOutId}>
        Check out
        <input id={checkOutId} name="checkOut" type="date" required min={dates.checkIn ? nextDay(dates.checkIn) : dates.today || undefined} value={dates.checkOut} onChange={(e) => dates.setCheckOut(e.target.value)} />
      </label>
    </div>
  );
}

/** "Cal King bed, balcony over river": the part after the comma takes the italic accent. */
function roomName(name: string) {
  const at = name.indexOf(',');
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at + 1)} <em>{name.slice(at + 1).trim()}</em>
    </>
  );
}

const NOTE = 'You’ll see rates and open rooms on the next screen. Minimum stays vary by date.';

/** The date form shared by the Stay pages. */
export function StayDates({ live = false }: { live?: boolean }) {
  const dates = useStayDates();
  const checkInId = useId();
  const ours = live && !dates.promo;
  const [search, setSearch] = useState('');
  const selection = dates.checkIn + '/' + dates.checkOut;
  const extendStay = (nights: number) => {
    const end = addDays(dates.checkIn, nights);
    dates.setCheckOut(end);
    setSearch(dates.checkIn + '/' + end);
  };
  return (
    <div className="panel rb-panel">
      <form
        className="form"
        action="/api/stay/handoff"
        method="get"
        aria-label="Check room availability"
        onSubmit={(e) => {
          e.preventDefault();
          if (ours) {
            setSearch(selection);
          } else {
            followBookingCenterLink(bookingCenterUrl({ checkIn: dates.checkIn, checkOut: dates.checkOut, promo: dates.promo }), { source: 'dates' });
          }
        }}
      >
        <input type="hidden" name="source" value="dates" />
        {dates.promo && <input type="hidden" name="promo" value={dates.promo} />}
        <DateFields dates={dates} checkInId={checkInId} />
        {dates.promo && <p className="planner__note">Your booking promo code is applied.</p>}
        <button type="submit" className="btn rb-panel__go">See rooms and rates</button>
        <p className="planner__note">{ours ? 'Every room, live from our booking system, with the price for your whole stay.' : NOTE}</p>
        <p className="planner__note">Check-in is {lodging.checkIn}. Check-out is {lodging.checkOut}. Bringing the dog? Tell us ahead.</p>
      </form>
      {ours && search === selection && <BookingWizard key={selection} checkIn={dates.checkIn} checkOut={dates.checkOut} onStretch={extendStay} />}
    </div>
  );
}

export function RoomFinder() {
  const dates = useStayDates();
  const checkInId = useId();
  const hasDates = Boolean(dates.checkIn && dates.checkOut && dates.checkIn < dates.checkOut);
  return (
    <div className="rb-finder">
      <div className="panel rb-finder__dates">
        <h3 className="panel__title">Your dates <em>first</em></h3>
        <DateFields dates={dates} checkInId={checkInId} />
        <p className="planner__note">{dates.promo ? 'Your promo code will apply on BookingCenter.' : 'Pick your nights to see open rooms and prices.'}</p>
      </div>
      {hasDates && !dates.promo ? (
        <BookingWizard key={dates.checkIn + '/' + dates.checkOut} checkIn={dates.checkIn} checkOut={dates.checkOut}
          onStretch={(n) => dates.setCheckOut(addDays(dates.checkIn, n))} />
      ) : (
        <ul className="rb-rooms" aria-label="Room types">
          {roomTypes.map((r) => (
            <li key={r.code} className="card rb-room">
              <div className="card__media">
                {r.photo ? <Image src={r.photo} alt={r.name} fill sizes="(max-width: 600px) 100vw, 420px" /> :
                  <div className="rb-room__ph">Photo coming soon</div>}
              </div>
              <div className="card__body rb-room__body">
                <h3 className="card__title">{roomName(r.name)}</h3>
                <p className="card__line">{r.line}</p>
                <div className="card__meta">
                  <span className="chip chip--plain">Sleeps {r.sleeps}</span>
                  {r.dogFriendly && <span className="chip chip--lodge">Dog-friendly</span>}
                  {r.accessible && <span className="chip chip--plain">ADA</span>}
                </div>
                {hasDates ? <BookingCenterLink
                  href={bookingCenterUrl({ checkIn: dates.checkIn, checkOut: dates.checkOut, roomType: r.code, promo: dates.promo })}
                  details={{ source: 'rooms' }} className="btn btn--sm">See rates</BookingCenterLink> :
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => document.getElementById(checkInId)?.focus()}>Choose dates</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
