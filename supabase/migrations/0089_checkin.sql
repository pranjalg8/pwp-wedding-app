-- Retain one row per household and day even after undo, so a delayed
-- initial check-in cannot silently revive a corrected count.
alter table public.guest_checkins
  add column revision integer not null default 1,
  add column actor text;
drop policy "guest_checkins: allowed profiles can write" on public.guest_checkins;
revoke insert, update, delete, truncate on public.guest_checkins from authenticated, anon, public;

create function public.save_checkin(p_guest_id uuid, p_event_date date, p_people integer, p_expected_revision integer)
returns public.guest_checkins
language plpgsql security definer set search_path = '' as $$
declare
  current_row public.guest_checkins;
  household_size integer;
  actor_name text;
begin
  if not coalesce(public.is_guest_helper(), false) then
    raise insufficient_privilege;
  end if;
  -- Serialize even the first arrival, when no check-in exists to lock.
  select persons into household_size from public.guests where id = p_guest_id for update;
  if household_size is null or p_people is null or p_people not between 0 and least(household_size,999) then
    raise exception 'Invalid check-in count' using errcode = '22023';
  end if;
  select * into current_row from public.guest_checkins where guest_id=p_guest_id and event_date=p_event_date;
  if current_row.people = p_people then return current_row; end if;
  if current_row.revision is distinct from p_expected_revision then
    raise exception 'Check-in changed' using errcode = 'P0001';
  end if;
  if coalesce(current_row.people,0)=0 and (p_people=0 or not exists (
    select from public.guest_rsvps where guest_id=p_guest_id and event_date=p_event_date
  )) then
    raise exception 'No matching invitation' using errcode = '22023';
  end if;

  select nullif(left(btrim(display_name),64),'') into actor_name from public.profiles
    where id=auth.uid() and display_name !~ '[@[:cntrl:]]';
  if current_row.id is null then
    insert into public.guest_checkins(guest_id,event_date,people,checked_by,checked_at,actor)
    values (p_guest_id,p_event_date,p_people,auth.uid(),clock_timestamp(),actor_name)
    returning * into current_row;
  else
    update public.guest_checkins set people=p_people, checked_by=auth.uid(), checked_at=clock_timestamp(),
      actor=actor_name, revision=revision+1 where id=current_row.id returning * into current_row;
  end if;
  return current_row;
end;
$$;
revoke all on function public.save_checkin(uuid,date,integer,integer) from public, anon;
grant execute on function public.save_checkin(uuid,date,integer,integer) to authenticated;
