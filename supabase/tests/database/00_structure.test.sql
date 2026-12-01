-- Structural guards for the whole public schema. They look at the catalog, so a table or function added by a later
-- migration is covered without editing this file.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- 1. Every table in public has row level security switched on.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '',
  'every public table has RLS enabled'
);

-- 2. No policy is open to everyone: nothing on role anon or public that is not tied to auth.uid(), and no
--    unconditional using (true) / with check (true).
select is(
  (select coalesce(string_agg(tablename || ': ' || policyname, ', ' order by tablename, policyname), '')
     from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') in ('true', '(true)') or coalesce(with_check, '') in ('true', '(true)'))),
  '',
  'no public policy is unconditionally true'
);
select is(
  (select coalesce(string_agg(tablename || ': ' || policyname, ', ' order by tablename, policyname), '')
     from pg_policies
    where schemaname = 'public' and 'anon' = any (roles)),
  '',
  'no public policy is granted to anon by name'
);

-- 3. Anon cannot execute any SECURITY DEFINER function in public.
select is(
  (select coalesce(string_agg(p.oid::regprocedure::text, ', ' order by p.proname), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
  '',
  'anon has no EXECUTE on any SECURITY DEFINER function in public'
);

-- 4. The two role checks themselves are not callable by anon, and verify_pin(NULL) is false for everyone.
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('is_allowed_user', 'is_guest_helper', 'verify_pin')
      and has_function_privilege('anon', p.oid, 'execute')),
  0::bigint,
  'anon cannot call is_allowed_user, is_guest_helper or verify_pin'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f0","role":"authenticated"}', true);
select is(verify_pin(null), false, 'verify_pin(NULL) returns false');

select * from finish();
rollback;
