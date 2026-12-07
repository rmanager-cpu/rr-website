-- Paste after the wizard and schema are live and the packages are available in MyPMS.
-- In verified_tiers, each key is booked nights. Enter only the prices and prefixes checked for that length.
-- One ski day takes two nights. Two ski days take three nights.
-- ticketPriceCents buys one guest a pass for every ski day of that stay. Each pass takes one from stock.
-- packageMap maps each room code to the MyPMS prefix verified for this price and stay length.
-- Arrive Sun Dec 6 through Wed Dec 9. All stays check out by Fri Dec 11.
-- A Wednesday arrival stays Wednesday and Thursday nights and skis Thursday.
-- Rerun with verified additions to enable more lengths or rooms on the same ticket budget.
-- This release takes over the tickets still held for the old offer, up to eight.
begin;

do $week$
declare
  -- The two- and three-night king quotes use the same $79 pass packages.
  -- After checking each other room group and stay length, add the verified pairs to its packageMap:
  -- "2Q":"SKIQ","RIVDD":"SKIQ","BQ":"SKIB","BVIEW":"SKIV","BTINY":"SKIY"
  -- After verifying their per-pass totals, copy the matching additions into verified_tiers
  -- (with a comma before each new tier). Keep only verified room/prefix pairs.
  -- "4":{"ticketPriceCents":5900,"packageMap":{"K":"SK3T","KVIEW":"SK3T","KDVIEW":"SK3T","GFK":"SK3T","2Q":"SK3Q","RIVDD":"SK3Q","BQ":"SK3B","BVIEW":"SK3V","BTINY":"SK3Y"}}
  -- "5":{"ticketPriceCents":4900,"packageMap":{"K":"SK4T","KVIEW":"SK4T","KDVIEW":"SK4T","GFK":"SK4T","2Q":"SK4Q","RIVDD":"SK4Q","BQ":"SK4B","BVIEW":"SK4V","BTINY":"SK4Y"}}
  -- Include RIVQ only after confirming its parent rate and actual package allocation.
  verified_tiers constant jsonb := '{
    "2": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}},
    "3": {"ticketPriceCents":7900,"packageMap":{"K":"SKIT","KVIEW":"SKIT","KDVIEW":"SKIT","GFK":"SKIT"}}
  }';
  ticket_cap constant int := 8;
  week_arrivals constant date[] := array[date '2026-12-06', date '2026-12-07', date '2026-12-08', date '2026-12-09'];
  week_checkout constant date := date '2026-12-11';
  release_id constant uuid := '3d837183-55c4-4c6f-b96f-d498b77e74e2';
  old_offer public.site_ski_offers%rowtype;
  existing public.site_ski_offers%rowtype;
  ready jsonb;
  tier record;
  existing_tier jsonb;
  codes text[];
  teaser_nights int;
  carried int;
