'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import { roomTypes, type RoomType } from '@/content/rooms';
import { addDays, bookingCenterUrl, cleanPromo, nextDay } from '@/lib/bookingcenter';
import { business, lodging } from '@/content/site';
import { minStayNights } from '@/lib/bookingcenter/parse';
import { money, nightsLabel, useLiveRates, type LiveAnswer, type LiveRoom } from '@/components/booking/live';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import { depositLine, depositTerms, depositWithTax } from '@/lib/bookingcenter/deposit-policy';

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
        <input id={checkInId} type="date" required min={dates.today || undefined} value={dates.checkIn} onChange={(e) => dates.pickCheckIn(e.target.value)} />
      </label>
      <label className="field" htmlFor={checkOutId}>
        Check out
        <input id={checkOutId} type="date" required min={dates.checkIn ? nextDay(dates.checkIn) : dates.today || undefined} value={dates.checkOut} onChange={(e) => dates.setCheckOut(e.target.value)} />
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

/** The date picker in the "Pick your nights" band on every Stay page. With live prices on, it opens our own
 *  Rooms finder with the dates picked; otherwise (or with a promo code, which only BookingCenter applies) it
 *  opens BookingCenter's results for those dates, as before. */
export function StayDates({ live = false }: { live?: boolean }) {
  const dates = useStayDates();
  const checkInId = useId();
  const ours = live && !dates.promo;
  return (
    <div className="panel rb-panel">
      <form
        className="form"
        aria-label="Check room availability"
        onSubmit={(e) => {
          e.preventDefault();
          window.location.href = ours
            ? `/stay/rooms?${new URLSearchParams({ checkin: dates.checkIn, checkout: dates.checkOut })}#finder`
            : bookingCenterUrl({ checkIn: dates.checkIn, checkOut: dates.checkOut, promo: dates.promo });
        }}
      >
        <DateFields dates={dates} checkInId={checkInId} />
        {dates.promo && <p className="planner__note">Promo code <b>{dates.promo.toUpperCase()}</b> is applied.</p>}
        <button type="submit" className="btn rb-panel__go">See rooms and rates</button>
        <p className="planner__note">{ours ? 'Every room, live from our booking system, with the price for your whole stay.' : NOTE}</p>
        <p className="planner__note">Check-in is {lodging.checkIn}. Check-out is {lodging.checkOut}. Bringing the dog? Tell us ahead.</p>
      </form>
    </div>
  );
}

/** One room card's live part: the price and Book button, or why it can't be booked for these dates. */
type CardState =
  | { kind: 'open'; room: LiveRoom }
  | { kind: 'minimum'; nights: number; reason: string }
  | { kind: 'too-small' }
  | { kind: 'closed'; reason: string }
  | { kind: 'booked' };

function cardState(answer: LiveAnswer, code: string, sleeps: number, guests: number): CardState {
  const room = answer.rooms.find((r) => r.code === code);
  if (room) return { kind: 'open', room };
  if (sleeps < guests) return { kind: 'too-small' };
  const shut = answer.closed.find((c) => c.code === code);
  if (shut) {
    const n = minStayNights(shut.reason);
    return n ? { kind: 'minimum', nights: n, reason: shut.reason } : { kind: 'closed', reason: shut.reason };
  }
  return { kind: 'booked' };
}

const ORDER: Record<CardState['kind'], number> = { open: 0, minimum: 1, closed: 2, 'too-small': 3, booked: 4 };

/** The room types with one shared date picker. With live prices, each card shows what that room costs for the
 *  whole stay, what's paid when, and a Book button that opens BookingCenter's Payment step with that room
 *  already in the cart; without them, each card's button opens BookingCenter's results for those dates. */
