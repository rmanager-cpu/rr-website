import 'server-only';
import { request } from 'node:https';
import { gunzipSync } from 'node:zlib';
import { parseAvailability, type Availability } from './parse';

// Read-only calls to BookingCenter's XML web service: what's open for a stay, and what it costs. The key stays
// on the server and only ever goes to a bookingcenter.com address over https. Booking itself happens on
// BookingCenter's own pages (lib/bookingcenter.ts builds the link); nothing here can create a reservation.
//
// Settings: BOOKINGCENTER_API_URL (production: https://ws.bookingcenter.com/), BOOKINGCENTER_API_KEY,
// BOOKINGCENTER_SITE_ID (RIVERR). On a production build a test-system address counts as not set up, so guests
// never see test prices, unless BOOKINGCENTER_ALLOW_TEST_RATES=true (for a preview).

const TIMEOUT_MS = 12_000;
const CACHE_MS = 3 * 60_000; // repeat searches within a few minutes don't go back to BookingCenter
const CACHE_MAX = 500;

type Config = { base: string; key: string; site: string; test: boolean };

/** What the settings say, for the staff check page. Never carries the key. */
export type SettingsReport = { host: string | null; test: boolean; keySet: boolean; site: string | null; live: boolean; problem: string | null };

function readSettings(): { config: Config | null; problem: string | null; host: string | null } {
  const { BOOKINGCENTER_API_URL: url, BOOKINGCENTER_API_KEY: key, BOOKINGCENTER_SITE_ID: site } = process.env;
  if (!url) return { config: null, problem: 'BOOKINGCENTER_API_URL isn’t set.', host: null };
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { config: null, problem: 'BOOKINGCENTER_API_URL isn’t a web address.', host: null };
  }
  const host = parsed.hostname;
  if (parsed.protocol !== 'https:') return { config: null, problem: 'BOOKINGCENTER_API_URL has to start with https://', host };
  if (!host.endsWith('.bookingcenter.com')) return { config: null, problem: 'BOOKINGCENTER_API_URL has to be a bookingcenter.com address.', host };
  if (!key?.trim()) return { config: null, problem: 'BOOKINGCENTER_API_KEY isn’t set.', host };
  if (!site?.trim()) return { config: null, problem: 'BOOKINGCENTER_SITE_ID isn’t set.', host };
  const base = parsed.href.endsWith('/') ? parsed.href : `${parsed.href}/`;
  return { config: { base, key: key.trim(), site: site.trim(), test: host.includes('-test') }, problem: null, host };
}

const testBlocked = (c: Config) => c.test && process.env.NODE_ENV === 'production' && process.env.BOOKINGCENTER_ALLOW_TEST_RATES !== 'true';

/** The settings to call with, or null when live prices are off. `allowTest` is for the staff check page. */
function config(opts: { allowTest?: boolean } = {}): Config | null {
  const { config: c } = readSettings();
  if (!c || (!opts.allowTest && testBlocked(c))) return null;
  return c;
}

export const liveRatesOn = () => config() !== null;

