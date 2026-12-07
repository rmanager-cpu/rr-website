import { bookingCenterUrl } from '@/lib/bookingcenter';
import { randomUUID } from 'node:crypto';
import { BookingCenterLink } from '@/components/booking/BookingCenterLink';
import { todayInTahoe } from '@/lib/events/recurrence';
import { dollars } from '@/lib/skistay/policy';
import {
  bookableNow, bookingsFor, getState, ledgerBalances, listOffers, recentDecisions, recentLedger,
  type Booking, type Offer, type SkiState,
} from '@/lib/skistay/store';
import {
  adjust, booked, cancelled, decline, display, endNow, issued, mode, move, newOffer, pause, publish, withdraw,
} from '../../ski-actions';

export const dynamic = 'force-dynamic';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const shortDate = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return `${DAY[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]} ${m}/${dd}`;
};
const when = (d: Date) => d.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const addDays = (d: string, n: number) => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
};

const KIND: Record<string, string> = {
  opening: 'Season opening', adjust: 'Adjustment', move: 'Moved', pledge: 'Held for an offer', unpledge: 'Released',
  book: 'Booked', unbook: 'Cancelled', issue: 'Handed over',
};

function OfferFacts({ o }: { o: Offer }) {
  if (o.release) return (
    <p className="help">
      Check out by {shortDate(o.release.lastCheckout)} · one ticket is one skier for one day · {o.release.ticketsLeft} tickets held
      {Object.entries(o.release.tiers).map(([n, tier]) => <span key={n}><br />{n} nights · {Number(n) - 1} ski {n === '2' ? 'day' : 'days'} · {dollars(tier.ticketPriceCents)} per ticket · {Object.keys(tier.packageMap).join(', ')}</span>)}
    </p>
  );
  const perPackage = o.ticketsPerUnit * o.ticketPriceCents + (o.roomTotalCents ?? 0);
  return (
    <>
      <p className="help">
        {o.roomLabel} · {o.nights} nights · {o.guestsPerRoom === 2 ? 'two guests' : 'one guest'} per room · {o.ticketsPerUnit} ticket{o.ticketsPerUnit > 1 ? 's' : ''} at {dollars(o.ticketPriceCents)}
        {o.roomTotalCents ? <> · room {dollars(o.roomTotalCents)} at full rate · about {dollars(perPackage)} + tax</> : null}
      </p>
      <p className="help">
        Arrivals: {o.arrivals.map(shortDate).join(', ')} · up to {o.units} package{o.units > 1 ? 's' : ''} · promo <b>{o.promo}</b>
        {o.packageId ? <> · MyPMS package <b>{o.packageId}</b></> : <> · <span className="tag tag--warn">no MyPMS package yet</span></>}
        {o.endsAt ? <> · shows until {when(o.endsAt)}</> : null}
      </p>
      {o.reason && <p className="help">Why: {o.reason}</p>}
    </>
  );
}

function BookingRow({ b }: { b: Booking }) {
  return (
    <tr>
      <td>{shortDate(b.arrival)}</td>
      <td>{b.rooms} room{b.rooms > 1 ? 's' : ''}, {b.guests} guest{b.guests > 1 ? 's' : ''}, {b.nights} nights</td>
      <td>{b.tickets}</td>
      <td>{b.confirmation ? `#${b.confirmation}` : '—'}</td>
      <td><span className={`tag${b.status === 'cancelled' ? ' tag--warn' : ''}`}>{b.status === 'issued' ? 'handed over' : b.status}</span></td>
      <td>
        {b.status === 'booked' && (
          <span className="row-actions">
            <form action={issued.bind(null, b.id)}><button type="submit" className="btn btn--sm btn--navy">Tickets handed over</button></form>
            <form action={cancelled.bind(null, b.id)}><button type="submit" className="btn btn--sm">Cancelled</button></form>
          </span>
        )}
      </td>
    </tr>
  );
}

