// node --test tests/bookingcenter.test.mjs  (Node 24 runs the .ts imports directly)
// Made-up answers in the shape production sends; no BookingCenter files are kept in the repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minStayNights, parseAvailability } from '../src/lib/bookingcenter/parse.ts';
import { cleanMix, mixTotal, roomsOpen, startingMix } from '../src/lib/groups/plan.ts';

const reply = (stays) => `<?xml version="1.0"?><soap:Envelope><soap:Body><OTA_HotelAvailRS Target="Production"><RoomStays>${stays.join('')}</RoomStays></OTA_HotelAvailRS></soap:Body></soap:Envelope>`;
const open = ({ code, plan = `${code}-X`, units, sleeps = 2, before, after, deposit = '100.00', name = code }) =>
  `<RoomStay><RatePlans><RatePlan RatePlanCode="${plan}" IsAvailable="Y"/></RatePlans><RoomTypes><RoomType RoomTypeCode="${code}" NumberOfUnits="${units}" NumberOfGuests="${sleeps}"><RoomTypeName><Text><![CDATA[${name}]]></Text></RoomTypeName></RoomType></RoomTypes>` +
  `<RoomRates><RoomRate><Rates><Rate><Base AmountBeforeTax="${before}" AmountAfterTax="${after}"/><PaymentPolicy><GuaranteePayment GuaranteeType="Deposit"><AmountPercent Amount="${deposit}"/></GuaranteePayment><GuaranteeDescription><Text><![CDATA[One night plus tax.]]></Text></GuaranteeDescription></PaymentPolicy></Rate></Rates></RoomRate></RoomRates></RoomStay>`;
const shut = ({ code, reason = '', name = code }) =>
  `<RoomStay><RatePlans><RatePlan RatePlanCode="${code}-X" IsAvailable="N"/></RatePlans><RoomTypes><RoomType RoomTypeCode="${code}" NumberOfUnits="0"><RoomTypeName><Text><![CDATA[${name}]]></Text></RoomTypeName></RoomType></RoomTypes>` +
  `<RoomRates><RoomRate><Rates><Rate>${reason ? `<RateRestriction><Text><![CDATA[${reason}]]></Text></RateRestriction>` : ''}</Rate></Rates></RoomRate></RoomRates></RoomStay>`;

test('open rooms: whole-stay totals, units, sleeps, deposit, policy', () => {
  const a = parseAvailability(reply([open({ code: 'KDVIEW', units: 3, before: '620.00', after: '697.50', deposit: '206.67', name: 'King bed, deck on terrace' })]));
  assert.equal(a.rooms.length, 1);
  assert.deepEqual(
    { ...a.rooms[0] },
    { code: 'KDVIEW', name: 'King bed, deck on terrace', plan: 'KDVIEW-X', unitsLeft: 3, sleeps: 2, beforeTax: 620, afterTax: 697.5, deposit: 206.67, policy: 'One night plus tax.' },
  );
  assert.deepEqual(a.closed, []);
  assert.equal(a.minNights, null);
});

test('a one-night search on a minimum-stay date: everything closed, with the minimum', () => {
  const a = parseAvailability(reply([shut({ code: 'K', reason: 'Minimum Stay is 2 Nights' }), shut({ code: 'RIVQ', reason: 'Minimum Stay is 3 Nights' })]));
  assert.equal(a.rooms.length, 0);
  assert.equal(a.closed.length, 2);
  assert.equal(a.minNights, 2);
});

test('a room type sent once per rate plan keeps its lowest price', () => {
  const a = parseAvailability(reply([
    open({ code: 'ADA', plan: 'ADA-K', units: 1, before: '650.00', after: '731.25' }),
    open({ code: 'ADA', plan: 'ADA-1QB5', units: 1, before: '560.00', after: '630.00' }),
  ]));
  assert.equal(a.rooms.length, 1);
  assert.equal(a.rooms[0].afterTax, 630);
  assert.equal(a.rooms[0].plan, 'ADA-1QB5');
});

