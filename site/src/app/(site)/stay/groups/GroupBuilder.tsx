'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Image from 'next/image';
import { money, nightsLabel, shortDate, useLiveRates, type LiveAnswer, type LiveState } from '@/components/booking/live';
import { roomTypes } from '@/content/rooms';
import { business } from '@/content/site';
import { addDays, bookingCenterUrl, nextDay } from '@/lib/bookingcenter';
import { bookOnBookingCenter } from '@/components/booking/handoff';
import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { depositLine, depositTerms } from '@/lib/bookingcenter/deposit-policy';
import { GROUP_MAX, GROUP_MIN, cleanMix, mixTotal, roomsOpen, startingMix, type GroupRoom, type Mix } from '@/lib/groups/plan';

// The group builder (inspired by the BookingCenter demo, rebuilt on live prices): dates, how many rooms and
// guests per room, then whether the group fits for the whole stay and a room mix to adjust. Checkout is
// BookingCenter's own: the button opens their Payment step in a new tab with the whole mix already in the cart
// (components/booking/handoff.ts). Nothing is held or booked from this page.

const photoOf = (code: string) => roomTypes.find((r) => r.code === code)?.photo ?? null;

export function GroupBuilder() {
  const [today, setToday] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [need, setNeed] = useState(4);
  const [perRoom, setPerRoom] = useState(2);
  const [mix, setMix] = useState<Mix>({});
  const ids = { in: useId(), out: useId(), need: useId(), per: useId() };

  useEffect(() => {
    const now = new Date();
    setToday(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  }, []);

  const live = useLiveRates(checkIn, checkOut, perRoom);
  const answer = live.kind === 'ok' && live.checkIn === checkIn && live.checkOut === checkOut && live.guests === perRoom ? live.answer : null;
  const rooms: GroupRoom[] = useMemo(() => (answer?.rooms ?? []).filter((r) => r.sleeps >= perRoom), [answer, perRoom]);
  const open = roomsOpen(rooms, perRoom);

  // A fresh answer (or a new room count) starts from the lowest-priced mix that covers the group.
  useEffect(() => {
    setMix(answer ? startingMix(rooms, need, perRoom) : {});
  }, [answer, rooms, need, perRoom]);

  const chosen = cleanMix(rooms, mix);
  const refund = today && checkIn ? depositLine(depositTerms(checkIn, today)) : null;
  const total = mixTotal(rooms, chosen);
  const lines = (answer?.rooms ?? []).filter((r) => chosen[r.code])
    .map((r) => ({ plan: r.plan, rooms: chosen[r.code], adults: chosen[r.code] * perRoom }));
  const details = { source: 'group' as const, guests: total.rooms * perRoom, guestsPerRoom: perRoom, requestedRooms: need, roomBeforeTax: total.beforeTax,
    roomAfterTax: total.afterTax, deposit: total.depositsKnown ? total.depositsWithTax : undefined, total: total.afterTax };
  const bump = (code: string, by: number, max: number) =>
    setMix((m) => ({ ...m, [code]: Math.max(0, Math.min(max, (m[code] ?? 0) + by)) }));

  const pickCheckIn = (v: string) => {
    setCheckIn(v);
    if (v && (!checkOut || checkOut <= v)) setCheckOut(addDays(v, 2));
  };

  return (
    <div className="gb">
      <div className="panel gb-search">
        <h3 className="panel__title">Your <em>crew</em></h3>
        <div className="form-grid gb-search__grid">
          <label className="field" htmlFor={ids.in}>
            Check in
            <input id={ids.in} type="date" min={today || undefined} value={checkIn} onChange={(e) => pickCheckIn(e.target.value)} />
          </label>
          <label className="field" htmlFor={ids.out}>
            Check out
            <input id={ids.out} type="date" min={checkIn ? nextDay(checkIn) : today || undefined} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </label>
          <label className="field" htmlFor={ids.need}>
            Rooms
            <select id={ids.need} value={need} onChange={(e) => setNeed(Number(e.target.value))}>
              {Array.from({ length: GROUP_MAX - GROUP_MIN + 1 }, (_, i) => i + GROUP_MIN).map((n) => (
                <option key={n} value={n}>{n} rooms</option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor={ids.per}>
            Guests per room
            <select id={ids.per} value={perRoom} onChange={(e) => setPerRoom(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>
              ))}
            </select>
          </label>
        </div>
        <Status kind={live.kind} answer={answer} open={open} need={need} perRoom={perRoom} hasDates={Boolean(checkIn && checkOut)} onStretch={(n) => setCheckOut(addDays(checkIn, n))} />
      </div>

      {answer && rooms.length > 0 && (
        <div className="gb-work">
          <ul className="gb-rooms" aria-label="Rooms open for your whole stay">
            {rooms.map((r) => {
              const n = chosen[r.code] ?? 0;
              const photo = photoOf(r.code);
              return (
                <li key={r.code} className={`gb-room${n ? ' is-chosen' : ''}`}>
                  <div className="gb-room__photo">
                    {photo ? <Image src={photo} alt="" fill sizes="120px" /> : <span aria-hidden="true" />}
                  </div>
                  <div className="gb-room__text">
                    <p className="gb-room__name">{r.name}</p>
                    <p className="gb-room__meta">
                      {money(r.afterTax)} a room for {nightsLabel(answer.nights)}, taxes in · sleeps {r.sleeps} · {r.unitsLeft} open
                    </p>
                  </div>
                  <div className="gb-step" role="group" aria-label={`Rooms: ${r.name}`}>
                    <button type="button" onClick={() => bump(r.code, -1, r.unitsLeft)} disabled={n === 0} aria-label={`One fewer: ${r.name}`}>−</button>
                    <output aria-live="polite">{n}</output>
                    <button type="button" onClick={() => bump(r.code, 1, r.unitsLeft)} disabled={n >= r.unitsLeft} aria-label={`One more: ${r.name}`}>+</button>
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="panel gb-summary" aria-labelledby="gb-summary-h">
            <h3 id="gb-summary-h" className="panel__title">
              {total.rooms} {total.rooms === 1 ? 'room' : 'rooms'}, <em>{nightsLabel(answer.nights)}</em>
            </h3>
            <p className="planner__note">
              {shortDate(checkIn)} to {shortDate(checkOut)} · up to {total.rooms * perRoom} guests
              {total.rooms !== need && <> · you asked for {need}</>}
            </p>
            <dl className="gb-totals">
              <div><dt>Rooms</dt><dd>{money(total.beforeTax)}</dd></div>
              <div><dt>Taxes</dt><dd>{money(total.taxes)}</dd></div>
              <div className="gb-totals__all"><dt>Total</dt><dd>{money(total.afterTax)}</dd></div>
              {total.depositsKnown && total.rooms > 0 && (
                <>
                  <div><dt>Deposit at booking, one night plus tax</dt><dd>{money(total.depositsWithTax)}</dd></div>
                  <div><dt>At the lodge</dt><dd>{money(Math.round((total.afterTax - total.depositsWithTax) * 100) / 100)}</dd></div>
                </>
              )}
            </dl>
            {total.depositsKnown && total.rooms > 0 && <p className="planner__note">Checkout lists the deposit before tax ({money(total.deposits)}).</p>}
            {total.rooms > 0 && refund && <p className="planner__note gb-refund">{refund}</p>}
            <p className="planner__note">
              Live from our booking system, checked {new Date(answer.checkedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' })}. Nothing is held until you book.
            </p>
            {total.rooms > 0 && (
              <>
                <BookingCenterLink
                  className="btn gb-go"
                  href={bookingCenterUrl({ checkIn, checkOut })}
                  details={details}
                  lines={lines}
                  target="_blank"
                  rel="noopener"
                  onClick={(e) => {
                    e.preventDefault();
                    bookOnBookingCenter({ checkIn, checkOut, lines, details });
                  }}
                >
                  Book these rooms
                </BookingCenterLink>
                <p className="planner__note">Continue in a new tab. Check your room mix and dates there before you confirm.</p>
              </>
            )}
            <p className="planner__note">
              Rather we set it up? Call the front desk at <a className="text-link" href={`tel:${business.phoneE164}`}>{business.phone}</a>.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function Status({ kind, answer, open, need, perRoom, hasDates, onStretch }: {
  kind: LiveState['kind']; answer: LiveAnswer | null; open: number; need: number; perRoom: number; hasDates: boolean; onStretch: (n: number) => void;
}) {
  if (!hasDates) return <p className="planner__note">Pick your nights. We’ll check every room for the whole stay.</p>;
  if (kind === 'loading') return <p className="planner__note" role="status">Checking every room for the whole stay…</p>;
  if (kind === 'invalid') return <p className="planner__note" role="status">Those dates don’t work. Check in today or later, for up to 30 nights.</p>;
  if (kind === 'off' || !answer) {
    return (
      <p className="planner__note" role="status">
        Live prices aren’t available right now. Call the front desk at <a className="text-link" href={`tel:${business.phoneE164}`}>{business.phone}</a> and we’ll set your group up.
      </p>
    );
  }
  if (answer.rooms.length === 0 && answer.minNights && answer.minNights > answer.nights) {
    return (
      <div className="live-minstay" role="status">
        <p>These dates need at least {nightsLabel(answer.minNights)}.</p>
        <button type="button" className="btn btn--sm" onClick={() => onStretch(answer.minNights!)}>Make it {nightsLabel(answer.minNights)}</button>
      </div>
    );
  }
  return (
    <div className="gb-fit" role="status">
      {answer.test && <p className="live-test">BookingCenter test system: these are not real rates.</p>}
      <p className={`gb-fit__line${open >= need ? ' is-yes' : ''}`}>
        {open >= need
          ? <><b>Your {need} rooms fit.</b> {open} rooms sleeping {perRoom} are open for the whole stay.</>
          : open === 0
            ? <><b>No rooms sleeping {perRoom} are open</b> for the whole stay.</>
            : <><b>Only {open} {open === 1 ? 'room sleeping' : 'rooms sleeping'} {perRoom} {open === 1 ? 'is' : 'are'} open</b> for the whole stay. Try other dates{perRoom > 2 ? ', fewer guests per room' : ''}, or call the front desk.</>}
      </p>
    </div>
  );
}
