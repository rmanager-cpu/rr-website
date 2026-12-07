import { roomTypes } from '@/content/rooms';
import { liveAvailability, settingsReport, type LiveAvailability } from '@/lib/bookingcenter/api';
import { bookingCenterUrl } from '@/lib/bookingcenter';
import { BookingCenterLink } from '@/components/booking/BookingCenterLink';

export const dynamic = 'force-dynamic';

// Staff check: are live prices on, and what does BookingCenter say for a stay? Every room type, open or not,
// with the reason a closed one gives. Read-only: it never books, holds or saves anything, and never shows the key.

const isDate = (s: string | undefined): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function BookingCenterCheck({ searchParams }: { searchParams: { in?: string; out?: string; guests?: string } }) {
  const s = settingsReport();
  const checkIn = isDate(searchParams.in) ? searchParams.in : '';
  const checkOut = isDate(searchParams.out) ? searchParams.out : '';
  const guests = Math.min(4, Math.max(1, Number(searchParams.guests) || 2));

  let result: LiveAvailability | null = null;
  let error: string | null = null;
  if (checkIn && checkOut && checkOut > checkIn) {
    try {
      result = (await liveAvailability({ checkIn, checkOut, guests }, { fresh: true, allowTest: true })) ?? null;
      if (!result) error = s.problem ?? 'Live prices are off.';
    } catch (e) {
      error = e instanceof Error ? e.message : 'BookingCenter didn’t answer.';
    }
  }
  const listed = new Set([...(result?.rooms ?? []).map((r) => r.code), ...(result?.closed ?? []).map((c) => c.code)]);
  const missing = result ? roomTypes.filter((r) => !listed.has(r.code)) : [];

  return (
    <>
      <h1>BookingCenter check</h1>
      <div className="adm-card">
        <h2>Settings</h2>
        <p>
          {s.live ? <span className="tag">Live prices on</span> : <span className="tag tag--warn">Live prices off</span>}{' '}
          {s.host ? <>System: <b>{s.host}</b>{s.test ? ' (test)' : ' (production)'}</> : 'No system address set.'} · Key {s.keySet ? 'set' : 'missing'} · Site {s.site ?? 'missing'}
        </p>
        {s.problem && <p className="help">{s.problem}</p>}
        <p className="help">Guests see live prices on Rooms and Groups only when this says on. Booking always finishes on BookingCenter’s own pages.</p>
      </div>

      <form className="adm-card" method="get" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <label>Check in<br /><input type="date" name="in" defaultValue={checkIn} required /></label>
        <label>Check out<br /><input type="date" name="out" defaultValue={checkOut} required /></label>
        <label>Guests per room<br />
          <select name="guests" defaultValue={String(guests)}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
        <button type="submit" className="btn btn--sm">Ask BookingCenter</button>
      </form>

      {error && <p className="note">{error}</p>}
      {result && (
        <div className="adm-card tbl">
          <p className="help">
            {result.test ? 'Test system. ' : 'Production. '}Asked {new Date(result.checkedAt).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })}.{' '}
            <BookingCenterLink staffPreview href={bookingCenterUrl({ checkIn, checkOut })} target="_blank" rel="noopener">Open BookingCenter’s page for these dates</BookingCenterLink>
          </p>
          <table>
            <thead><tr><th>Room</th><th>Status</th><th>Left</th><th>Sleeps</th><th>Before tax</th><th>With tax</th><th>Deposit</th></tr></thead>
            <tbody>
              {result.rooms.map((r) => (
                <tr key={r.code}>
                  <td><b>{r.name}</b><div className="help">{r.code} · {r.plan}</div></td>
                  <td>Open</td><td>{r.unitsLeft}</td><td>{r.sleeps}</td><td>{money(r.beforeTax)}</td><td>{money(r.afterTax)}</td><td>{r.deposit !== null ? money(r.deposit) : '—'}</td>
                </tr>
              ))}
              {result.closed.map((c) => (
                <tr key={c.code}>
                  <td><b>{c.name}</b><div className="help">{c.code}</div></td>
                  <td colSpan={6}><span className="tag tag--warn">Closed</span> {c.reason || 'no reason given'}</td>
                </tr>
              ))}
              {missing.map((r) => (
                <tr key={r.code}>
                  <td><b>{r.name}</b><div className="help">{r.code}</div></td>
                  <td colSpan={6} className="help">Not in BookingCenter’s answer: booked up, or doesn’t sleep {guests}.</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
