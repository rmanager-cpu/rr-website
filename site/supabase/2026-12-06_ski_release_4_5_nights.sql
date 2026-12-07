-- Adds 4- and 5-night stays to this week's Ski & Stay release (arrive Dec 6-9, check out by Fri Dec 11).
-- Run it only AFTER the per-ticket checkout (commit "count lift tickets as skiers x ski days") is live:
-- the older site sold one ticket per guest no matter how many ski days.
--
-- One ticket is one skier for one day. Ski days are nights minus one: 4 nights (in Monday, out Friday)
-- skis Tue, Wed and Thu, so 3 tickets for one guest and 6 for two. The site books MyPMS package
-- SKIT<tickets> (SKIT1-SKIT8 are built for 2- to 5-night stays on K, KVIEW, KDVIEW and GFK).
-- ticketPriceCents is the price of ONE ticket. This week it is $79 for every stay length.
begin;
update public.site_ski_offers
set night_tiers = night_tiers || '{
  "4": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}},
  "5": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}}
}'::jsonb
where id = '3d837183-55c4-4c6f-b96f-d498b77e74e2' and status = 'live';
select id, night_tiers, min_nights, max_nights, last_checkout from public.site_ski_offers
where id = '3d837183-55c4-4c6f-b96f-d498b77e74e2';
commit;
