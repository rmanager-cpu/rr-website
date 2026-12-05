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
| Ski-day weather from NWS grid data (pure, tested) | `site/src/lib/skistay/weather.ts`, tests in `site/tests/skistay-weather.test.mjs`; fetching in `forecast.ts`; the day's mood and words in `widget.ts` (tests in `skistay-widget.test.mjs`); the pictures in `site/src/components/SkiScene.tsx`; snowpack and last night's snow in `snotel.ts` |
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

Free public sources only (no paid weather service; management, Dec 4):

- **NWS**: the National Weather Service grid forecast at two points: Ward Peak at the top of Alpine's Summit
  chair ("upper mountain", Sacramento grid STO 89,85, about 8,235 ft; a grid cell averages about 2.5 km of
  terrain) and River Ranch itself ("lodge", Reno grid REV 29,93, about 6,480 ft). Reaches about seven days.
- **SNOTEL**: the USDA NRCS station Squaw Valley G.C. (784:CA:SNTL, 8,010 ft), read hourly (`snotel.ts`). It
  gives the snowpack (latest depth) and last night's new snow: depth around dawn (4-8 AM) less depth the evening
  before (3-6 PM), by medians so one jumpy reading can't invent snow; never below zero.
- **NOAA GFS** (`gfs.ts` and `grib.ts`): past the NWS grid. The evaluator's evidence uses it out to 15 days.
  The guest widget shows eight days (the 15-day chart was dropped Dec 4 as too much detail), so GFS only fills
  a last day the NWS doesn't reach yet; that ticket is dashed and says "estimate" (our number: the model's
  precipitation x the share falling as snow, at 10 inches of snow per inch of water, never more).

The weather is never bad (management, Dec 4). Snow is what we sell, a dry week is a sunny week, and a gray day is
an easy cruiser. The numbers are exactly what the station measured and the NWS forecasts; only the framing is
cheerful. `widget.ts` (pure, tested) picks one of four moods, each with a headline, a line and a picture
(`components/SkiScene.tsx`):

| Mood | When | Picture |
|---|---|---|
| bluebird | 4" or more of fresh snow the night before, and a sunny day (sky 30% or less, precipitation chance 20% or less) | a skier launching off a cliff into a blue sky, with a bluebird |
| powder | 4" or more fresh, or 2" or more falling during the day | a snowboarder waist-deep, throwing a plume |
| sunny | sunny or partly sunny, no fresh snow | a big sun over fresh corduroy |
| cruiser | everything else, including when the forecast is missing | a chairlift ride in soft light |

- Fresh snow is the measured SNOTEL number when it's in, else the forecast's best estimate. A measured number is
  stated plainly; a forecast says "about".
- NWS snow comes in 6-hour bins that straddle 6 PM and 6 AM, so the site shows a best estimate split by time.
  "The night before" is 6 PM to 6 AM Pacific before a ski day; "the ski day" is 6 AM to 6 PM.
- During the day, today's numbers cover the hours left. At 4 PM (lifts close) the widget looks to tomorrow.
- Never: promising weather ("We aren't God and can't promise weather" stays under the numbers), or "blue sky"
  on a partly sunny day.
- The evaluator's stricter bluebird rule (also gusts under 30 mph, at both points; missing data never passes)
  is unchanged; it gives the model the ski day's forecast as evidence and puts it in the email.

## The guest widget, banner and home card

- /stay/packages, while an offer is live: a navy panel with the day's picture, the headline, and four numbers
  (last night's snow, today's sky, snowfall and high, wind, snowpack), plus "Tonight: about X on the way" when
  an inch or more is forecast.
- Under it, eight days as tear-off lift tickets, in the look of the "Lift Ticket" site concept (management's
  idea, Dec 4; the site itself stays Fireside). Each ticket: the date, that day's new snow as a bar (night
  before under ski day; 12" fills it) or a sun on a dry day, the sky, the high and the top gust. Ski days a
  live deal covers are stamped "Ski & Stay"; tapping one picks that stay in the deal card. The strip starts
  today, or tomorrow once the lifts close, and the first ticket is stamped with which.
- Two ways to get lift tickets, kept visibly apart (management, Dec 4). **The package**: stamped days; one
  set price for the room and real lift tickets handed over at check-in ("Tickets included" on the ticket).
  **The promo code**: every other day; guests book any room, get our Palisades promo code and buy their own
  discounted tickets online ("Promo code" on the ticket, in a dashed coupon). Both are explained in two cards
  under the tickets. The code itself never goes on the page. Still to confirm with management: how guests get
  the code, whether it has blackout dates, and whether to state the size of the discount.
- Don't call the booking link's `skistay` code a "code" in guest copy: it would be confused with the promo code.
- Then the deal card, cut like a lift ticket, with a date button per arrival. Each button and the card carry a
  small mark for that stay's first ski day when the NWS forecast reaches it.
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
