import test from 'node:test';
import assert from 'node:assert/strict';
import { skiCart } from '../src/lib/skistay/cart.ts';

// Distinct fixtures make a wrong duration or a fallback to another room visible.
const offer = {
  release: {
    maxTickets: 8,
    ticketsLeft: 10,
    tiers: {
      3: { packageMap: { K: 'SKIT' }, ticketPriceCents: 7900 },
      4: { packageMap: { K: 'SK3T', '2Q': 'SK3Q' }, ticketPriceCents: 5900 },
      5: { packageMap: { K: 'SK4T', '2Q': 'SK4Q' }, ticketPriceCents: 4900 },
    },
  },
};

test('one pass per guest covers three ski days for $59 total per pass', () => {
  const selected = skiCart(offer, 'K', 4, 2, null);
  assert.deepEqual(selected, { limit: 2, passes: 2, passPriceCents: 5900, subtotalCents: 11800, plan: 'K-SK3T2' });
  const one = skiCart(offer, 'K', 4, 2, 1);
  assert.equal(one.plan, 'K-SK3T1');
  assert.equal(one.subtotalCents, 5900);
});

test('uses the price and package for the booked nights and room', () => {
  assert.equal(skiCart(offer, 'K', 3, 1, null).subtotalCents, 7900);
  const fourDays = skiCart(offer, '2Q', 5, 4, null);
  assert.equal(fourDays.subtotalCents, 19600);
  assert.equal(fourDays.plan, '2Q-SK4Q4');
  assert.equal(skiCart(offer, 'K', 2, 2, null), null);
  assert.equal(skiCart(offer, '2Q', 3, 4, null), null);
});

test('a verified two-night king stay can add one ski day for each participating guest', () => {
  const release = { ...offer.release, tiers: { ...offer.release.tiers, 2: offer.release.tiers[3] } };
  const one = skiCart({ release }, 'K', 2, 2, 1);
  assert.equal(one.plan, 'K-SKIT1');
  assert.equal(one.subtotalCents, 7900);
  const two = skiCart({ release }, 'K', 2, 2, 2);
  assert.equal(two.plan, 'K-SKIT2');
  assert.equal(two.subtotalCents, 15800);
});

test('remaining stock and release cap each count one whole pass per skier', () => {
  const release = { ...offer.release, ticketsLeft: 1 };
  assert.equal(skiCart({ release }, '2Q', 5, 4, 4).passes, 1);
  release.ticketsLeft = 0;
  assert.equal(skiCart({ release }, '2Q', 5, 4, 1), null);
  assert.equal(skiCart({ release: { ...offer.release, maxTickets: 2 } }, '2Q', 5, 4, 4).passes, 2);
});
