-- Three wedding-week tools, from the Shaadi OS comparison (Dec 2026).
--
-- 1. guest_pickups: how one household reaches the venue and who collects them. One row per household. Until now the
--    transport board counted vehicles from guests.needs_lift, which means "cannot manage stairs", not "needs a car".
--    A pickup row with pickup = true is now what counts a household as needing a ride.
--      arrive_at: time they reach the station or airport (the day is guests.arrive_on)
--      mode: train, flight, bus, car or other; ref: train or flight number; place: station or airport
--      driver, vehicle: who collects them, as a name only (no phone numbers here; the driver list is shared)
--      done: picked up
-- 2. run_sheet_items: the timed steps inside one function and who looks after each, shared with the photographer.
-- 3. guests.food and guests.kids: what the household eats and how many of its people are children, so each day can be
--    counted for the caterer.
--
-- The two new tables are couple-only (is_allowed_user), like most of the planner. food and kids sit on guests, which
-- the family role can already edit.

create table guest_pickups (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null unique references guests (id) on delete cascade,
  pickup boolean not null default true,
  arrive_at time,
  mode text check (mode in ('train', 'flight', 'bus', 'car', 'other')),
  ref text check (char_length(ref) <= 40),
  place text check (char_length(place) <= 80),
  driver text check (char_length(driver) <= 60),
  vehicle text check (char_length(vehicle) <= 60),
  notes text check (char_length(notes) <= 300),
  done boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table guest_pickups enable row level security;
create policy "guest_pickups: allowed profiles can read" on guest_pickups
  for select to authenticated using ((select is_allowed_user()));
create policy "guest_pickups: allowed profiles can write" on guest_pickups
  for all to authenticated using ((select is_allowed_user())) with check ((select is_allowed_user()));
create trigger guest_pickups_audit after insert or update or delete on guest_pickups
  for each row execute function audit_row_change();
alter publication supabase_realtime add table guest_pickups;

create table run_sheet_items (
  id uuid primary key default gen_random_uuid(),
  function_id uuid not null references wedding_functions (id) on delete cascade,
  at time,
  what text not null check (char_length(what) between 1 and 120),
  place text check (char_length(place) <= 80),
  owner text check (char_length(owner) <= 60),
  photo boolean not null default false,
  notes text check (char_length(notes) <= 300),
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);
create index run_sheet_items_function_idx on run_sheet_items (function_id, at, sort_order);

alter table run_sheet_items enable row level security;
create policy "run_sheet_items: allowed profiles can read" on run_sheet_items
  for select to authenticated using ((select is_allowed_user()));
create policy "run_sheet_items: allowed profiles can write" on run_sheet_items
  for all to authenticated using ((select is_allowed_user())) with check ((select is_allowed_user()));
create trigger run_sheet_items_audit after insert or update or delete on run_sheet_items
  for each row execute function audit_row_change();
alter publication supabase_realtime add table run_sheet_items;

alter table guests
  add column food text check (food in ('veg', 'jain', 'non_veg', 'mixed', 'no_onion_garlic')),
  add column kids int not null default 0 check (kids >= 0);
alter table guests add constraint guests_kids_within_persons check (kids <= persons);
