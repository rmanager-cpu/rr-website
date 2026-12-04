# Ski & Stay packages

Branch `ski-stay`, cut from `main` on 2026-12-04. Local only until management says go.

The lodge holds physical Palisades Tahoe day tickets for packages (65 for 2026-27). Ski & Stay sells them
with rooms on midweek nights that would otherwise sit empty, and keeps a ticket ledger so the stock is
never spent twice. The ChatGPT brief and handoff (Dec 3-4) are the guideline; this file is what was built.

## How a package sells

1. **MyPMS holds the package.** A Dynamic package rides a room type's parent rate, so the room is always
   charged at BookingCenter's full rate for those dates. The lift tickets are package items (`ALPINESQUAW`,
   already set up) at the package ticket price, and post to the folio as their own lines.
2. **A promo code hides it.** A promo-code agent (`SKISTAY`) has only the ski packages allocated, so
   guests see them only through the website's link (`?promo=skistay`).
3. **The website shows the offer** on /stay/packages while it's live, with a button per arrival date that
   opens BookingCenter with the dates, room type and promo code filled in. Guests check out and pay the
   deposit on BookingCenter, as for any room.
4. **Management marks it booked** in /admin/ski with BookingCenter's booking ID (no guest names here), then
   "Tickets handed over" at check-in. Once frontdesk@ is connected, booking emails can do the first step.

One ticket is one person skiing one day. Ski days are the dates between check-in and check-out: Monday in,
Wednesday out skis Tuesday. Two overnight guests per package room at most.

## What's in the code

| Piece | Where |
| --- | --- |
| Rules (ski days, guest cap, ticket periods, ledger balances, price lines) | `site/src/lib/skistay/policy.ts`, tests in `site/tests/skistay-policy.test.mjs` (`node --test "tests/*.test.mjs"`) |
| Database: settings, offers, bookings, ticket journal, snapshots, decisions | `site/supabase/site_skistay.sql` (paste file, run once) |
| Ledger, offers and bookings (every ticket move in one locked transaction) | `site/src/lib/skistay/store.ts` |
| Staff page | `/admin/ski` (`site/src/app/admin/(protected)/ski/page.tsx`, actions in `site/src/app/admin/ski-actions.ts`) |
| Guest card | `site/src/components/SkiStayOffers.tsx`, on /stay/packages above Ski & Stay |

The ticket journal is append-only: every hold, booking, hand-over, cancellation and adjustment is a row, so
the balance is always the sum and nothing is overwritten. Each period (through February, March, April) covers
its own ski dates; one never borrows from another unless management moves budget.

## The intro package (week of Dec 7, 2026)

BookingCenter on Dec 4 at 2 AM: Dec 7-9 and Dec 8-10 had 15 of 19 rooms open for both nights; Dec 6-8 had
12; Dec 9-11 had 8. The K-rate kings (K, KVIEW, KDVIEW, GFK) were $360 for two nights with 7 open.
For comparison, the resort's online adult ticket for those days is $159, and $95.40 with the lodging-partner
code.

Proposed: two nights for two in a king, 2 lift tickets at $79, arrivals Sun Dec 6 to Tue Dec 8, up to 2 sold.

### MyPMS setup (needs management's yes; nothing has been changed there)

1. Setup > Rates > Packages > Add:
   - Package ID `SKIK2`, Name "Ski & Stay: two nights, two lift tickets", Type **Dynamic**, Parent Rate **K**.
   - Number of Guests 2, Minimum Stay 2, Maximum Stay 2.
   - Closed to Arrival `NNNYYYY` (Sun-Tue arrivals only; first letter is Sunday).
   - Valid from Dec 6, 2026 to Dec 10, 2026. Display Items: Email and Web. Promote: No. Live: **No** for now.
   - Short description (under 100 characters): "Two nights for two and two Palisades Tahoe lift tickets."
2. Add Items on the package: `ALPINESQUAW`, Pack Qty 2, Pack Sell $79, Recur Days blank, Optional No.
   Refresh: Calculated Sell should read the two-night K rate plus $158.
3. Setup > Relationships > My Agents: new agent `SKISTAY`, Agent Class **Promo Code**.
4. Setup > Relationships > Agent Relationships: allocate `SKIK2` to K, KVIEW, KDVIEW and GFK for agent `SKISTAY`
   (and not to the public booking engine agent).
5. Set the package Live. Check it through the API and on BookingCenter's page with `?promo=skistay`
   before the website shows it.
6. In /admin/ski: New offer (defaults are the intro), MyPMS package ID `SKIK2`, then Publish.

## Go-live checklist (management's yes at each step)

1. Run `site/supabase/site_skistay.sql` in the SQL editor (one transaction; safe to run again).
2. MyPMS setup above.
3. Merge and deploy this branch.
4. Publish the intro offer in /admin/ski; open the guest link it shows and confirm the package and price.

## Still to build

- The evaluator: a scheduled job that reads rolling 2-night windows from BookingCenter, builds the eligible
  packages within the ticket budgets, asks Claude to pick one or hold (with a one-line reason), and files a
  suggestion here plus an email to rmanager@. Suggest mode first; auto only when management switches it on.
- The 15-day forecast strip from the National Weather Service.
- Reading BookingCenter's booking emails from frontdesk@ to mark package bookings automatically.
- The Palisades partner code as the fallback when the lodge's tickets run out. The code is private: it lives
  in settings, never in this repo, the public page or anything the AI writes.
