-- Security fixes before the wedding (ATT-10). Three parts:
--
-- 1. Strong invite codes. Name codes ending in only 3 or 5 digits (ASHA472, ASHA47283: 512 or 32768 endings per name)
--    could be guessed by someone who knows a guest's name. New codes are up to 6 letters of the name plus 8 random
--    characters (32^8 endings). The database now refuses a new code of the old shape, and
--    reissue_weak_invite_codes() gives every household that still has one a strong code. The old code is kept in
--    invite_codes_retired, to list who needs the new link sent again. Running this migration does NOT reissue
--    anything by itself: run  select reissue_weak_invite_codes();  as its own step (docs/security-fixes.md).
-- 2. An attempt limit on verify_pin: 5 wrong PINs in 15 minutes locks the PIN for that person for 15 minutes.
-- 3. Nothing here touches sign-ups: those are a dashboard setting (docs/security-fixes.md).

-- ---------------------------------------------------------------- 1. invite codes

-- Kept in step with isWeakCode in web/src/lib/replies.ts and supabase/functions/invite-rsvp/rules.ts.
create or replace function is_weak_invite_code(p_code text)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select p_code ~ '^[A-Z]{3,9}[2-9]{3,5}$';
$$;

-- New codes, and codes changed later, must not have the old shape. Rows already there are not checked here, so
-- turning off an old link (an update of revoked_at only) still works before the reissue.
create or replace function invite_codes_refuse_weak()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if is_weak_invite_code(new.code) then
    raise exception 'invite code % is too easy to guess; make a new one in the planner', new.code
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger invite_codes_refuse_weak before insert or update of code on invite_codes
  for each row execute function invite_codes_refuse_weak();

-- Old codes replaced by reissue_weak_invite_codes(). A link with one of these no longer opens the reply form. Read-only
-- for the couple and family; only the reissue writes it. docs/security-fixes.md has the query that lists households
-- that were already sent a link and need the new one.
create table invite_codes_retired (
  code text primary key,
  guest_id uuid not null references guests (id) on delete cascade,
  replaced_by text not null,
  retired_at timestamptz not null default now()
);
create index invite_codes_retired_guest_idx on invite_codes_retired (guest_id);

alter table invite_codes_retired enable row level security;
create policy "invite_codes_retired: allowed profiles can read" on invite_codes_retired
  for select to authenticated using ((select is_guest_helper()));
revoke insert, update, delete on invite_codes_retired from anon, authenticated;
revoke all on invite_codes_retired from anon;

create trigger invite_codes_retired_audit after insert or update or delete on invite_codes_retired
  for each row execute function audit_row_change();

-- A strong code for one household: the letters at the front of its old code (up to 6) and 8 random characters
-- from the same alphabet as the planner (no 0, O, 1 or I).
create or replace function strong_invite_code(p_stem text)
returns text
language plpgsql
volatile
set search_path to 'public', 'extensions'
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  stem text := left(regexp_replace(upper(coalesce(p_stem, '')), '[^A-Z]', '', 'g'), 6);
  bytes bytea;
  candidate text;
begin
  -- rpad would also cut a longer stem down to 3 letters, so pad only short ones.
  if length(stem) < 3 then
    stem := rpad(stem, 3, 'X');
  end if;
  for attempt in 1..100 loop
    bytes := gen_random_bytes(8);
    candidate := stem;
    for i in 0..7 loop
      candidate := candidate || substr(alphabet, (get_byte(bytes, i) & 31) + 1, 1);
    end loop;
    if not is_weak_invite_code(candidate) and not exists (select 1 from invite_codes where code = candidate)
       and not exists (select 1 from invite_codes_retired where code = candidate) then
      return candidate;
    end if;
  end loop;
  raise exception 'could not make a new invite code';
end;
$$;
revoke all on function strong_invite_code(text) from public, anon, authenticated;

-- Gives every live code of the old shape a strong one and returns how many were changed. Safe to run more than once:
-- the second run finds nothing to do. Revoked old codes are left as they are (they open nothing).
create or replace function reissue_weak_invite_codes()
returns int
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  r record;
  fresh text;
  n int := 0;
begin
  -- The service role (SQL editor, migrations) has no auth.uid(); signed-in callers must be the couple.
  if auth.uid() is not null and not is_allowed_user() then
    raise exception 'only the couple can reissue invite codes' using errcode = 'insufficient_privilege';
  end if;
  for r in select code, guest_id from invite_codes where revoked_at is null and is_weak_invite_code(code) for update loop
    fresh := strong_invite_code(substring(r.code from '^[A-Z]+'));
    insert into invite_codes_retired (code, guest_id, replaced_by) values (r.code, r.guest_id, fresh)
      on conflict (code) do update set replaced_by = excluded.replaced_by, retired_at = now();
    update invite_codes set code = fresh where code = r.code;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function reissue_weak_invite_codes() from public, anon;
grant execute on function reissue_weak_invite_codes() to authenticated, service_role;

-- ---------------------------------------------------------------- 2. PIN attempt limit

-- Wrong PINs per person. Only verify_pin (security definer) reads or writes it; there are no policies.
create table pin_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index pin_attempts_user_idx on pin_attempts (user_id, attempted_at desc);
alter table pin_attempts enable row level security;
revoke all on pin_attempts from anon, authenticated;

-- Same checks as before, plus the limit. A locked caller gets an error (so the app can say "wait 15 minutes")
-- without the PIN being compared at all. A right PIN clears that person's wrong tries.
create or replace function verify_pin(input_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  stored_hash text;
  me uuid := auth.uid();
  max_wrong constant int := 5;
  lock_window constant interval := interval '15 minutes';
begin
  if me is null or me not in (select id from profiles) then
    return false;
  end if;

  if (select count(*) from pin_attempts where user_id = me and attempted_at > now() - lock_window) >= max_wrong then
    raise exception 'Too many wrong PINs. Please wait 15 minutes and try again.' using errcode = 'P0001', hint = 'pin_locked';
  end if;

  select pin_hash into stored_hash from app_secrets where id = 1;
  if stored_hash is null or input_pin is null then
    return false;
  end if;

  if stored_hash = crypt(input_pin, stored_hash) then
    delete from pin_attempts where user_id = me;
    return true;
  end if;

  insert into pin_attempts (user_id) values (me);
  delete from pin_attempts where attempted_at < now() - interval '1 day';
  return false;
end;
$$;
revoke execute on function verify_pin(text) from public, anon;
grant execute on function verify_pin(text) to authenticated;