begin
  -- Use the same lock as the booking, cancellation, end and stock actions.
  perform 1 from public.site_ski_settings where id = 1 for update;
  if not found then raise exception 'Run the Ski & Stay setup first.'; end if;
  select * into existing from public.site_ski_offers where id = release_id;
  if found and existing.status <> 'live' then return; end if;
  if verified_tiers = '{}' or jsonb_typeof(verified_tiers) <> 'object' then
    raise exception 'Enter at least one verified stay length before publishing. The existing offer is unchanged.';
  end if;
  ready := coalesce(existing.night_tiers, '{}'::jsonb);
  for tier in select * from jsonb_each(verified_tiers) loop
    if tier.key !~ '^[2-5]$' or jsonb_typeof(tier.value->'ticketPriceCents') is distinct from 'number'
       or (tier.value->>'ticketPriceCents') !~ '^[1-9][0-9]{0,6}$'
       or jsonb_typeof(tier.value->'packageMap') is distinct from 'object' or tier.value->'packageMap' = '{}' then
      raise exception 'Check the nights, pass price in cents and verified package map for tier %.', tier.key;
    end if;
    if exists (select 1 from jsonb_each(tier.value->'packageMap') p where p.key !~ '^[A-Z0-9]{1,12}$'
               or jsonb_typeof(p.value) <> 'string' or p.value #>> '{}' !~ '^[A-Z0-9]{1,18}$') then
      raise exception 'Check the room codes and package prefixes in tier %.', tier.key;
    end if;
    existing_tier := ready->tier.key;
    if existing_tier is not null and (
      existing_tier->'ticketPriceCents' <> tier.value->'ticketPriceCents'
      or exists (select 1 from jsonb_each_text(tier.value->'packageMap') p
                 where existing_tier->'packageMap' ? p.key and existing_tier->'packageMap'->>p.key <> p.value)
    ) then raise exception 'A verified price or prefix already differs for % nights. Reconcile the active package first.', tier.key; end if;
    ready := jsonb_set(ready, array[tier.key], jsonb_build_object(
      'ticketPriceCents', tier.value->'ticketPriceCents',
      'packageMap', coalesce(existing_tier->'packageMap', '{}'::jsonb) || (tier.value->'packageMap')));
  end loop;
  if exists (
    select p.value from jsonb_each(ready) t cross join lateral jsonb_each_text(t.value->'packageMap') p
    group by p.value having count(distinct t.value->'ticketPriceCents') > 1
  ) then raise exception 'Each ticket price needs its own MyPMS package prefix.'; end if;
  select array(select distinct p.key from jsonb_each(ready) t
               cross join lateral jsonb_each_text(t.value->'packageMap') p order by p.key) into codes;
  select min(n::int) into teaser_nights from jsonb_object_keys(ready) n;
  if existing.id is not null then
    update public.site_ski_offers
       set night_tiers = ready, room_types = codes, nights = teaser_nights,
           min_nights = 2, arrivals = week_arrivals, last_checkout = week_checkout,
           ticket_price_cents = (ready->(teaser_nights::text)->>'ticketPriceCents')::int
     where id = release_id and (night_tiers is distinct from ready or arrivals is distinct from week_arrivals
                                or last_checkout is distinct from week_checkout or min_nights is distinct from 2);
    return;
  end if;

  select * into strict old_offer from public.site_ski_offers
  where id = 'b88707b0-d4e4-4bc6-9f4f-7d00c017122e' and package_id = 'SKIK2' and status = 'live'
    and arrivals @> array[date '2026-12-06'] for update;

  -- Debits that have already become bookings stay in the old offer's history.
  select coalesce(sum(case kind when 'pledge' then qty when 'unpledge' then -qty
                                when 'book' then -qty else 0 end), 0)
  into carried from public.site_ski_ledger where offer_id = old_offer.id and period = 'early';
  if carried not between 1 and 8 then
    raise exception 'Expected 1–8 remaining early-season tickets. Reconcile the old offer before releasing the week.';
  end if;
  if exists (select 1 from public.site_ski_ledger where offer_id = old_offer.id and period <> 'early'
             group by period having sum(case kind when 'pledge' then qty when 'unpledge' then -qty
                                                   when 'book' then -qty else 0 end) <> 0) then
    raise exception 'The old offer also holds tickets from another pile. Review it before releasing the week.';
  end if;
  insert into public.site_ski_ledger (kind, period, qty, offer_id, note, key)
  values ('unpledge', 'early', carried, old_offer.id, 'Replaced by the weekly release for Dec 6–9 arrivals',
          'unpledge-' || old_offer.id || '-weekly-release');
  update public.site_ski_offers set status = 'ended', ended_at = now(), decided_by = 'management'
    where id = old_offer.id;

  insert into public.site_ski_offers
    (id, status, source, title, promo, room_types, room_label, guests_per_room, nights, arrivals,
     units, ticket_price_cents, tickets_per_unit, pledge, published_at, decided_by,
     min_nights, max_nights, last_checkout, max_tickets, night_tiers)
  values
    (release_id, 'live', 'manual', 'Ski & Stay on the Truckee River', 'SKISTAY',
     codes, 'A lodge room', 1, teaser_nights,
     week_arrivals,
     carried, (ready->(teaser_nights::text)->>'ticketPriceCents')::int, 1, jsonb_build_object('early', carried), now(), 'management',
     2, 5, week_checkout, ticket_cap, ready);
  insert into public.site_ski_ledger (kind, period, qty, offer_id, note, key)
  values ('pledge', 'early', carried, release_id, 'Held for the weekly release with first ski days Dec 7–10',
          'pledge-' || release_id || '-early');
end;
$week$;

commit;
