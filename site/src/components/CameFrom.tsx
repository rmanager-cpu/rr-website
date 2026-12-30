'use client';

import { useEffect } from 'react';
import { noteArrival } from '@/lib/ads/browser';

/** Remembers which ad, email, post or flyer brought this visitor, for the checkout log (lib/ads/browser.ts). */
export function CameFrom() {
  useEffect(() => noteArrival(), []);
  return null;
}
