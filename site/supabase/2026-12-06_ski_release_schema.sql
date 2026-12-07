-- Paste first. Existing offers and bookings keep their fixed-package behavior.
begin;

alter table public.site_ski_offers
  add column if not exists min_nights int,
  add column if not exists max_nights int,
  add column if not exists last_checkout date,
  add column if not exists max_tickets int,
  add column if not exists night_tiers jsonb;

-- Weekly releases with no verified duration remain hidden. Fixed offers keep every field null.
alter table public.site_ski_offers drop constraint if exists site_ski_release_fields;
alter table public.site_ski_offers add constraint site_ski_release_fields check (
  num_nonnulls(min_nights, max_nights, last_checkout, max_tickets, night_tiers) = 0
  or (
    num_nonnulls(min_nights, max_nights, last_checkout, max_tickets) = 4
    and min_nights between 2 and 5 and max_nights between min_nights and 5
    and max_tickets between 1 and 16 and cardinality(arrivals) > 0
    and (last_checkout - min_nights) >= all(arrivals)
    and (night_tiers is null or jsonb_typeof(night_tiers) = 'object')
  )
);

alter table public.site_ski_bookings add column if not exists room_type text
  check (room_type ~ '^[A-Z0-9]{1,12}$');

commit;
