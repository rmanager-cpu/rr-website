// node --test tests/deposit-policy.test.mjs  (Node 24 runs the .ts imports directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depositLine, depositTerms, depositWithTax, seasonOn } from '../src/lib/bookingcenter/deposit-policy.ts';

test('seasons: edges belong to the right season', () => {
  assert.equal(seasonOn('2026-12-10')?.season, 'off');
  assert.equal(seasonOn('2026-12-11')?.season, 'peak');
  assert.equal(seasonOn('2027-04-10')?.season, 'peak');
  assert.equal(seasonOn('2027-04-11')?.season, 'off');
  assert.equal(seasonOn('2027-06-04'), null); // between Spring 2027 and the next summer: not published yet
  assert.equal(seasonOn('2027-07-04'), null);
  assert.equal(seasonOn('2027-02-30'), null);
});

test('peak: refundable until 8 days out, then not', () => {
  const t = depositTerms('2027-01-12', '2026-12-05');
  assert.deepEqual(t, { known: true, season: 'peak', seasonName: 'Winter 2026/27', noticeDays: 7, refundBy: '2027-01-04', refundableNow: true });
  assert.equal(depositLine(t), 'Peak season: cancel by Mon, Jan 4 and your deposit comes back.');
  assert.equal(depositTerms('2027-01-12', '2027-01-04').refundableNow, true);
  const late = depositTerms('2027-01-12', '2027-01-05');
  assert.equal(late.refundableNow, false);
  assert.equal(depositLine(late), 'Peak season: you arrive within 7 days, so the deposit is non-refundable.');
});

test('off-season: refundable until 4 days out', () => {
  const t = depositTerms('2027-05-01', '2027-04-20');
  assert.equal(t.season, 'off');
  assert.equal(t.refundBy, '2027-04-27');
  assert.equal(depositLine(t), 'Off-season: cancel by Tue, Apr 27 and your deposit comes back.');
  assert.equal(depositTerms('2027-05-01', '2027-04-28').refundableNow, false);
});

test('the arrival night decides, even when the stay crosses into peak', () => {
  assert.equal(depositTerms('2026-12-09', '2026-11-01').season, 'off');
});

test("the deposit charged is one night plus the room's own tax", () => {
  assert.equal(depositWithTax(200, 600, 675), 225); // the $200 King, 3 nights, 12.5% tax
  assert.equal(depositWithTax(206.67, 620, 697.5), 232.5);
  assert.equal(depositWithTax(200, 0, 0), 200);
});

test('dates the table does not cover get no answer', () => {
  assert.deepEqual(depositTerms('2027-07-04', '2027-01-01'), { known: false });
  assert.equal(depositLine({ known: false }), null);
  assert.deepEqual(depositTerms('nope', '2027-01-01'), { known: false });
});
