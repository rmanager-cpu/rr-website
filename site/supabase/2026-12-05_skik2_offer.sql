-- 2026-12-05_skik2_offer.sql: the first Ski & Stay package, live on /stay/packages.
--
-- Does what /admin/ski's "new offer" then "publish" do, in one step: the offer goes in as live and its tickets are
-- held in the ledger. MyPMS has it as package SKIK2 on promo code SKISTAY, given to the four king room types (built
-- and checked through BookingCenter on Dec 5). Two nights for two, arriving Sunday Dec 6 to Wednesday Dec 9, two
-- Palisades Tahoe lift tickets at $79 each; up to 4 sold. The hold is 8 tickets from the "early" period (2 a package
-- times 4). It stops showing after Wednesday Dec 9.
-- Safe to run again: the offer and its hold each go in once. One transaction.

begin;

insert into public.site_ski_offers (
  id, status, source, title, blurb, promo, package_id, room_types, room_label, guests_per_room, nights, arrivals,
  units, ticket_price_cents, room_total_cents, tickets_per_unit, pledge, reason, ends_at, published_at, decided_by
) values (
  'b88707b0-d4e4-4bc6-9f4f-7d00c017122e', 'live', 'manual',
  'Two nights, two lift tickets', null,
  'SKISTAY', 'SKIK2', '{K,KVIEW,KDVIEW,GFK}', 'A king room', 2, 2,
  '{2026-12-06,2026-12-07,2026-12-08,2026-12-09}'::date[],
  4, 7900, 40500, 2, '{"early": 8}'::jsonb,
  'Built in MyPMS Dec 5: package SKIK2 on promo SKISTAY, king rooms, arrivals Sun to Wed.',
  '2026-12-09T23:59:00-08:00', now(), 'management'
) on conflict (id) do nothing;

insert into public.site_ski_ledger (kind, period, qty, offer_id, note, by_whom, key) values
  ('pledge', 'early', 8, 'b88707b0-d4e4-4bc6-9f4f-7d00c017122e', 'Held for "Two nights, two lift tickets"', 'management',
   'pledge-b88707b0-d4e4-4bc6-9f4f-7d00c017122e-early')
on conflict (key) do nothing;

commit;
