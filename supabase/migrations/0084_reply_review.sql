-- Arrival-only replies must never invent a hotel checkout.
alter table public.guest_pickups add column journey_date date,
 add column passengers integer check (passengers > 0),
 add column return_passengers integer check (return_passengers > 0);

-- A receipt lets the reviewer retry the external acknowledgement without replaying edits.
create table public.reply_receipts (
 reply_id text primary key check (length(reply_id) between 1 and 256),
 guest_id uuid not null,
 applied_at timestamptz not null default now()
);
alter table public.reply_receipts enable row level security;
grant select,insert on public.reply_receipts to authenticated;
create policy receipt_read on public.reply_receipts for select to authenticated using (public.is_guest_helper());
create policy receipt_add on public.reply_receipts for insert to authenticated with check (public.is_guest_helper());

create function public.apply_shared_reply(p_reply text,p_guest uuid,p_size integer,p_rows jsonb,p_arrival date,p_time time)
returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
declare r jsonb; old_guest uuid; hotel_date date; previous guest_pickups%rowtype;
begin
 if not coalesce(is_guest_helper(),false) then raise exception 'Guest access required'; end if;
 insert into reply_receipts(reply_id,guest_id) values(p_reply,p_guest) on conflict do nothing;
 if not found then
  select guest_id into old_guest from reply_receipts where reply_id=p_reply;
  if old_guest is distinct from p_guest then raise exception 'Reply already matched to another household'; end if;
  return false;
 end if;
 select arrive_on into hotel_date from guests where id=p_guest and persons=p_size for update;
 if not found or coalesce(jsonb_array_length(p_rows),0) not between 1 and 2 then raise exception 'Refresh this household'; end if;
 for r in select value from jsonb_array_elements(p_rows) order by value->>'id' loop
  update guest_rsvps set coming=(r->>'coming')::int, declined=(r->>'declined')::int, maybe=0
   where id=(r->>'id')::uuid and guest_id=p_guest and event_date=(r->>'event_date')::date
    and coming=(r->>'beforeComing')::int and maybe=(r->>'beforeMaybe')::int and declined=(r->>'beforeDeclined')::int;
  if not found then raise exception 'Attendance changed. Refresh and review again.'; end if;
 end loop;
 if p_arrival is not null then
  if not coalesce(is_allowed_user(),false) then raise exception 'Only the couple can update transport'; end if;
  insert into guest_pickups(guest_id,pickup) values(p_guest,false) on conflict (guest_id) do nothing;
  select * into strict previous from guest_pickups where guest_id=p_guest for update;
  if coalesce(previous.journey_date,hotel_date,p_arrival) <> p_arrival or
    (p_time is not null and previous.arrive_at is not null and previous.arrive_at <> p_time)
  then raise exception 'Travel differs. Review transport or apply attendance alone.'; end if;
  update guest_pickups set journey_date=p_arrival,arrive_at=coalesce(p_time,arrive_at) where guest_id=p_guest;
 end if;
 return true;
end $$;
revoke all on function public.apply_shared_reply(text,uuid,integer,jsonb,date,time) from public,anon;
grant execute on function public.apply_shared_reply(text,uuid,integer,jsonb,date,time) to authenticated;
