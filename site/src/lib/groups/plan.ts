// The group builder's rules. Pure: the page passes in BookingCenter's open rooms for the whole stay (searched
// with the guests per room, so every room listed fits them) and gets back whether the group fits, a starting
// mix and the totals. Every price is BookingCenter's; nothing is discounted or invented here.
//
// Unlike the demo (which added up one-night searches), this works from ONE search for the whole stay: on
// production a one-night search comes back closed on minimum-stay dates, and the whole-stay answer already
// counts the rooms open every night.

export type GroupRoom = { code: string; name: string; unitsLeft: number; sleeps: number; beforeTax: number; afterTax: number; deposit: number | null };
export type Mix = Record<string, number>;
export type MixTotal = { rooms: number; beforeTax: number; taxes: number; afterTax: number; deposits: number; depositsKnown: boolean };

export const GROUP_MIN = 2;
export const GROUP_MAX = 19; // every room in the lodge

/** Rooms open for the whole stay that sleep the guests per room. */
export function roomsOpen(rooms: GroupRoom[], guestsPerRoom: number): number {
  return rooms.filter((r) => r.sleeps >= guestsPerRoom).reduce((sum, r) => sum + r.unitsLeft, 0);
}

/** A starting mix: the lowest-priced rooms first, until the group is covered (or the rooms run out). */
export function startingMix(rooms: GroupRoom[], need: number, guestsPerRoom: number): Mix {
  const mix: Mix = {};
  let left = need;
  for (const r of [...rooms].filter((r) => r.sleeps >= guestsPerRoom).sort((a, b) => a.afterTax - b.afterTax || a.code.localeCompare(b.code))) {
    if (left <= 0) break;
    const take = Math.min(r.unitsLeft, left);
    if (take > 0) mix[r.code] = take;
    left -= take;
  }
  return mix;
}

/** A mix with every count a whole number within what's open; unknown room types dropped. */
export function cleanMix(rooms: GroupRoom[], mix: Mix): Mix {
  const out: Mix = {};
  for (const r of rooms) {
    const n = Math.floor(Number(mix[r.code] ?? 0));
    if (Number.isFinite(n) && n > 0) out[r.code] = Math.min(n, r.unitsLeft);
  }
  return out;
}

export function mixTotal(rooms: GroupRoom[], mix: Mix): MixTotal {
  let count = 0, before = 0, after = 0, deposits = 0, depositsKnown = true;
  for (const r of rooms) {
    const n = mix[r.code] ?? 0;
    if (n <= 0) continue;
    count += n;
    before += n * r.beforeTax;
    after += n * r.afterTax;
    if (r.deposit === null) depositsKnown = false;
    else deposits += n * r.deposit;
  }
  const cents = (x: number) => Math.round(x * 100) / 100;
  return { rooms: count, beforeTax: cents(before), taxes: cents(after - before), afterTax: cents(after), deposits: cents(deposits), depositsKnown };
}
