import test from 'node:test';
import assert from 'node:assert/strict';
import { skiCart } from '../src/lib/skistay/cart.ts';

// One ticket is one skier for one day. Ski days are nights minus one. Distinct prices per stay length make a
// wrong duration visible.
const offer = {
  release: {
    maxTickets: 8,
    ticketsLeft: 10,
    tiers: {
      2: { packageMap: { K: 'SKIT' }, ticketPriceCents: 7900 },
      3: { packageMap: { K: 'SKIT' }, ticketPriceCents: 6900 },
      4: { packageMap: { K: 'SKIT', KVIEW: 'SKIT' }, ticketPriceCents: 5900 },
    },
  },
};

test('four nights (in Monday, out Friday) is three ski days: 3 tickets for one guest, 6 for two', () => {
  const two = skiCart(offer, 'K', 4, 2, null);
  assert.deepEqual(two, { limit: 6, full: 6, tickets: 6, skiDays: 3, ticketPriceCents: 5900, subtotalCents: 35400, plan: 'K-SKIT6' });
  const one = skiCart(offer, 'K', 4, 1, null);
  assert.equal(one.tickets, 3);
  assert.equal(one.plan, 'K-SKIT3');
  assert.equal(one.subtotalCents, 17700);
});

test('three nights is two ski days; two nights is one', () => {
  assert.equal(skiCart(offer, 'K', 3, 2, null).plan, 'K-SKIT4');
  assert.equal(skiCart(offer, 'K', 3, 2, null).subtotalCents, 4 * 6900);
  assert.equal(skiCart(offer, 'K', 2, 2, null).plan, 'K-SKIT2');
  assert.equal(skiCart(offer, 'K', 2, 2, null).subtotalCents, 15800);
});

test('guests can take fewer tickets than guests × ski days, never more', () => {
  const some = skiCart(offer, 'K', 4, 2, 4);
  assert.equal(some.plan, 'K-SKIT4');
  assert.equal(some.subtotalCents, 4 * 5900);
  assert.equal(skiCart(offer, 'K', 4, 2, 9).tickets, 6);
  assert.equal(skiCart(offer, 'K', 4, 2, 0).tickets, 1);
});

test('rooms and stay lengths without a package get no tickets', () => {
  assert.equal(skiCart(offer, 'KVIEW', 3, 2, null), null);
  assert.equal(skiCart(offer, 'K', 5, 2, null), null);
});

test('the release cap and remaining stock count tickets', () => {
  assert.equal(skiCart({ release: { ...offer.release, ticketsLeft: 5 } }, 'K', 4, 2, null).tickets, 5);
  assert.equal(skiCart({ release: { ...offer.release, ticketsLeft: 0 } }, 'K', 4, 2, null), null);
  assert.equal(skiCart({ release: { ...offer.release, ticketsLeft: 20 } }, 'K', 4, 4, null).tickets, 8);
});
