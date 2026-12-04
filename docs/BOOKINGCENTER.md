# BookingCenter on the website: rebuild notes

Branch `bookingcenter-rebuild`, cut from `main` on 2026-11-21. **Local only. Not on main, not deployed.** A fresh
build: nothing merged from `bookingcenter-demo`, `bookingcenter-api`, `bookingcenter-live` or
`bookingcenter-live-preview`. The demo was only a source of ideas.

## How checkout works (what we found, 2026-11-21)

BookingCenter's guest booking page (`book.bookingcenter.com/02/`) runs in four steps: **Availability → Select
Room → Payment → Confirmation.**

- **Our link opens it with the dates filled in**, and `room_type` puts one room at the top. This is the handoff
  the live site already uses.
- **It's a cart.** On their page a guest can pick several rooms of a type (the "# of Rooms" dropdown goes as
  high as the rooms open) and several types, then "Confirm and Book" once. So **group bookings can check out
  on BookingCenter as it stands.**
- **We can't pre-fill the cart.** BookingCenter ignores room counts in the link, and its add-to-cart step only
  works from inside its own page. A guest picks their rooms again on BookingCenter's page.
- **Payment is the deposit: one night plus tax per room**, taken on BookingCenter's Payment step. The policy
  text comes back with every price, and the site shows it.
- **Minimum stays are real and vary.** For example, Jan 6, 2027 needs 2 nights and the Dec 11 weekend needs 3. A
  search shorter than the minimum comes back with every room closed and the reason ("Minimum Stay is 3
  Nights"). The site now says so and offers "Make it 3 nights", instead of calling it sold out.
- **Promo codes still go through BookingCenter.** `?promo=staydine` opens their page with Stay & Dine $99. It
  shows "Closed" after Dec 10, which matches the Packages page.
- **Booking on our own site** (the API's `OTA_HotelRes`) would let us fill the cart and take the deposit
  ourselves. It waits on two things: Jeff's answer on whether it takes a tokenized card (asked Nov 17), and
  the decision to take payments on the site.

## What's built on the branch

| Piece | Where | What it does |
| --- | --- | --- |
| Live prices | `site/src/lib/bookingcenter/` | Asks BookingCenter what's open for the whole stay. Read-only; the key stays on the server. Test-system prices are blocked on production builds. |
| Availability endpoint | `/api/stay/availability` | Used by the Rooms finder and the group builder. Checks dates, limits bursts, caches 3 minutes. |
| Rooms finder | `/stay/rooms#finder` | Pick dates and guests. Every room shows its price for the whole stay with tax, how many are left and the deposit. Closed rooms say why; booked-up rooms say so. **Book this room** opens BookingCenter with that room on top. |
| "Pick your nights" band | every Stay page | With live prices on, it opens our Rooms finder with the dates; with a promo code, or live prices off, it goes to BookingCenter as before. |
| Group builder | `/stay/groups` (new page, new Stay tab) | Dates, rooms (2–19), guests per room. It says whether the group fits for every night, starts from the lowest-priced mix, lets you adjust it, and totals rooms, tax and deposits. **Book these rooms** opens BookingCenter in a new tab, with a checklist of what to put in the cart. |
| Staff check | `/admin/bookingcenter` | Whether live prices are on (never shows the key) and BookingCenter's full answer for any stay, closed rooms and reasons included. |
| Tests | `site/tests/bookingcenter.test.mjs` | Parser and group rules on made-up answers. No BookingCenter files are kept in the repo (NDA). |

With the live prices switched off, every page behaves exactly as `main` does today.

**Lesson from the demo:** it priced a group by asking about each night separately. On production, a one-night
question on a minimum-stay date comes back with every room closed, so that approach fails. The rebuild asks
about the whole stay once, and BookingCenter's "rooms left" already counts every night.

## To switch live prices on (later, with your go)

Three settings in Vercel, Production only:
- `BOOKINGCENTER_API_URL` = `https://ws.bookingcenter.com/`
- `BOOKINGCENTER_SITE_ID` = `RIVERR`
- `BOOKINGCENTER_API_KEY` = the key. Paste it in Vercel yourself (it's the same key as the test key in
  `site/.env.local`). After a deploy, `/admin/bookingcenter` should say "Live prices on" and "production".

## Open for you

1. **Group price:** real BookingCenter prices only for now. Should there be a group discount, at what room count?
2. **Lift tickets** in a group package: needs real prices and a resort arrangement.
3. **Very large groups** (whole lodge, wedding blocks): the page says to call the front desk. Keep that, or set a room count where groups go to staff instead of BookingCenter?
4. **Payments on our site** (one checkout, cart pre-filled): waits on Jeff's answer about card tokens and your call on payments.
5. **Copy:** the Groups page words are a draft. "Queen bed, over kitchen w/ river view" still has no photo.

## Seeing BookingCenter as little as possible (audit, Dec 4, 2026)

Management's ask: use the API to clean up booking, show availability and prices on our site, and keep the
guest on BookingCenter as little as possible.

**Today on the live site:** our date picker, then BookingCenter's own search results (every room), then their
room pick, payment and confirmation. Our site shows no prices. Production has no BookingCenter settings, so
the live-price pages below are built but switched off.

**With this branch and the three Vercel settings above:** dates, live rooms, prices with tax, rooms left,
deposit, minimum stays and groups are all on our site. "Book this room" opens BookingCenter with that room on
top; the guest presses Select, then pays. Their pages already carry our name, banner and phone number.

What would cut BookingCenter further, best value first:

| Option | Guest sees BookingCenter for | Needs | Cost |
| --- | --- | --- | --- |
| A. Restyle their booking pages (colors, banner, buttons) in MyPMS | Same screens, in our look | Checking what MyPMS lets us set (read in MyPMS) | Free |
| B. A link straight to their payment step, room and guests chosen | Payment and confirmation only | BookingCenter to accept the cart without its own search first (ask Jeff) | Free if they say yes |
| C. Book on our site through the API (`OTA_HotelRes`) | Nothing | Card handling: a tokenized card through BookingCenter (asked Jeff Nov 17, no answer) or our own processor; management's call on payments | Build time, card fees, PCI scope |
| D. Their booking page on our own address (book.riverranchlodge.com) | Same screens, our address | BookingCenter support for custom domains (ask Jeff); a DNS record (management) | Unknown |

What we found for B: their cart is a plain form (`rooms_<TYPE>-<PLAN>`, `adult_<TYPE>-<PLAN>`) posted to
`items.php`, which sends the guest to `payment.php`. It only works inside a session their search page starts
(cookie `xmlBE`); without one it returns an error. Browsers won't reliably carry that cookie on a form posted
from our site, so we don't fake it: opening their search page behind the scenes and auto-posting would work in
some browsers and fail silently in others. B needs BookingCenter to support it.

Not worth it: framing their page inside ours (still their screens, and payment pages in frames upset browsers
and guests).
