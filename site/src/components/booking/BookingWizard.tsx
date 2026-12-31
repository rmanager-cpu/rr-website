'use client';

import Image from 'next/image';
import { useEffect, useId, useState } from 'react';
import { roomTypes } from '@/content/rooms';
import { business } from '@/content/site';
import { addDays, bookingCenterUrl, nightsBetween } from '@/lib/bookingcenter';
import { depositLine, depositTerms, depositWithTax } from '@/lib/bookingcenter/deposit-policy';
import { skiCart } from '@/lib/skistay/cart';
import type { LiveOffer, ReleaseSummary } from '@/lib/skistay/live';
import { bookOnBookingCenter } from './handoff';
import { BookingCenterLink } from './BookingCenterLink';
import { money, nightsLabel, shortDate, useLiveRates, type LiveRoom, type LiveState } from './live';
import './wizard.css';

function useWeeklyOffers() {
  const [offers, setOffers] = useState<ReleaseSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let request: AbortController | undefined;
    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch('/api/ski/live?releases=1', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data.offers)) throw new Error();
        if (!controller.signal.aborted) {
          setFailed(false);
          setOffers(data.offers);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      request?.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [attempt]);
  return { offers, failed, retry: () => setAttempt((n) => n + 1) };
}

function currentAnswer(state: LiveState, arrival: string, departure: string, guests: number) {
  return state.kind === 'ok' && state.checkIn === arrival && state.checkOut === departure && state.guests === guests ? state.answer : null;
}

const numbers = (min: number, max: number) => Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);
const roomInfo = (code: string) => roomTypes.find((r) => r.code === code);
const roomName = (room: LiveRoom) => roomInfo(room.code)?.name ?? room.name;
const capacity = (room: LiveRoom) => Math.min(4, roomInfo(room.code)?.sleeps ?? room.sleeps, room.sleeps || 4);

/** A short-stay (gap) rate plan, e.g. K-GAPKP: never a package room. */
const isGapPlan = (plan: string) => /-GAP/i.test(plan);

type Props = {
  checkIn: string;
  checkOut: string;
  /** Package mode (the Ski & Stay wizard on /stay/packages): the weekly release being booked. */
  rackOffer?: Pick<LiveOffer, 'id' | 'release'>;
  /** Package mode: the stay lengths BookingCenter had a package room open for, from this arrival. */
  stayLengths?: number[];
  heading?: string;
  onStretch?: (nights: number) => void;
};

