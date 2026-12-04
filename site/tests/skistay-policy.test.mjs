// Ski & Stay rules. Run: node --test "tests/*.test.mjs"  (Node 22.6+ reads the .ts file directly.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  packagePlan, minimumRooms, occupancyTarget, periodFor, ticketsByPeriod, balances, canPledge,
  selectTicketOffer, quoteStay, partnerDeadlinePassed, dollars, weekday, nightsBetween,
} from '../src/lib/skistay/policy.ts';

const plan = (nights, roomGuests, checkIn = '2026-12-07') =>
  packagePlan({ checkIn, checkOut: new Date(Date.parse(checkIn + 'T00:00:00Z') + nights * 864e5).toISOString().slice(0, 10), roomGuests });

const PERIODS = [
  { id: 'early', label: 'Through February', from: null, through: '2027-02-28', tickets: 25 },
  { id: 'march', label: 'March', from: '2027-03-01', through: '2027-03-31', tickets: 20 },
  { id: 'april', label: 'April', from: '2027-04-01', through: '2027-04-30', tickets: 20 },
];
const opening = PERIODS.map((p) => ({ kind: 'opening', period: p.id, qty: p.tickets }));

test('Monday in, Wednesday out skis Tuesday', () => {
  const p = plan(2, [2]);
  assert.deepEqual(p.skiDates, ['2026-12-08']);
  assert.deepEqual(p.ticketsByDate, { '2026-12-08': 2 });
  assert.equal(p.tickets, 2);
  assert.equal(weekday('2026-12-07'), 1);
});

test('solo and pair ticket counts for two, three and four nights', () => {
  for (const g of [1, 2]) for (const n of [2, 3, 4]) assert.equal(plan(n, [g]).tickets, (n - 1) * g);
  assert.equal(plan(4, [2]).tickets, 6);
});

test('two guests per room is a hard cap', () => {
  for (const bad of [[3], [4], [6], [2, 3], [0], [1.5], []]) assert.throws(() => plan(2, bad));
  for (const [party, rooms] of [[1, 1], [2, 1], [3, 2], [4, 2], [5, 3], [6, 3], [39, 20]]) assert.equal(minimumRooms(party), rooms);
  assert.equal(plan(2, [2, 1]).tickets, 3);
  assert.equal(plan(2, [2, 2, 2]).rooms, 3);
});

test('one-night and malformed stays are refused', () => {
  assert.throws(() => plan(1, [2]));
  assert.throws(() => plan(0, [2]));
  assert.throws(() => packagePlan({ checkIn: '2027-02-29', checkOut: '2027-03-05', roomGuests: [2] }));
  assert.equal(nightsBetween('2027-03-13', '2027-03-16'), 3); // across the spring clock change
});

test('occupancy target rounds up', () => {
  assert.equal(occupancyTarget(19), 12);
  assert.equal(occupancyTarget(18), 11);
  assert.equal(occupancyTarget(20), 12);
  assert.equal(occupancyTarget(0), 0);
});

test('a stay across February and March spends from both periods', () => {
  const p = packagePlan({ checkIn: '2027-02-27', checkOut: '2027-03-02', roomGuests: [2] });
  assert.deepEqual(p.skiDates, ['2027-02-28', '2027-03-01']);
  assert.deepEqual(ticketsByPeriod(p, PERIODS), { early: 2, march: 2 });
  assert.equal(periodFor('2027-05-02', PERIODS), null);
  assert.throws(() => ticketsByPeriod(packagePlan({ checkIn: '2027-04-30', checkOut: '2027-05-02', roomGuests: [1] }), PERIODS));
});

test('ledger: pledge, book, issue, and what comes back', () => {
  const entries = [
    ...opening,
    { kind: 'pledge', period: 'early', qty: 4 },
    { kind: 'book', period: 'early', qty: 2 },
    { kind: 'unpledge', period: 'early', qty: 2 },
    { kind: 'issue', period: 'early', qty: 2 },
    { kind: 'adjust', period: 'early', qty: -1 },
  ];
  const b = balances(entries, PERIODS);
  assert.deepEqual(b.early, { budget: 24, pledged: 0, booked: 0, issued: 2, free: 22 });
  assert.equal(b.march.free, 20);
  const total = Object.values(b).reduce((a, x) => a + x.free + x.pledged + x.booked + x.issued, 0);
  assert.equal(total, 64); // 65 opening, one removed
});

test('a period never borrows from another', () => {
  const tight = [...opening, { kind: 'move', period: 'early', qty: -24 }, { kind: 'move', period: 'april', qty: 24 }];
  const b = balances(tight, PERIODS);
  assert.equal(b.early.free, 1);
  assert.deepEqual(canPledge({ early: 2 }, b), { ok: false, short: ['early'] });
  assert.deepEqual(canPledge({ early: 1 }, b), { ok: true });
  assert.deepEqual(canPledge({ early: 1, march: 2 }, b), { ok: true });
});

test('lodge tickets first, then the partner offer, then room only', () => {
  assert.deepEqual(selectTicketOffer({ roomEligible: true, includedOfferEligible: true, partnerOfferEligible: true, ticketsRequired: 2 }), { source: 'includedLodgeTickets', lodgeTickets: 2 });
  assert.deepEqual(selectTicketOffer({ roomEligible: true, includedOfferEligible: false, partnerOfferEligible: true, ticketsRequired: 6 }), { source: 'palisadesPartnerPromo', lodgeTickets: 0 });
  assert.deepEqual(selectTicketOffer({ roomEligible: true, includedOfferEligible: false, ticketsRequired: 2 }), { source: 'roomOnly', lodgeTickets: 0 });
  assert.deepEqual(selectTicketOffer({ roomEligible: false, includedOfferEligible: true, partnerOfferEligible: true, ticketsRequired: 2 }), { source: 'noOffer', lodgeTickets: 0 });
});

test('partner tickets close at midnight before the ski day', () => {
  assert.equal(partnerDeadlinePassed('2026-12-10', '2026-12-09T23:58'), false);
  assert.equal(partnerDeadlinePassed('2026-12-10', '2026-12-10T00:01'), true);
});

test('price: full room rate plus a positive price on every ticket', () => {
  const p = plan(2, [2]);
  assert.deepEqual(quoteStay({ plan: p, roomTotals: [40000], ticketPrices: [6000, 6000], charges: 4200 }), { rooms: 40000, tickets: 12000, charges: 4200, total: 56200 });
  for (const ticketPrices of [[0, 12000], [-500, 12500], [6000], [6000, 6000.5]]) {
    assert.throws(() => quoteStay({ plan: p, roomTotals: [40000], ticketPrices, charges: 0 }));
  }
  assert.throws(() => quoteStay({ plan: p, roomTotals: [40000], ticketPrices: [6000, 6000], charges: 0, minimumTicketPrice: 6500 }));
  assert.throws(() => quoteStay({ plan: p, roomTotals: [], ticketPrices: [6000, 6000], charges: 0 }));
  assert.throws(() => quoteStay({ plan: p, roomTotals: [0], ticketPrices: [6000, 6000], charges: 0 }));
  assert.throws(() => quoteStay({ plan: p, roomTotals: [40000], ticketPrices: [6000, 6000], charges: undefined }));
});

test('dollars', () => {
  assert.equal(dollars(51800), '$518');
  assert.equal(dollars(9540), '$95.40');
  assert.equal(dollars(123456700), '$1,234,567');
});
