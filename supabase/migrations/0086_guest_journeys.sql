-- Split groups are independent per direction. The first active row supersedes
-- only that direction of guest_pickups. No backfill or edits to existing plans.
create table public.guest_journeys (
 id uuid primary key default gen_random_uuid(),
 guest_id uuid not null references public.guests(id) on delete cascade,
 direction text not null check(direction in ('arrival','departure')),
 group_name text not null check(length(btrim(group_name)) between 1 and 80),
 journey_date date not null,
 journey_time time,
 passengers int not null check(passengers > 0),
 mode text check(mode in ('train','flight','bus','car','other')),
 ref text check(length(ref)<=40),
 place text check(length(place)<=120),
 needs_ride boolean not null default false,
 driver text check(length(driver)<=60),
 driver_phone text check(driver_phone ~ '^\+?[0-9]{7,15}$'),
 vehicle text check(length(vehicle)<=60),
 notes text check(length(notes)<=300),
 done boolean not null default false,
 cancelled boolean not null default false,
 updated_at timestamptz not null default now(),
 check (needs_ride or (driver is null and driver_phone is null and vehicle is null and not done))
);
create index guest_journeys_guest on public.guest_journeys(guest_id,direction);
create unique index guest_journeys_active_name on public.guest_journeys(guest_id,direction,lower(btrim(group_name))) where not cancelled;
alter table public.guest_journeys enable row level security;
create policy journey_read on public.guest_journeys for select to authenticated using ((select public.is_guest_helper()));
create policy journey_insert on public.guest_journeys for insert to authenticated with check ((select public.is_guest_helper()));
create policy journey_update on public.guest_journeys for update to authenticated using ((select public.is_guest_helper())) with check ((select public.is_guest_helper()));

create function public.check_journey_size() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare capacity int;
begin
 if tg_op='UPDATE' and (old.guest_id<>new.guest_id or old.direction<>new.direction or old.id<>new.id) then
   raise exception 'Journey identity cannot change';
 end if;
 -- Allow policy checks to reject unauthorized inserts before any lookup.
 if not coalesce(public.is_guest_helper(),false) or new.cancelled then return new; end if;
 select persons into capacity from guests where id=new.guest_id for update;
 if new.passengers + (select coalesce(sum(passengers),0) from guest_journeys
  where guest_id=new.guest_id and direction=new.direction and not cancelled and id<>new.id) > capacity
 then raise exception 'Passengers exceed household size'; end if;
 return new;
end $$;
create trigger journey_validate before insert or update on public.guest_journeys for each row execute function public.check_journey_size();
create trigger journey_modified before update on public.guest_journeys for each row execute function public.set_updated_at();
create trigger journey_audit after insert or update or delete on public.guest_journeys for each row execute function public.audit_row_change();
alter publication supabase_realtime add table guest_journeys;
