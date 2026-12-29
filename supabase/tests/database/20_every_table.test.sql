-- Sweeps every table in public, so a table added by a later migration is checked without editing this file.
--   anon:   reads nothing and cannot insert anywhere.
--   family: cannot insert into any table outside the family allow-list (couple-only is the default).
-- An insert is expected to stop at the row security check (SQLSTATE 42501), which Postgres runs before NOT NULL and
-- other constraints. Any other outcome means the row security check let the insert through, or something broke before
-- it, and is listed in the failure message.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create schema rls_t;
grant usage on schema rls_t to anon, authenticated;

-- Tables the family role may write to. Keep in step with migrations 0066 and 0084–0087 (and its README entry).
create function rls_t.family_tables() returns text[] language sql immutable as $$
  select array['guests', 'guest_rsvps', 'guest_contacts', 'guest_pickups', 'guest_journeys', 'guest_checkins', 'invite_codes', 'invite_responses',
               'family_actions', 'reply_receipts', 'invite_sends', 'invite_settings', 'wedding_functions']
$$;

-- '' when the insert is refused by row security, otherwise "table (what happened)".
create function rls_t.insert_outcome(t text) returns text language plpgsql as $$
begin
  execute format('insert into public.%I default values', t);
  return t || ' (inserted)';
exception
  when insufficient_privilege then return '';
  when others then return t || ' (' || sqlstate || ')';
end $$;

create function rls_t.leaks(skip text[]) returns text language plpgsql as $$
declare r record; o text; found_list text[] := '{}';
begin
  for r in select c.relname as tbl from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
            where ns.nspname = 'public' and c.relkind in ('r', 'p') and not (c.relname = any (skip))
            order by c.relname loop
    o := rls_t.insert_outcome(r.tbl);
    if o <> '' then found_list := found_list || o; end if;
  end loop;
  return array_to_string(found_list, ', ');
end $$;

create function rls_t.rows_visible() returns text language plpgsql as $$
declare r record; cnt bigint; seen_in text[] := '{}';
begin
  for r in select c.relname as tbl from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
            where ns.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname loop
    begin
      execute format('select count(*) from public.%I', r.tbl) into cnt;
      if cnt > 0 then seen_in := seen_in || r.tbl; end if;
    exception when insufficient_privilege then null;
    end;
  end loop;
  return array_to_string(seen_in, ', ');
end $$;
grant execute on all functions in schema rls_t to anon, authenticated;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000f2', 'family-sweep-test@example.invalid');
insert into profiles (id, email, display_name, role)
  values ('00000000-0000-4000-8000-0000000000f2', 'family-sweep-test@example.invalid', 'Test Family', 'family');

-- Rows the migrations or seed leave behind in tables anon must not see (topics, feature lists ...) make this
-- check meaningful: it fails the moment anon can read any of them.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(rls_t.rows_visible(), '', 'anon can read no row in any public table');
select is(rls_t.leaks(array[]::text[]), '', 'anon cannot insert into any public table');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
select is(rls_t.leaks(rls_t.family_tables()), '', 'family cannot insert outside the family allow-list');
select is(
  (select count(*) from unnest(rls_t.family_tables()) t(name)
    where not exists (select 1 from pg_tables where schemaname = 'public' and tablename = t.name)),
  0::bigint,
  'every table in the family allow-list exists');

select * from finish();
rollback;
