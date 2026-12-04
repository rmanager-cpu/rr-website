-- site_skistay.sql: Ski & Stay packages, in river-ranch-office.
--
-- The website's lift-ticket ledger, its package offers, the bookings made on them, and the evaluator's
-- record (what BookingCenter showed, what it suggested and why). Same login and rules as site_tables.sql:
-- rr_site_app reaches only site_* tables. No guest names, emails or phones live here: a booking keeps
-- BookingCenter's confirmation number, and the desk looks the guest up there.
-- Safe to run again. One transaction.

begin;

-- One row of settings: ticket periods and budgets, prices and limits, suggest or auto, paused.
create table if not exists public.site_ski_settings (
  id          int primary key default 1 check (id = 1),
  settings    jsonb not null default '{}',
  mode        text not null default 'suggest' check (mode in ('suggest', 'auto')),
  paused      boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  text not null default 'management'
);

-- What the site offers. A suggestion waits for management; live shows on /stay/packages; ended, withdrawn
-- and declined are history. Tickets for a live offer are pledged in the ledger and given back when it ends.
create table if not exists public.site_ski_offers (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  status             text not null default 'suggested' check (status in ('suggested', 'live', 'ended', 'withdrawn', 'declined')),
  source             text not null default 'manual' check (source in ('manual', 'evaluator')),
  title              text not null check (char_length(title) between 1 and 120),
  blurb              text check (blurb is null or char_length(blurb) <= 600),
  promo              text not null check (promo ~ '^[A-Za-z0-9]{1,20}$'),   -- BookingCenter promo code (agent)
  package_id         text check (package_id is null or package_id ~ '^[A-Za-z0-9]{1,20}$'), -- MyPMS package ID
  room_types         text[] not null default '{}',                          -- BookingCenter room type codes
  room_label         text not null check (char_length(room_label) between 1 and 120),
  guests_per_room    int not null check (guests_per_room in (1, 2)),
  nights             int not null check (nights between 2 and 7),
  arrivals           date[] not null,                                       -- arrival dates this offer sells
  units              int not null check (units between 1 and 20),           -- packages it may sell
  ticket_price_cents int not null check (ticket_price_cents > 0),
  room_total_cents   int check (room_total_cents is null or room_total_cents > 0), -- full rate when offered, for display
  tickets_per_unit   int not null check (tickets_per_unit > 0),
  pledge             jsonb not null default '{}',                           -- tickets held per period while live
  reason             text check (reason is null or char_length(reason) <= 600),
  ends_at            timestamptz,                                           -- stops showing at this time
  published_at       timestamptz,
  ended_at           timestamptz,
  decided_by         text
);
create index if not exists site_ski_offers_status on public.site_ski_offers (status);

-- Packages booked on an offer. One row per booking; tickets move from pledged to booked.
create table if not exists public.site_ski_bookings (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  offer_id      uuid not null references public.site_ski_offers(id),
  arrival       date not null,
  nights        int not null check (nights between 2 and 7),
  guests        int not null check (guests between 1 and 40),
  rooms         int not null check (rooms between 1 and 20),
  tickets       int not null check (tickets > 0),
  confirmation  text check (confirmation is null or confirmation ~ '^[A-Za-z0-9-]{1,30}$'), -- BookingCenter booking ID
  status        text not null default 'booked' check (status in ('booked', 'issued', 'cancelled')),
  by_whom       text not null default 'management',
  note          text check (note is null or char_length(note) <= 600)
);
create unique index if not exists site_ski_bookings_confirmation on public.site_ski_bookings (confirmation) where confirmation is not null;

