import { arrivalFrom, savedArrival, type Arrival } from './arrival';

// Tells us, and Google, when an ad led someone to checkout (Alex, Dec 30 2026). BookingCenter takes the booking on its
// own site, so "went to checkout" is the last step we can see; the checkout log on /admin/submissions says what they
// picked, and BookingCenter says whether it was booked.
//
// Google's tag loads ONLY for someone who came from one of our Google ads, only on the real domain, and not when the
// browser asks not to be tracked (Global Privacy Control or Do Not Track). Ad personalization is off: it counts, it
// doesn't build audiences. /privacy describes exactly this: change them together.

const GOOGLE_ADS_ID = 'AW-18617081846';
/** Google Ads > Goals > "Went to checkout" (one per ad click). */
const WENT_TO_CHECKOUT = `${GOOGLE_ADS_ID}/aEMxCJ-04tgdEPa_qK1F`;
const KEY = 'rr-came-from';

type Gtag = (...args: unknown[]) => void;
type AdsWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag };

// The label when the browser won't let us save it (private windows): good for this visit.
let current: Arrival | null = null;

export function cameFrom(): Arrival | null {
  if (current) return current;
  try {
    return savedArrival(window.localStorage.getItem(KEY), Date.now());
  } catch {
    return null;
  }
}

function asksNotToBeTracked(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1';
}

function loadGoogleTag() {
  const w = window as AdsWindow;
  if (w.gtag || !/(^|\.)riverranchlodge\.com$/.test(window.location.hostname) || asksNotToBeTracked()) return;
  const layer = (w.dataLayer ??= []);
  // Google's tag reads the arguments object itself, so this can't be a rest-parameter arrow.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('set', 'allow_ad_personalization_signals', false);
  w.gtag('config', GOOGLE_ADS_ID);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`;
  document.head.appendChild(s);
}

/** Once per page load: remember where this visit came from, and load Google's tag for its ad visitors. */
export function noteArrival() {
  const now = arrivalFrom(window.location.search);
  if (now) {
    current = now;
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ from: now, at: Date.now() }));
    } catch {
      // Kept for this visit only.
    }
  }
  if (cameFrom() === 'Google ad') loadGoogleTag();
}

/** The checkout log's address with where the guest came from. */
export function withArrival(url: string): string {
  const from = cameFrom();
  return from && !/[?&]from=/.test(url) ? `${url}${url.includes('?') ? '&' : '?'}from=${encodeURIComponent(from)}` : url;
}

/** Tells Google that an ad visitor went to checkout, and for how much. Does nothing for everyone else. */
export function reportCheckout(total?: number) {
  try {
    (window as AdsWindow).gtag?.('event', 'conversion', { send_to: WENT_TO_CHECKOUT, value: total ?? 0, currency: 'USD', transport_type: 'beacon' });
  } catch {
    // Counting is a nicety; never block a booking on it.
  }
}