test('a type open on one plan and closed on another counts as open', () => {
  const a = parseAvailability(reply([shut({ code: 'ADA', reason: 'Minimum Stay is 2 Nights' }), open({ code: 'ADA', units: 1, before: '500.00', after: '562.50' })]));
  assert.equal(a.rooms.length, 1);
  assert.deepEqual(a.closed, []);
  assert.equal(a.minNights, null);
});

test('open rooms come back cheapest first; zero units or a missing price is closed', () => {
  const a = parseAvailability(reply([
    open({ code: 'B', units: 1, before: '700', after: '787.5' }),
    open({ code: 'A', units: 2, before: '500', after: '562.5' }),
    open({ code: 'Z', units: 0, before: '400', after: '450' }),
  ]));
  assert.deepEqual(a.rooms.map((r) => r.code), ['A', 'B']);
  assert.deepEqual(a.closed.map((c) => c.code), ['Z']);
});

test('"no availability" is an empty answer; any other error throws', () => {
  assert.deepEqual(parseAvailability('<OTA_HotelAvailRS><Errors><Error ShortText="No availability for these dates"/></Errors></OTA_HotelAvailRS>'), { rooms: [], closed: [], minNights: null });
  assert.throws(() => parseAvailability('<OTA_HotelAvailRS><Errors><Error ShortText="Invalid password"/></Errors></OTA_HotelAvailRS>'), /Invalid password/);
  assert.throws(() => parseAvailability('<html>Service down</html>'), /unreadable/);
});

test('a stay of $1,000 or more is open, not closed: BookingCenter sends its totals with a comma', () => {
  const a = parseAvailability(reply([
    open({ code: 'K', units: 2, before: '1,000.00', after: '1,125.00', deposit: '200.00' }),
    shut({ code: 'K', reason: 'Maximum Stay is 2 Nights' }),
  ]));
  assert.equal(a.rooms.length, 1);
  assert.equal(a.rooms[0].beforeTax, 1000);
  assert.equal(a.rooms[0].afterTax, 1125);
  assert.deepEqual(a.closed, []);
});

test('minimum-stay notes', () => {
  assert.equal(minStayNights('Minimum Stay is 3 Nights'), 3);
  assert.equal(minStayNights('minimum stay 2 nights'), 2);
  assert.equal(minStayNights('Closed to arrival'), null);
});

const rooms = [
  { code: 'KDVIEW', name: 'King deck', unitsLeft: 3, sleeps: 2, beforeTax: 620, afterTax: 697.5, deposit: 206.67 },
  { code: 'BQ', name: 'King over bar', unitsLeft: 1, sleeps: 2, beforeTax: 560, afterTax: 630, deposit: 186.67 },
  { code: '2Q', name: 'Two queens', unitsLeft: 2, sleeps: 4, beforeTax: 750, afterTax: 843.75, deposit: 250 },
];

test('group: rooms open counts only rooms that sleep the guests per room', () => {
  assert.equal(roomsOpen(rooms, 2), 6);
  assert.equal(roomsOpen(rooms, 3), 2);
});

test('group: the starting mix takes the lowest prices first and stops at the group size', () => {
  assert.deepEqual(startingMix(rooms, 3, 2), { BQ: 1, KDVIEW: 2 });
  assert.deepEqual(startingMix(rooms, 10, 2), { BQ: 1, KDVIEW: 3, '2Q': 2 });
  assert.deepEqual(startingMix(rooms, 2, 4), { '2Q': 2 });
});

test('group: a mix is cleaned to what is open, and totals add up to the cent', () => {
  const mix = cleanMix(rooms, { KDVIEW: 5, BQ: 1, NOPE: 2, '2Q': -1 });
  assert.deepEqual(mix, { KDVIEW: 3, BQ: 1 });
  assert.deepEqual(mixTotal(rooms, mix), { rooms: 4, beforeTax: 2420, taxes: 302.5, afterTax: 2722.5, deposits: 806.68, depositsWithTax: 907.5, depositsKnown: true });
});
