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
| Guest widget (weather + deal with all-in price) | `site/src/components/SkiWidget.tsx` fed by `site/src/lib/skistay/live.ts`, on /stay/packages via `SkiStayOffers.tsx` |
| Deal banner and home-page card (switched on /admin/ski) | `SkiBanner.tsx` (site layout), `SkiHomeCard.tsx` (home page), both reading `/api/ski/live` |
| Weak nights and allowed packages (pure, tested) | `site/src/lib/skistay/windows.ts`, tests in `site/tests/skistay-windows.test.mjs` |
| Ski-day weather from NWS grid data (pure, tested) | `site/src/lib/skistay/weather.ts`, tests in `site/tests/skistay-weather.test.mjs`; fetching in `forecast.ts`; per-point view in `widget.ts` (tests in `skistay-widget.test.mjs`); snow on the ground in `snotel.ts` |
| Evaluator (BookingCenter read, Claude pick, suggestion, email) | `site/src/lib/skistay/evaluate.ts`, run by `/api/cron/ski-evaluate` (`site/vercel.json`) |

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

## The evaluator

Twice a day (6:20 AM and 4:20 PM Tahoe time) `/api/cron/ski-evaluate`:

1. Skips if Ski & Stay is paused, a suggestion is already waiting, or this week's cap of new tickets
   (`maxNewTicketsPer7Days`) is reached.
2. Asks BookingCenter about every two-night window from tomorrow to two weeks out. A night is "weak" when
   even the most it could be booked is under the target (60% of 19 rooms = 12).
3. Code builds every package the rules allow: two weak nights, a Sunday-Wednesday arrival, no holiday
   dates, tickets free in that period, one per room group and ticket tier ($59, $79, $99; never under $49).
4. Claude (`SKISTAY_MODEL`, default `claude-opus-5-5`, needs `ANTHROPIC_API_KEY`) picks one or holds,
   with one line on why and the guest-facing title and blurb. It never sets a price code didn't allow.
   Without a key, or if the model declines, code picks the emptiest nights at the middle price and says so.
5. Files it here as "Waiting for a yes" and emails rmanager@. In auto mode it publishes only when
   settings name the MyPMS package for that room group (`packageIds`), so the button always books it.

Every run is recorded (Evaluator runs on /admin/ski), with what BookingCenter said in `site_ski_snapshots`.
The same picture within a day isn't asked about twice.

Settings (in `site_ski_settings.settings`, all optional beyond the seeded ones): `roomGroups`
(default: kings K, KVIEW, KDVIEW, GFK), `arrivalWeekdays` (default Sun-Wed, 0 = Sunday), `blockedDates`,
`packageIds` (e.g. `{"king": "SKIK2"}`). Holidays (Dec 19-Jan 3, MLK, Presidents' week, spring break peak)
are blocked in code.

Dry run on Dec 4 (live BookingCenter, nothing saved): weak nights Dec 5-10 and Dec 16-17; 15 packages allowed
across arrivals Dec 6, 7, 8, 9 and 16; the code pick was Wed Dec 16 in, ski Thu Dec 17, $79 tickets (3 of 19
rooms booked at most). Dec 11-15 came back with no rooms open and no minimum-stay reason.

### To switch it on

- Vercel env: `ANTHROPIC_API_KEY` (optionally `SKISTAY_MODEL`), and `BOOKINGCENTER_API_URL`, `_API_KEY`,
  `_SITE_ID` if not there yet. `CRON_SECRET` and SMTP
  are already set (The Wall uses them). Set values from bash, not PowerShell (hidden BOM).
- A MyPMS package behind promo code `SKISTAY` whose dates cover what it suggests (or one per suggestion).

## Weather

Free public sources only, each labeled where it shows:

- **NWS** (days 1-7): the National Weather Service grid forecast at two points (management's pick, Dec 4): Ward
  Peak at the top of Alpine's Summit chair ("Upper mountain", Sacramento grid STO 89,85, about 8,235 ft; a grid
  cell averages about 2.5 km of terrain) and River Ranch itself ("Lodge", Reno grid REV 29,93, about 6,480 ft).
- **NOAA GFS est.** (days 8-15, after the NWS grid ends): NOAA's GFS model at one point, 39.25 N 120.25 W over
  Alpine Meadows, from NOAA's NOMADS server (`gfs.ts`, read by `grib.ts`). One area-wide number a day, the same
  on both tabs. Inches are our estimate: the model's precipitation x the share falling as snow, at 10 inches of
  snow per inch of water (the standard ratio). Shown dashed with a "~" and explained under the chart.
- **Snow on the ground**: measured hourly at the USDA NRCS SNOTEL station Squaw Valley G.C. (784:CA:SNTL,
  8,010 ft), `snotel.ts`.

Honest but snowy (management, Dec 4: "give the snowiest possible outlook you can in good conscience"):

- Upper mountain is the default view.
- NWS snow comes in 6-hour bins that straddle 6 PM and 6 AM, so night snow has a floor (bins wholly inside the
  night), a best estimate (split by time) and a high end. The site shows the best estimate; the 15-day total adds
  "Up to" the high end when they differ.
- Clear, dry days say "Sunny".
- Never: a snow ratio above 10:1, picking whichever model is snowiest, or promising weather. The footer says
  "We aren't God and can't promise weather. The further out you look, the more it can change."
- "The night before" is 6 PM to 6 AM Pacific before a ski day; "the ski day" is 6 AM to 6 PM.
- Bluebird: at least 4" new overnight at Ward Peak (best estimate), and during ski hours precipitation chance 20%
  or less, sky 30% or less and gusts under 30 mph, at both points. Missing data never passes.
- The evaluator gives the model the ski day's forecast as evidence and puts it in the email.

## The guest widget, banner and home card

- /stay/packages, while an offer is live: navy forecast panel (Upper mountain / Lodge toggle, stats, 15-day chart
  with a source on every day, the offer's ski days outlined), then the deal card with a date chip per arrival.
- **All in** = BookingCenter's live room total with tax for the cheapest open room type on the offer, plus the
  lift tickets. It also shows the parts and BookingCenter's deposit. If BookingCenter doesn't answer, the card
  shows the parts and no total. Check it against a real checkout once the MyPMS package exists (ticket tax or
  fees there would change it).
- Banner (top or bottom of every public page, or off) and the home-page card are set under "On the website" on
  /admin/ski. Both show only while a deal is live; the banner hides on /stay/packages and moves to the top
  when the prime rib bar has the bottom.

## Still to build

- Reading BookingCenter's booking emails from frontdesk@ to mark package bookings automatically.
- The Palisades partner code as the fallback when the lodge's tickets run out. The code is private: it lives
  in settings, never in this repo, the public page or anything the AI writes.