export function settingsReport(): SettingsReport {
  const { config: c, problem, host } = readSettings();
  const blocked = c ? testBlocked(c) : false;
  return {
    host,
    test: Boolean(host?.includes('-test')),
    keySet: Boolean(process.env.BOOKINGCENTER_API_KEY?.trim()),
    site: process.env.BOOKINGCENTER_SITE_ID?.trim() || null,
    live: Boolean(c) && !blocked,
    problem: problem ?? (blocked ? 'This is the test system on a production build, so guests get the plain handoff to BookingCenter.' : null),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The reply as text. It can carry PHP warnings ahead of the XML, and come gzipped despite what was asked. */
function replyText(raw: Buffer): string {
  const text = raw.toString('latin1');
  const start = text.indexOf('<?xml');
  if (start >= 0) return text.slice(start);
  const zipped = raw.indexOf(Buffer.from([0x1f, 0x8b]));
  if (zipped < 0) return text;
  const unzipped = gunzipSync(raw.subarray(zipped)).toString('latin1');
  return unzipped.slice(Math.max(0, unzipped.indexOf('<?xml')));
}

/** One availability call. Errors never carry the request, so never the key. */
async function askBookingCenter(c: Config, q: StayQuery): Promise<string> {
  const body =
    `<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>` +
    `<OTA_HotelAvailRQ xmlns="http://www.opentravel.org/OTA/2003/05/hotelavail"><parameters Version="1.001">` +
    `<POS><Source ISOCurrency="USD"/><RequestorID OTA_CodeType="10" ID="${esc(c.site)}" MessagePassword="${esc(c.key)}"/></POS>` +
    `<AvailRequestSegments><AvailRequestSegment><StayDateRange Start="${q.checkIn}" End="${q.checkOut}"/>` +
    `<RoomStayCandidates><RoomStayCandidate Quantity="1"><GuestCounts IsPerRoom="false"><GuestCount AgeQualifyingCode="10" Count="${q.guests}"/></GuestCounts></RoomStayCandidate></RoomStayCandidates>` +
    `<HotelSearchCriteria><Criterion><HotelRef ChainCode="BC" HotelCode="${esc(c.site)}" AgentCode="BC"/></Criterion></HotelSearchCriteria>` +
    `</AvailRequestSegment></AvailRequestSegments></parameters></OTA_HotelAvailRQ></soap:Body></soap:Envelope>`;
  const res = await post(`${c.base}hotel_availability.php`, {
    'Content-Type': 'text/xml; charset=utf-8', SOAPAction: 'www.bookingcenter.com/xml:HotelAvailIn', 'Accept-Encoding': 'identity',
  }, body);
  if (res.status < 200 || res.status > 299) throw new Error(`BookingCenter availability answered ${res.status}`);
  return replyText(res.raw);
}

/**
 * One POST, made with Node's own https rather than fetch. Next.js watches fetch: an uncached fetch inside a page
 * that rebuilds every few minutes (Packages, the ski banner) makes the rebuild fail, so the old page kept
 * showing and a newly published ski package never appeared (Dec 5, 2026). Freshness is our own cache's job
 * (CACHE_MS); routes that must be fresh every time are force-dynamic. Errors never carry the body, so never the key.
 */
function post(url: string, headers: Record<string, string>, body: string): Promise<{ status: number; raw: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: 'POST', headers: { ...headers, 'Content-Length': String(Buffer.byteLength(body)) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => { clearTimeout(timer); resolve({ status: res.statusCode ?? 0, raw: Buffer.concat(chunks) }); });
      res.on('error', (e) => { clearTimeout(timer); reject(e); });
    });
    const timer = setTimeout(() => req.destroy(new Error('BookingCenter availability took too long')), TIMEOUT_MS);
    req.on('error', (e) => { clearTimeout(timer); reject(e); });
    req.end(body);
  });
}

export type StayQuery = { checkIn: string; checkOut: string; guests: number };
export type LiveAvailability = Availability & { test: boolean; checkedAt: string };

const cache = new Map<string, { at: number; value: Promise<LiveAvailability> }>();

/** What's open for a stay and what it costs, or null when live prices are off. Throws when BookingCenter can't
 *  be reached or answers with an error. `fresh` skips the cache; `allowTest` is for the staff check page. */
export function liveAvailability(q: StayQuery, opts: { fresh?: boolean; allowTest?: boolean } = {}): Promise<LiveAvailability> | null {
  const c = config({ allowTest: opts.allowTest });
  if (!c) return null;
  const key = `${c.base}|${q.checkIn}|${q.checkOut}|${q.guests}`;
  const hit = cache.get(key);
  if (!opts.fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = askBookingCenter(c, q).then((xml) => ({ ...parseAvailability(xml), test: c.test, checkedAt: new Date().toISOString() }));
  value.catch(() => cache.delete(key)); // a failure isn't kept, so the next guest tries again
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