export function BookingWizard({ checkIn, checkOut, rackOffer, stayLengths, heading, onStretch }: Props) {
  const { offers, failed, retry } = useWeeklyOffers();
  const [length, setLength] = useState(nightsBetween(checkIn, checkOut));
  const [code, setCode] = useState('');
  const [guests, setGuests] = useState(2);
  const [wantsTickets, setWantsTickets] = useState(Boolean(rackOffer));
  const [ticketChoice, setTicketChoice] = useState<number | null>(null);
  const [dogs, setDogs] = useState(0);
  const dog = dogs > 0;
  const dogNoteId = useId();
  const [copied, setCopied] = useState(false);
  const dogNote = 'We are bringing ' + (dogs === 1 ? 'one dog' : 'two dogs') + '. Please arrange our dog-friendly room.';
  const weekly = offers?.find((o) => o.id === rackOffer?.id);
  const rules = weekly?.release ?? rackOffer?.release;
  const lengths = rules && rules.ticketsLeft > 0 ? Object.keys(rules.tiers).map(Number)
    .filter((n) => n >= rules.minNights && n <= rules.maxNights && addDays(checkIn, n) <= rules.lastCheckout)
    .filter((n) => !stayLengths || stayLengths.includes(n))
    .sort((a, b) => a - b) : [];
  const nights = rackOffer ? (lengths.includes(length) ? length : lengths[0] ?? length) : nightsBetween(checkIn, checkOut);
  const departure = rackOffer ? addDays(checkIn, nights) : checkOut;
  const eligible = (offers ?? []).filter((o) =>
    (!rackOffer || o.id === rackOffer.id) && o.dates.some((d) => d.arrival === checkIn) && departure <= o.release.lastCheckout &&
    nights >= o.release.minNights && nights <= o.release.maxNights && o.release.tiers[nights] && o.release.ticketsLeft > 0
  );
  const browse = useLiveRates(checkIn, departure, 1);
  const inventory = currentAnswer(browse, checkIn, departure, 1);
  const rooms = (inventory?.rooms ?? []).filter((r) =>
    r.unitsLeft > 0 && capacity(r) > 0 && (!dog || roomInfo(r.code)?.dogFriendly) &&
    (!rackOffer || (!isGapPlan(r.plan) && eligible.some((o) => o.release.tiers[nights].packageMap[r.code])))
  );
  // BookingCenter's minimum stay can change after the page was built: in package mode, offer the longer stay
  // when this release sells it (Jan 3, 2027 arrivals needed three nights; the old calendar left guests stuck).
  const stretch = onStretch ?? (rackOffer ? (n: number) => { setLength(n); setTicketChoice(null); } : undefined);
  const canStretch = (n: number | null): n is number => n !== null && n > nights && Boolean(stretch) && (!rackOffer || lengths.includes(n));
  const radioName = useId();
  const selected = rooms.find((r) => r.code === code);
  const facts = selected ? roomInfo(selected.code) : undefined;
  const adults = selected ? Math.min(guests, capacity(selected)) : 1;
  const pricing = useLiveRates(checkIn, departure, adults, Boolean(selected && adults > 1));
  const quote = adults === 1 ? inventory : currentAnswer(pricing, checkIn, departure, adults);
  const room = quote?.rooms.find((r) => r.code === selected?.code && r.unitsLeft > 0 && capacity(r) >= adults);
  const offer = eligible.find((o) => selected && o.release.tiers[nights].packageMap[selected.code]);
  const ski = wantsTickets && selected ? skiCart(offer, selected.code, nights, adults, ticketChoice) : null;
  const tickets = ski?.tickets ?? 0;
  const ticketSubtotal = ski?.subtotalCents ?? 0;
  const total = room ? (Math.round(room.afterTax * 100) + ticketSubtotal) / 100 : 0;
  const canBook = Boolean(room && (!wantsTickets || (ski && !failed)));
  const chooseRoom = (next: string) => {
    setCode(next);
    setTicketChoice(null);
  };
  const book = () => {
    if (!canBook || !room) return;
    const plan = ski?.plan ?? room.plan;
    bookOnBookingCenter({ checkIn, checkOut: departure, roomType: room.code, promo: ski ? 'skistay' : undefined,
      lines: [{ plan, rooms: 1, adults }],
      details: { source: rackOffer ? 'rack' : 'rooms', releaseId: ski ? offer?.id : undefined, guests: adults, tickets, skiDays: ski ? nights - 1 : undefined, dogs,
        ticketPrice: ski ? ski.ticketPriceCents / 100 : undefined,
        roomBeforeTax: room.beforeTax, roomAfterTax: room.afterTax, deposit: room.deposit === null ? undefined : depositWithTax(room.deposit, room.beforeTax, room.afterTax),
        total },
    });
  };

  return (
    <section className="booking-wizard" aria-label={rackOffer ? 'Build your Ski & Stay' : 'Choose your stay'}>
      <h3>{heading ?? (rackOffer ? 'Build your Ski & Stay' : 'Choose your room')}</h3>
      <p>Arrive <b>{shortDate(checkIn)}</b>
        {wantsTickets && eligible.length > 0 && <> · Ski <b>{shortDate(addDays(checkIn, 1))}{nights > 2 && ` through ${shortDate(addDays(departure, -1))}`}</b></>}
        {' · '}Check out <b>{shortDate(departure)}</b>
      </p>
      {rackOffer && <label className="field">Nights
        <select value={nights} onChange={(e) => { setLength(Number(e.target.value)); setTicketChoice(null); }}>
          {lengths.map((n) => {
            const tier = rules!.tiers[n];
            return <option key={n} value={n}>{nightsLabel(n)} · {n - 1} ski {n === 2 ? 'day' : 'days'} · {money(tier.ticketPriceCents / 100)} per ticket</option>;
          })}
        </select>
      </label>}
      {inventory?.test && <p role="status">BookingCenter test rates</p>}
      {failed && <p role="status">We couldn’t check the lift tickets. <button type="button" className="wizard-copy" onClick={retry}>Check again</button></p>}
      {/* The dog question comes first: ticking it narrows the room list to dog-friendly rooms (Alex, Dec 6 2026). */}
      {inventory && <label className="wizard-check">
        <input type="checkbox" checked={dog} onChange={(e) => {
          setDogs(e.target.checked ? 1 : 0);
          setCopied(false);
          if (e.target.checked && selected && !facts?.dogFriendly) setCode('');
        }} />
        Bringing a dog?
      </label>}
      {inventory && dog && <label className="field">Dogs
        <select value={dogs} onChange={(e) => { setDogs(Number(e.target.value)); setCopied(false); }}>
          <option value={1}>1 dog</option><option value={2}>2 dogs</option>
        </select>
        <small>Showing dog-friendly rooms only.</small>
      </label>}
      {rackOffer && failed ? null : rackOffer && offers && !eligible.length ? <p role="status">This package is no longer available for these nights. <a href="/stay#book">See room-only stays</a>.</p> :
        browse.kind === 'off' ? <p role="status">Live room prices are unavailable. <BookingCenterLink details={{ source: rackOffer ? 'rack' : 'rooms', releaseId: rackOffer?.id }} href={bookingCenterUrl({ checkIn, checkOut: departure, promo: rackOffer ? 'skistay' : undefined })}>Check dates on BookingCenter</BookingCenterLink>.</p> :
        browse.kind === 'invalid' ? <p role="status">Choose dates from today onward, for up to 30 nights.</p> :
        !inventory || (rackOffer && offers === null) ? <p role="status">Checking open rooms…</p> :
        rooms.length && rackOffer ? <fieldset className="wizard-rooms">
          {/* Package mode shows the package rooms themselves, photo first (Alex, Dec 22 2026). */}
          <legend>Room</legend>
          <div className="wizard-rooms__grid">
            {rooms.map((r) => {
              const info = roomInfo(r.code);
              return (
                <label key={r.code} className="wizard-room">
                  <input type="radio" name={radioName} value={r.code} checked={r.code === selected?.code} onChange={() => chooseRoom(r.code)} />
                  {info?.photo ? <Image src={info.photo} alt="" width={320} height={180} sizes="(max-width: 640px) 80vw, 240px" /> : <span className="wizard-room__photo" aria-hidden="true" />}
                  <b>{roomName(r)}</b>
                  <small>Sleeps {capacity(r)}{info?.dogFriendly ? ' · Dog-friendly' : ''}{r.unitsLeft === 1 ? ' · Last one' : ''}</small>
                  <span>Room {money(r.afterTax)} with tax</span>
                </label>
              );
            })}
          </div>
          <small>Room prices cover the whole stay, including tax. Lift tickets are added next.</small>
        </fieldset> :
        rooms.length ? <label className="field">Room
          <select value={selected?.code ?? ''} onChange={(e) => chooseRoom(e.target.value)}>
            <option value="">Choose a room</option>
            {rooms.map((r) => <option key={r.code} value={r.code}>{roomName(r)} · from {money(r.afterTax)}</option>)}
          </select>
          <small>Room prices cover the whole stay, including tax.</small>
        </label> :
        <div role="status">
          <p>{dog ? 'No dog-friendly rooms are open for these dates.' : 'No rooms are open for this stay.'}</p>
          {canStretch(inventory.minNights) && stretch &&
            <button type="button" className="btn btn--sm" onClick={() => stretch(inventory.minNights!)}>Try {nightsLabel(inventory.minNights!)}</button>}
          <a href={'tel:' + business.phoneE164}>Call the front desk at {business.phone}</a>
        </div>}
      {selected && <>
        {facts?.photo && !rackOffer && <Image className="wizard-photo" src={facts.photo} alt={roomName(selected)} width={480} height={270} sizes="(max-width: 640px) 90vw, 420px" />}
        <p>{facts?.line} Sleeps {capacity(selected)}{facts?.dogFriendly ? ' · Dog-friendly' : ''}.</p>
        <label className="field">Guests
          <select value={adults} onChange={(e) => { setGuests(Number(e.target.value)); setTicketChoice(null); }}>
            {numbers(1, capacity(selected)).map((n) => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}
          </select>
        </label>
        {!rackOffer && (offer || wantsTickets) && <label className="wizard-check">
          <input type="checkbox" checked={wantsTickets} onChange={(e) => { setWantsTickets(e.target.checked); setTicketChoice(null); }} />
          Add lift tickets?
        </label>}
        {wantsTickets && (ski ? <label className="field">Lift tickets · {money(ski.ticketPriceCents / 100)} each
          <select value={tickets} onChange={(e) => setTicketChoice(Number(e.target.value))}>
            {numbers(1, ski.limit).map((n) => <option key={n} value={n}>{n} {n === 1 ? 'ticket' : 'tickets'}</option>)}
          </select>
          <small>One ticket is one skier for one day. {adults} {adults === 1 ? 'guest' : 'guests'} × {ski.skiDays} ski {ski.skiDays === 1 ? 'day' : 'days'} = {ski.full} {ski.full === 1 ? 'ticket' : 'tickets'}{ski.limit < ski.full ? `; ${ski.limit} left for this stay` : ''}. Pick up your tickets at the front desk.</small>
        </label> : <p role="status">Lift tickets are no longer available for this stay.</p>)}
      </>}
      {dog && selected && <>
        <p>Up to two dogs, $25 plus tax per night, arranged in advance. Add this note to <b>Special Requests</b> on BookingCenter.</p>
        <p className="wizard-note" id={dogNoteId}>{dogNote}</p>
        <button className="wizard-copy" type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(dogNote); setCopied(true); }
          catch {
            setCopied(false);
            const note = document.getElementById(dogNoteId);
            if (note) document.getSelection()?.selectAllChildren(note);
          }
        }}>{copied ? 'Dog note copied' : 'Copy dog note'}</button>
      </>}
      {selected && !room && <p role="status">{pricing.kind === 'off' ? <>
        We couldn’t check this rate. <BookingCenterLink
          href={bookingCenterUrl({ checkIn, checkOut: departure, roomType: selected.code, promo: ski ? 'skistay' : undefined })}
          details={{ source: rackOffer ? 'rack' : 'rooms', releaseId: ski ? offer?.id : undefined, guests: adults, tickets, skiDays: ski ? nights - 1 : undefined, ticketPrice: ski ? ski.ticketPriceCents / 100 : undefined, dogs }}
        >Check this room on BookingCenter</BookingCenterLink>.
      </> : quote ? 'This room has no rate for that guest count. Try another room or guest count.' : 'Checking your rate…'}</p>}
      {room && canBook && <div className="wizard-total" aria-live="polite">
        {/* BookingCenter's Payment page barely says what a package includes, so say it here first (Alex, Dec 30 2026). */}
        {ski && <div className="wizard-gets">
          <b>What you’re getting</b>
          <ul>
            <li>{roomName(room)}, {nightsLabel(nights)}, {shortDate(checkIn)} to {shortDate(departure)}, for {adults} {adults === 1 ? 'guest' : 'guests'}</li>
            <li>{tickets} Palisades Tahoe lift {tickets === 1 ? 'ticket' : 'tickets'}. Each is good for one person for one day.</li>
            <li>Your ski {ski.skiDays === 1 ? 'day is' : 'days are'} {shortDate(addDays(checkIn, 1))}{ski.skiDays > 1 && ` through ${shortDate(addDays(departure, -1))}`}</li>
            <li>Pick up your lift tickets at the front desk</li>
          </ul>
        </div>}
        <strong>{money(total)}</strong>
        {ski ? <span>Total, tax included</span> : <span>{nightsLabel(nights)} · {adults} {adults === 1 ? 'guest' : 'guests'}</span>}
        {ski && <span>Room with tax {money(room.afterTax)} + {tickets} lift {tickets === 1 ? 'ticket' : 'tickets'} {money(ticketSubtotal / 100)}</span>}
        {dog && <span>Dog fee is additional.</span>}
        {room.deposit !== null && <Deposit room={room} total={total} checkIn={checkIn} />}
        <button type="button" className="btn" onClick={book}>Book {ski ? 'Ski & Stay' : 'this room'}</button>
        <small>Finish on BookingCenter’s secure checkout.</small>
      </div>}
      {inventory?.policy && <details><summary>Deposit and cancellation</summary><p>{inventory.policy}</p></details>}
      {!rackOffer && <small>Need several rooms? <a href="/stay/groups">Plan a group stay</a>.</small>}
    </section>
  );
}

/** `total` is the whole stay, lift tickets included; the deposit is one night of the room only. */
function Deposit({ room, total, checkIn }: { room: LiveRoom; total: number; checkIn: string }) {
  if (room.deposit === null) return null;
  const deposit = depositWithTax(room.deposit, room.beforeTax, room.afterTax);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  return <details><summary>{money(deposit)} deposit at booking</summary>
    <p>One night plus tax. Checkout lists {money(room.deposit)} before tax. Pay the remaining {money(Math.round((total - deposit) * 100) / 100)} at the lodge.</p>
    <p>{depositLine(depositTerms(checkIn, today))}</p>
  </details>;
}
