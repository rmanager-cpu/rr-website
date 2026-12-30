// node --test tests/ads-arrival.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrivalFrom, savedArrival } from '../src/lib/ads/arrival.ts';

test('a Google ad click is known by any of its click IDs, whatever else is on the address', () => {
  assert.equal(arrivalFrom('?gclid=x&utm_source=email'), 'Google ad');
  assert.equal(arrivalFrom('?gbraid=x'), 'Google ad');
  assert.equal(arrivalFrom('?wbraid=x'), 'Google ad');
  assert.equal(arrivalFrom('?gclid='), null);
});

test('our own links are known by utm_source; anything else is nobody', () => {
  assert.equal(arrivalFrom('?utm_source=flyer'), 'Flyer');
  assert.equal(arrivalFrom('?utm_source=Instagram'), 'Instagram');
  assert.equal(arrivalFrom('?utm_source=constructor'), null);
  assert.equal(arrivalFrom(''), null);
});

test('a saved label lasts 30 days and junk is ignored', () => {
  const now = Date.UTC(2027, 0, 20);
  const raw = (days, from = 'Google ad') => JSON.stringify({ from, at: now - days * 86_400_000 });
  assert.equal(savedArrival(raw(29), now), 'Google ad');
  assert.equal(savedArrival(raw(30), now), null);
  assert.equal(savedArrival(raw(1, 'Somewhere'), now), null);
  assert.equal(savedArrival('{', now), null);
  assert.equal(savedArrival(null, now), null);
});
