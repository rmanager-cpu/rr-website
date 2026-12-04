// Weak nights and candidate packages from BookingCenter windows. Run: node --test "tests/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { nights, candidates, openIn } from '../src/lib/skistay/windows.ts';

const w = (checkIn, checkOut, rooms, minNights = null) => ({ checkIn, checkOut, rooms, minNights });
const K = (open, total = 360) => ({ code: 'K', open, total });
const Q = (open, total = 320) => ({ code: 'BQ', open, total });

// The week seen on Dec 4, 2026: Sun-Tue 12 open, Mon-Wed 15, Tue-Thu 15, Wed-Fri 8, Thu-Sat closed (3-night minimum).
const WEEK = [
  w('2026-12-06', '2026-12-08', [K(5), Q(7)]),
  w('2026-12-07', '2026-12-09', [K(7), Q(8)]),
  w('2026-12-08', '2026-12-10', [K(7), Q(8)]),
  w('2026-12-09', '2026-12-11', [K(3), Q(5)]),
  w('2026-12-10', '2026-12-12', [K(0, null), Q(0, null)], 3),
];
const GROUPS = [{ id: 'king', label: 'A king room', types: ['K', 'KVIEW'] }, { id: 'queen', label: 'A queen room', types: ['BQ'] }];
const rules = (over = {}) => ({
  sellableRooms: 19, target: 12, arrivalWeekdays: [0, 1, 2, 3, 4], ticketTiersCents: [5900, 7900], minTicketCents: 4900, units: 1,
  freeTicketsOn: () => 25, taken: new Set(), blocked: new Set(), ...over,
});

test('a night is open at least as much as either window covering it', () => {
  const v = Object.fromEntries(nights(WEEK, 19, 12).map((n) => [n.date, n]));
  assert.equal(openIn(WEEK[1]), 15);
  assert.equal(v['2026-12-08'].openAtLeast, 15); // covered by Mon-Wed and Tue-Thu
  assert.equal(v['2026-12-08'].occupiedAtMost, 4);
  assert.equal(v['2026-12-08'].weak, true);
  assert.equal(v['2026-12-10'].openAtLeast, 8); // Wed-Fri says 8; Thu-Sat is closed by the minimum
  assert.equal(v['2026-12-11'].weak, false); // only the closed window covers Friday: no evidence it's weak
});

test('candidates: every weak midweek window, per room group and ticket tier', () => {
  const c = candidates(WEEK, GROUPS, rules());
  const arrivals = [...new Set(c.map((x) => x.checkIn))];
  assert.deepEqual(arrivals, ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
  const mon = c.find((x) => x.id === '2026-12-07-king-7900');
  assert.equal(mon.skiDate, '2026-12-08');
  assert.equal(mon.roomTotalCents, 36000);
  assert.equal(mon.tickets, 2);
  assert.deepEqual(mon.roomTypes, ['K']);
});

test('no tickets, no candidate; a period short by one, no pair', () => {
  assert.equal(candidates(WEEK, GROUPS, rules({ freeTicketsOn: () => 1 })).length, 0);
  assert.equal(candidates(WEEK, GROUPS, rules({ freeTicketsOn: () => null })).length, 0);
});

test('taken and blocked dates, weekends and the floor are respected', () => {
  const c = candidates(WEEK, GROUPS, rules({ taken: new Set(['2026-12-07']), blocked: new Set(['2026-12-09']), ticketTiersCents: [3900, 7900] }));
  assert.deepEqual([...new Set(c.map((x) => x.checkIn))], ['2026-12-06']); // Mon taken; Tue and Wed touch the blocked Wed
  assert.ok(c.every((x) => x.ticketPriceCents >= 4900));
  assert.equal(candidates(WEEK, GROUPS, rules({ arrivalWeekdays: [5, 6] })).length, 0);
});

test('a busy week gives nothing', () => {
  const busy = [w('2026-12-07', '2026-12-09', [K(2), Q(3)]), w('2026-12-08', '2026-12-10', [K(1), Q(2)])];
  assert.equal(candidates(busy, GROUPS, rules()).length, 0);
});