async function LiveOffer({ o, today }: { o: Offer; today: string }) {
  const bookings = await bookingsFor(o.id);
  const { ok, arrivals, left } = bookableNow(o, today);
  const first = arrivals[0] ?? o.arrivals[0];
  const sample = o.release?.tiers[o.nights];
  const test = bookingCenterUrl({ checkIn: first, checkOut: addDays(first, o.nights), roomType: sample ? Object.keys(sample.packageMap)[0] : o.roomTypes[0], promo: o.promo.toLowerCase() });
  return (
    <div className="adm-card">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h2>{o.title}</h2>
        <span className="tag">{o.status === 'ended' ? 'ended' : ok ? `live · ${left} left` : 'live, but not showing'}</span>
      </div>
      <OfferFacts o={o} />
      {!ok && o.status === 'live' && <p className="note">Guests can’t see it right now: {left === 0 ? 'it’s sold out' : arrivals.length === 0 ? 'every arrival date has passed' : 'its time is up'}. End it to release the tickets.</p>}
      <p className="help"><BookingCenterLink staffPreview href={test} target="_blank" rel="noopener">Open it on BookingCenter</BookingCenterLink> (the link guests get) to check the package shows and prices right.</p>

      <form action={booked} className="adm-grid" style={{ alignItems: 'end' }}>
        <input type="hidden" name="offer_id" value={o.id} />
        <label className="f">Arrival
          <select name="arrival" defaultValue={first}>{o.arrivals.map((d) => <option key={d} value={d}>{shortDate(d)}</option>)}</select>
        </label>
        {o.release ? <>
          <input type="hidden" name="rooms" value="1" />
          <input type="hidden" name="entry_id" value={randomUUID()} />
          <label className="f">Room type<select name="room_type">{o.roomTypes.map((code) => <option key={code}>{code}</option>)}</select></label>
          <label className="f">Nights<select name="nights">{Object.keys(o.release.tiers).map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="f">Lift tickets booked<input type="number" name="passes" min={1} max={o.release.maxTickets} required /></label>
        </> : <label className="f">Rooms<input type="text" inputMode="numeric" name="rooms" defaultValue="1" /></label>}
        <label className="f">Overnight guests<input type="text" inputMode="numeric" name="guests" defaultValue={String(o.guestsPerRoom)} /></label>
        <label className="f">BookingCenter booking ID<input type="text" name="confirmation" placeholder="10714711" /></label>
        <button type="submit" className="btn btn--amber">Mark booked</button>
      </form>
      <p className="help">{o.release ? 'Copy the nights, overnight guests and number of lift tickets (skiers × ski days) from the confirmed booking.' : 'Two guests per room at most.'} Guest names stay in BookingCenter.</p>

      {bookings.length > 0 && (
        <div className="tbl">
          <table>
            <thead><tr><th>Arrives</th><th>Party</th><th>Tickets</th><th>Booking</th><th>Status</th><th /></tr></thead>
            <tbody>{bookings.map((b) => <BookingRow key={b.id} b={b} />)}</tbody>
          </table>
        </div>
      )}
      {o.status === 'live' && <div className="row-actions">
        <form action={endNow.bind(null, o.id)}><button type="submit" className="btn btn--sm btn--navy">End it</button></form>
        <form action={withdraw.bind(null, o.id)}><button type="submit" className="btn btn--sm">Withdraw (a mistake)</button></form>
        <span className="help">Either way, bookings already made stand and unsold tickets go back in stock.</span>
      </div>}
    </div>
  );
}

function NewOfferForm({ state, today }: { state: SkiState; today: string }) {
  const s = state.settings;
  const suggested = [0, 1, 2].map((n) => addDays(today, n + 2)).join(', ');
  return (
    <form action={newOffer} className="adm-card">
      <h2>New offer</h2>
      <p className="help">Saves as a suggestion. Set up the matching package in MyPMS, then publish it here.</p>
      <div className="adm-grid">
        <label className="f">Name guests see<input type="text" name="title" defaultValue="Ski & Stay: two nights, two lift tickets" /></label>
        <label className="f">Rooms, as guests read it<input type="text" name="room_label" defaultValue="A king room" /></label>
        <label className="f">BookingCenter room types<input type="text" name="room_types" defaultValue="K, KVIEW, KDVIEW, GFK" /></label>
        <label className="f">Nights
          <select name="nights" defaultValue="2"><option value="2">2 nights (1 ski day)</option><option value="3">3 nights (2 ski days)</option><option value="4">4 nights (3 ski days)</option><option value="5">5 nights (4 ski days)</option></select>
        </label>
        <label className="f">Guests per room
          <select name="guests_per_room" defaultValue="2"><option value="2">Two</option><option value="1">One</option></select>
        </label>
        <label className="f">Arrival dates<input type="text" name="arrivals" defaultValue={suggested} /></label>
        <label className="f">Packages to sell<input type="text" inputMode="numeric" name="units" defaultValue="2" /></label>
        <label className="f">Price per lift ticket ($)<input type="text" inputMode="decimal" name="ticket_price" defaultValue="79" /></label>
        <label className="f">Room total at full rate ($, optional)<input type="text" inputMode="decimal" name="room_total" placeholder="360" /></label>
        <label className="f">Promo code (BookingCenter)<input type="text" name="promo" defaultValue={s.promo} /></label>
        <label className="f">MyPMS package ID<input type="text" name="package_id" placeholder="SKIK2" /></label>
        <label className="f">Last day it shows<input type="date" name="ends_on" /></label>
      </div>
      <label className="f">A line for guests (optional)<textarea name="blurb" style={{ minHeight: 70 }} defaultValue="Two nights on the Truckee River and a day at Palisades Tahoe for two. Your lift tickets are waiting at the front desk." /></label>
      <label className="f">Note to self (optional)<input type="text" name="reason" placeholder="Intro test: Dec 7–10 midweeks are 15 of 19 open" /></label>
      <p className="help">Tickets can’t go below {dollars(s.minTicketCents)}. Arrival dates look like 2026-12-07, separated by commas.</p>
      <div><button type="submit" className="btn btn--amber">Save suggestion</button></div>
    </form>
  );
}

const RUN: Record<string, string> = { suggest: 'Suggested', publish: 'Published', hold: 'Held', skipped: 'Skipped', error: 'Error' };

/** Where the public deal shows besides /stay/packages. Both only while a deal is live. */
function DisplayCard({ state }: { state: SkiState }) {
  const d = { banner: 'off', home: false, ...((state.settings as { display?: { banner?: string; home?: boolean } }).display ?? {}) };
  return (
    <form action={display} className="adm-card">
      <h2>On the website</h2>
      <p className="help">The full widget is always on Packages while a deal is live. These add a banner and a home-page card; both disappear by themselves when no deal is live.</p>
      <div className="adm-grid" style={{ alignItems: 'end' }}>
        <label>Deal banner
          <select name="banner" defaultValue={d.banner}>
            <option value="off">Off</option>
            <option value="top">Top of every page</option>
            <option value="bottom">Bottom of every page</option>
          </select>
        </label>
        <label className="row-actions"><input type="checkbox" name="home" defaultChecked={d.home} /> Card on the home page</label>
        <button type="submit" className="btn btn--sm btn--navy">Save</button>
      </div>
    </form>
  );
}

export default async function SkiAdmin({ searchParams }: { searchParams: { ok?: string; err?: string } }) {
  let state: SkiState;
  try {
    state = await getState();
  } catch {
    return (
      <>
        <h1>Ski &amp; Stay</h1>
        <p className="note">Ski &amp; Stay switches on once <code>supabase/site_skistay.sql</code> has been run in the database.</p>
      </>
    );
  }
  const today = todayInTahoe();
  const [{ periods, balances }, suggested, live, past, ledger, runs] = await Promise.all([
    ledgerBalances(), listOffers(['suggested']), listOffers(['live']), listOffers(['ended', 'withdrawn', 'declined'], 15), recentLedger(30),
    recentDecisions(8).catch(() => []),
  ]);
  const total = Object.values(balances).reduce(
    (a, b) => ({ budget: a.budget + b.budget, pledged: a.pledged + b.pledged, booked: a.booked + b.booked, issued: a.issued + b.issued, free: a.free + b.free }),
    { budget: 0, pledged: 0, booked: 0, issued: 0, free: 0 },
  );

  return (
    <>
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h1>Ski &amp; Stay</h1>
        <span className="row-actions">
          <span className="tag">{state.mode === 'auto' ? 'Auto' : 'Suggest'} mode</span>
          {state.paused && <span className="tag tag--warn">Paused</span>}
          <form action={pause.bind(null, !state.paused)}><button type="submit" className="btn btn--sm btn--navy">{state.paused ? 'Resume' : 'Pause'}</button></form>
          <form action={mode.bind(null, state.mode === 'auto' ? 'suggest' : 'auto')}><button type="submit" className="btn btn--sm">{state.mode === 'auto' ? 'Back to suggest' : 'Switch to auto'}</button></form>
        </span>
      </div>
      {searchParams.ok && <p className="ok" role="status">{searchParams.ok}</p>}
      {searchParams.err && <p className="err" role="alert">{searchParams.err}</p>}

      <DisplayCard state={state} />

      <div className="adm-card tbl">
        <h2>Lift tickets ({total.free} free of {total.budget})</h2>
        <table>
          <thead><tr><th>Ski dates</th><th>Budget</th><th>Held by offers</th><th>Booked</th><th>Handed over</th><th>Free</th></tr></thead>
          <tbody>
            {periods.map((p) => {
              const b = balances[p.id];
              return <tr key={p.id}><td>{p.label}</td><td>{b.budget}</td><td>{b.pledged}</td><td>{b.booked}</td><td>{b.issued}</td><td style={{ fontWeight: 700 }}>{b.free}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="help">A package spends from the period of each ski date. One period never borrows from another; move budget below if you want to.</p>
      </div>

      {suggested.length > 0 && <h2>Waiting for a yes</h2>}
      {suggested.map((o) => (
        <div key={o.id} className="adm-card">
          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
            <h2>{o.title}</h2>
            <span className="tag">{o.source === 'evaluator' ? 'suggested by the evaluator' : 'saved by management'}</span>
          </div>
          <OfferFacts o={o} />
          {!o.packageId && <p className="note">Set up its package in MyPMS (behind promo code {o.promo}) before publishing, or guests will see plain rooms on BookingCenter.</p>}
          <div className="row-actions">
            <form action={publish.bind(null, o.id)}><button type="submit" className="btn btn--amber">Publish</button></form>
            <form action={decline.bind(null, o.id)}><button type="submit" className="btn btn--sm">Decline</button></form>
          </div>
        </div>
      ))}

      {live.length > 0 && <h2>Live on the Packages page</h2>}
      {live.map((o) => <LiveOffer key={o.id} o={o} today={today} />)}

      <NewOfferForm state={state} today={today} />

      <div className="adm-grid">
        <form action={adjust} className="adm-card">
          <h2>Add or remove tickets</h2>
          <label className="f">Ski dates<select name="period">{periods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label className="f">How many (use a minus to remove)<input type="text" inputMode="numeric" name="qty" placeholder="-1" /></label>
          <label className="f">Why<input type="text" name="note" placeholder="Sold one at the desk" /></label>
          <div><button type="submit" className="btn btn--sm btn--navy">Save</button></div>
        </form>
        <form action={move} className="adm-card">
          <h2>Move budget between periods</h2>
          <label className="f">From<select name="from">{periods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label className="f">To<select name="to" defaultValue={periods[1]?.id}>{periods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label className="f">How many<input type="text" inputMode="numeric" name="qty" placeholder="5" /></label>
          <label className="f">Why (optional)<input type="text" name="note" /></label>
          <div><button type="submit" className="btn btn--sm btn--navy">Move</button></div>
        </form>
      </div>

      <div className="adm-card tbl">
        <h2>Ticket record</h2>
        <table>
          <thead><tr><th>When</th><th>What</th><th>Period</th><th>Tickets</th><th>Note</th></tr></thead>
          <tbody>
            {ledger.map((l) => (
              <tr key={l.id}><td>{when(l.createdAt)}</td><td>{KIND[l.kind] ?? l.kind}</td><td>{periods.find((p) => p.id === l.period)?.label ?? l.period}</td><td>{l.qty > 0 ? `+${l.qty}` : l.qty}</td><td>{l.note ?? ''}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="adm-card tbl">
        <h2>Evaluator runs</h2>
        {runs.length === 0 ? (
          <p className="help">It runs at 6:20 AM and 4:20 PM, checks the next two weeks in BookingCenter, and suggests one package when midweek nights are quiet and tickets are free. Nothing has run yet.</p>
        ) : (
          <table>
            <thead><tr><th>When</th><th>Result</th><th>Why</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}><td>{when(r.createdAt)}</td><td>{RUN[r.action] ?? r.action}{r.model === 'code' ? ' (code pick)' : ''}</td><td>{r.note}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {past.filter((o) => o.release && o.status === 'ended').map((o) => (
        <details key={o.id}><summary>Record or update a booking for {o.title} · {shortDate(o.arrivals[0])}</summary><LiveOffer o={o} today={today} /></details>
      ))}
      {past.length > 0 && (
        <div className="adm-card tbl">
          <h2>Past offers</h2>
          <table>
            <thead><tr><th>Offer</th><th>Arrivals</th><th>Sold</th><th>Ended</th></tr></thead>
            <tbody>
              {past.map((o) => (
                <tr key={o.id}><td>{o.title} <span className="tag">{o.status}</span></td><td>{o.arrivals.map(shortDate).join(', ')}</td><td>{o.release ? `${o.sold} bookings` : `${o.sold} of ${o.units}`}</td><td>{o.endedAt ? when(o.endedAt) : ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