-- The ticket journal. Every movement is a row, so balances are sums and nothing is overwritten.
-- `key` makes a movement happen once (the season opening, a pledge for an offer, a booking).
create table if not exists public.site_ski_ledger (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('opening', 'adjust', 'move', 'pledge', 'unpledge', 'book', 'unbook', 'issue')),
  period      text not null check (period ~ '^[a-z0-9-]{1,30}$'),
  qty         int not null,
  offer_id    uuid references public.site_ski_offers(id),
  booking_id  uuid references public.site_ski_bookings(id),
  note        text check (note is null or char_length(note) <= 600),
  by_whom     text not null default 'management',
  key         text unique
);
create index if not exists site_ski_ledger_period on public.site_ski_ledger (period);

-- What BookingCenter showed for each 2-night window when the evaluator looked.
create table if not exists public.site_ski_snapshots (
  id          bigserial primary key,
  taken_at    timestamptz not null default now(),
  check_in    date not null,
  check_out   date not null,
  open_rooms  int not null,
  by_type     jsonb not null default '{}',   -- {"K": {"open": 2, "total": 36000}}
  min_nights  int
);
create index if not exists site_ski_snapshots_window on public.site_ski_snapshots (check_in, taken_at desc);

-- Each evaluator run: what it saw, the choices code allowed, what the model picked and why, and the outcome.
create table if not exists public.site_ski_decisions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  input_hash  text not null,
  model       text,
  input       jsonb not null,
  output      jsonb,
  action      text not null check (action in ('suggest', 'publish', 'hold', 'skipped', 'error')),
  offer_id    uuid references public.site_ski_offers(id),
  error       text
);
create index if not exists site_ski_decisions_created on public.site_ski_decisions (created_at desc);

alter table public.site_ski_settings  enable row level security;
alter table public.site_ski_offers    enable row level security;
alter table public.site_ski_bookings  enable row level security;
alter table public.site_ski_ledger    enable row level security;
alter table public.site_ski_snapshots enable row level security;
alter table public.site_ski_decisions enable row level security;

grant select, insert, update on public.site_ski_settings, public.site_ski_offers, public.site_ski_bookings,
  public.site_ski_snapshots, public.site_ski_decisions to rr_site_app;
-- The journal is append-only for the website: no update, no delete.
grant select, insert on public.site_ski_ledger to rr_site_app;
grant usage, select on sequence public.site_ski_ledger_id_seq, public.site_ski_snapshots_id_seq to rr_site_app;

do $$
declare t text;
begin
  foreach t in array array['site_ski_settings', 'site_ski_offers', 'site_ski_bookings', 'site_ski_ledger', 'site_ski_snapshots', 'site_ski_decisions'] loop
    execute format('drop policy if exists %I on public.%I', t || '_app', t);
    execute format('create policy %I on public.%I for all to rr_site_app using (true) with check (true)', t || '_app', t);
  end loop;
end $$;

-- Starting settings and the season's opening stock (65 tickets for 2026-27). Each runs once.
insert into public.site_ski_settings (id, settings) values (1, '{
  "season": "2026-27",
  "periods": [
    {"id": "early", "label": "Through February", "from": null, "through": "2027-02-28", "tickets": 25},
    {"id": "march", "label": "March", "from": "2027-03-01", "through": "2027-03-31", "tickets": 20},
    {"id": "april", "label": "April", "from": "2027-04-01", "through": "2027-04-30", "tickets": 20}
  ],
  "sellableRooms": 19,
  "targetShare": 0.6,
  "ticketTiersCents": [5900, 7900, 9900],
  "minTicketCents": 4900,
  "unitsPerRelease": 1,
  "maxUnitsPerRelease": 2,
  "maxNewTicketsPer7Days": 8,
  "offerTtlHours": 48,
  "promo": "SKISTAY"
}'::jsonb) on conflict (id) do nothing;

insert into public.site_ski_ledger (kind, period, qty, note, key) values
  ('opening', 'early', 25, 'Season opening: 65 tickets for 2026-27, 25 through February', 'opening-2026-27-early'),
  ('opening', 'march', 20, 'Season opening: March share', 'opening-2026-27-march'),
  ('opening', 'april', 20, 'Season opening: April share', 'opening-2026-27-april')
on conflict (key) do nothing;

commit;
