-- This week's Ski & Stay release, per Alex (Dec 6 2026): nights Monday Dec 7 through Thursday Dec 10, check out by
-- Friday Dec 11, stays of 2 or 4 nights only, no weekends, this week only.
--   4 nights: in Monday, out Friday, ski Tue/Wed/Thu (3 tickets per guest).
--   2 nights: in Monday, Tuesday or Wednesday, ski the day between (1 ticket per guest).
-- Drops the Sunday Dec 6 arrival and the 3-night stay.
--
-- Run it only AFTER the per-ticket checkout (commit "count lift tickets as skiers x ski days") is live:
-- the older site sold one ticket per guest no matter how many ski days.
--
-- One ticket is one skier for one day. The site books MyPMS package SKIT<tickets> (SKIT1-SKIT8, built for
-- K, KVIEW, KDVIEW and GFK). ticketPriceCents is the price of ONE ticket: $79 this week.
begin;
update public.site_ski_offers
set arrivals = array[date '2026-12-07', date '2026-12-08', date '2026-12-09'],
    min_nights = 2,
    max_nights = 4,
    last_checkout = date '2026-12-11',
    night_tiers = '{
      "2": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}},
      "4": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}}
    }'::jsonb
where id = '3d837183-55c4-4c6f-b96f-d498b77e74e2' and status = 'live';
select id, arrivals, min_nights, max_nights, last_checkout, night_tiers from public.site_ski_offers
where id = '3d837183-55c4-4c6f-b96f-d498b77e74e2';
commit;
