-- A family profile can coordinate rides but cannot delete transport records.
-- Keep the couple's existing policies and the separate RSVP review transaction.
create policy "family reads pickups" on public.guest_pickups
  for select to authenticated using ((select public.is_guest_helper()));
create policy "family adds pickups" on public.guest_pickups
  for insert to authenticated with check ((select public.is_guest_helper()));
create policy "family edits pickups" on public.guest_pickups
  for update to authenticated using ((select public.is_guest_helper()))
  with check ((select public.is_guest_helper()));

-- Read-only overnight counts and placements. Neither table has financial notes.
create policy "family reads nightly inventory" on public.stay_nights
  for select to authenticated using ((select public.is_guest_helper()));
create policy "family reads placements" on public.room_stays
  for select to authenticated using ((select public.is_guest_helper()));

-- Owner-read views deliberately keep RLS on the underlying hotels and rooms
-- couple-only. Gate both projections by caller profile and expose only these
-- columns. No booking notes, private room notes or payer details.
create view public.family_stay_sites with (security_barrier = true) as
  select id, name, role, sort_order, has_lift, floors, people_per_room,
         distance_note, maps_query, maps_url
  from public.stay_sites where (select public.is_guest_helper());
create view public.family_stay_rooms with (security_barrier = true) as
  select id, site_id, label, floor, capacity, available_from, available_until, sort_order
  from public.stay_rooms where (select public.is_guest_helper());
revoke all on public.family_stay_sites, public.family_stay_rooms from public, anon, authenticated;
grant select on public.family_stay_sites, public.family_stay_rooms to authenticated;
