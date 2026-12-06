// Takeout and delivery: the restaurant's regular Toast Online Ordering, with delivery through Toast's own
// drivers (no DoorDash Marketplace). The /dine/menus/order page and the "Staying in?" section on the Menus page
// read this file. Toast ordering turned off? Set `on` to false and ship: the page goes back to "on its way" and
// the Menus section comes down.
//
// Facts from management, Dec 3, 2026 (the prime rib launch, content/prime-rib.ts): online orders open at 5 PM,
// delivery is $4.99 within 6 miles and more past that, and the same fine print applies.

export const takeout = {
  /** Management, Dec 5, 2026: takeout and delivery on. */
  on: true,
  orderUrl: 'https://order.toasttab.com/online/river-ranch-lodge-restaurant-2285-river-rd',
  /** When online orders open each night. Toast's own schedule is the real gate. */
  opensLabel: '5 PM',
  /** Toast's delivery charge: $4.99 within 6 miles, more past that, so it reads "from". */
  deliveryFrom: 4.99,
  finePrint: 'Plus tax. A 3% fee applies to credit card payments.',
};