export function RoomFinder() {
  const dates = useStayDates();
  const [guests, setGuests] = useState(2);
  const checkInId = useId();
  const guestsId = useId();
  const hasDates = Boolean(dates.checkIn && dates.checkOut);
  const live = useLiveRates(dates.checkIn, dates.checkOut, guests, !dates.promo);
  const answer = live.kind === 'ok' && live.checkIn === dates.checkIn && live.checkOut === dates.checkOut ? live.answer : null;

  const askForDates = () => {
    const input = document.getElementById(checkInId);
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input?.focus({ preventScroll: true });
  };
  const stretch = (nights: number) => dates.setCheckOut(addDays(dates.checkIn, nights));

  // Room types BookingCenter lists that the site doesn't describe yet still get a card.
  const known = new Set(roomTypes.map((r) => r.code));
  const extra: RoomType[] = (answer?.rooms ?? [])
    .filter((r) => !known.has(r.code))
    .map((r) => ({ code: r.code, name: r.name, line: '', sleeps: r.sleeps, photo: null }));
  const cards = [...roomTypes, ...extra].map((r) => ({ r, state: answer ? cardState(answer, r.code, r.sleeps, guests) : null }));
  if (answer) {
    const price = (s: CardState | null) => (s?.kind === 'open' ? s.room.afterTax : 0);
    cards.sort((a, b) => ORDER[a.state!.kind] - ORDER[b.state!.kind] || price(a.state) - price(b.state));
  }

  return (
    <div className="rb-finder">
      <div className="panel rb-finder__dates">
        <h3 className="panel__title">Your dates <em>first</em></h3>
        <DateFields dates={dates} checkInId={checkInId} />
        <label className="field" htmlFor={guestsId}>
          Guests in the room
          <select id={guestsId} value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>
            ))}
          </select>
        </label>
        <FinderStatus live={live} answer={answer} hasDates={hasDates} promo={dates.promo} onStretch={stretch} />
      </div>
      <ul className="rb-rooms" aria-label="Room types" aria-busy={live.kind === 'loading'}>
        {cards.map(({ r, state }) => (
          <li key={r.code} className={`card rb-room${state && state.kind !== 'open' ? ' rb-room--shut' : ''}`} data-reveal>
            <div className="card__media">
              {r.photo ? (
                <Image src={r.photo} alt={`River Ranch room: ${r.name}`} fill sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 420px" />
              ) : (
                <div className="rb-room__ph" role="img" aria-label={`Photo coming soon: ${r.name}`}>Photo coming soon</div>
              )}
            </div>
            <div className="card__body rb-room__body">
              <h3 className="card__title">{roomName(r.name)}</h3>
              {r.line && <p className="card__line">{r.line}</p>}
              <div className="card__meta">
                <span className="chip chip--plain">Sleeps {r.sleeps}</span>
                {r.dogFriendly && <span className="chip chip--lodge">Dog-friendly</span>}
                {r.accessible && <span className="chip chip--plain">ADA</span>}
              </div>
              {answer && state ? (
                <LivePart state={state} answer={answer} checkIn={dates.checkIn} checkOut={dates.checkOut} code={r.code} guests={guests} today={dates.today} onStretch={stretch} />
              ) : hasDates ? (
                <a href={bookingCenterUrl({ checkIn: dates.checkIn, checkOut: dates.checkOut, roomType: r.code, promo: dates.promo })} className="btn btn--sm rb-room__go" rel="noopener">
                  {live.kind === 'loading' ? 'Checking…' : 'See rates'}
                </a>
              ) : (
                <button type="button" className="btn btn--ghost btn--sm rb-room__go" onClick={askForDates}>Choose dates</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FinderStatus({ live, answer, hasDates, promo, onStretch }: { live: ReturnType<typeof useLiveRates>; answer: LiveAnswer | null; hasDates: boolean; promo: string; onStretch: (n: number) => void }) {
  if (promo) return <p className="planner__note">Promo code <b>{promo.toUpperCase()}</b>: each room’s button opens our booking page with the code applied.</p>;
  if (!hasDates) return <p className="planner__note">Pick your nights to see what’s open and what it costs.</p>;
  if (live.kind === 'loading') return <p className="planner__note" role="status">Checking what’s open…</p>;
  if (live.kind === 'invalid') return <p className="planner__note" role="status">Those dates don’t work. Check in today or later, for up to 30 nights.</p>;
  if (!answer) return <p className="planner__note">{NOTE}</p>;
  const open = answer.rooms.length;
  return (
    <div className="live-status" role="status">
      {answer.test && <p className="live-test">BookingCenter test system: these are not real rates.</p>}
      {open > 0 ? (
        <p className="live-status__line">
          <b>{open} {open === 1 ? 'room type is' : 'room types are'} open</b> for {nightsLabel(answer.nights)}. Prices are for the whole stay, taxes in.
        </p>
      ) : answer.minNights && answer.minNights > answer.nights ? (
        <div className="live-minstay">
          <p>These dates need at least {nightsLabel(answer.minNights)}.</p>
          <button type="button" className="btn btn--sm" onClick={() => onStretch(answer.minNights!)}>Make it {nightsLabel(answer.minNights)}</button>
        </div>
      ) : (
        <p className="live-status__line">
          Nothing is open online for those nights. Try other dates, or call the front desk at <a href={`tel:${business.phoneE164}`}>{business.phone}</a>.
        </p>
      )}
      {open > 0 && <p className="planner__note">Booking more than one room? <a className="text-link" href="/stay/groups">Plan a group stay</a>.</p>}
      {answer.policy && (
        <details className="live-policy">
          <summary>Deposit and cancellation</summary>
          <p>{answer.policy}</p>
        </details>
      )}
    </div>
  );
}

function LivePart({ state, answer, checkIn, checkOut, code, guests, today, onStretch }: {
  state: CardState; answer: LiveAnswer; checkIn: string; checkOut: string; code: string; guests: number; today: string; onStretch: (n: number) => void;
}) {
  if (state.kind === 'open') {
    const { room } = state;
    return (
      <div className="live-rate">
        <p className="live-rate__price">
          <b>{money(room.afterTax)}</b> for {nightsLabel(answer.nights)}, taxes in
        </p>
        <p className="live-rate__sub">
          {money(Math.round((room.beforeTax / answer.nights) * 100) / 100)} a night before tax · {room.unitsLeft === 1 ? 'last one' : `${room.unitsLeft} left`}
        </p>
        <PaidWhen room={room} checkIn={checkIn} today={today} />
        <a
          href={bookingCenterUrl({ checkIn, checkOut, roomType: code })}
          className="btn btn--sm rb-room__go"
          rel="noopener"
          onClick={(e) => {
            e.preventDefault();
            bookOnBookingCenter({ checkIn, checkOut, roomType: code, lines: [{ plan: room.plan, rooms: 1, adults: guests }] });
          }}
        >
          Book this room
        </a>
        <p className="live-rate__sub">Opens our secure checkout in a new tab.</p>
      </div>
    );
  }
  if (state.kind === 'minimum') {
    return (
      <div className="live-rate">
        <p className="live-rate__sub">Needs {nightsLabel(state.nights)} or more on these dates.</p>
        <button type="button" className="btn btn--ghost btn--sm rb-room__go" onClick={() => onStretch(state.nights)}>Make it {nightsLabel(state.nights)}</button>
      </div>
    );
  }
  if (state.kind === 'too-small') return <p className="live-rate__sub">Sleeps fewer guests than you picked.</p>;
  if (state.kind === 'closed') return <p className="live-rate__sub">{state.reason || 'Not open online for these dates.'}</p>;
  return <p className="live-rate__sub">Booked up for these nights.</p>;
}

/** What leaves the card when: the deposit the desk charges (one night plus tax), the rest at the lodge, and the
 *  refund rule for these dates in one plain line. BookingCenter's Payment page lists the deposit before tax, so
 *  the note gives that figure too, and the two pages never seem to disagree. */
export function PaidWhen({ room, checkIn, today }: { room: LiveRoom; checkIn: string; today: string }) {
  if (room.deposit === null) return null;
  const deposit = depositWithTax(room.deposit, room.beforeTax, room.afterTax);
  const refund = today ? depositLine(depositTerms(checkIn, today)) : null;
  return (
    <div className="paid-when">
      <p><span>Deposit at booking, one night plus tax</span> <b>{money(deposit)}</b></p>
      <p><span>At the lodge</span> <b>{money(Math.round((room.afterTax - deposit) * 100) / 100)}</b></p>
      <p className="paid-when__note">Checkout lists the deposit before tax ({money(room.deposit)}).</p>
      {refund && <p className="paid-when__refund">{refund}</p>}
    </div>
  );
}
