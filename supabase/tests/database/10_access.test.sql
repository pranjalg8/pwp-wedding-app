-- Who can see and change what: anon, a family profile, a couple profile, and a signed-in user with no profile.
-- All people here are synthetic: ids are fixed fake UUIDs and addresses use the reserved .invalid domain.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- Helpers: they run as the calling role, so RLS applies to the statement they execute.
create schema rls_t;
grant usage on schema rls_t to anon, authenticated;

-- Rows of public.<t> the current role can see (0 when the role has no privilege at all).
create function rls_t.seen(t text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I', t) into n;
  return n;
exception when insufficient_privilege then
  return 0;
end $$;

-- True when an insert/update/delete changed nothing or was refused (RLS violation or no privilege).
create function rls_t.blocked(stmt text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n = 0;
exception when insufficient_privilege then
  return true;
end $$;
grant execute on all functions in schema rls_t to anon, authenticated;

-- Fixtures, written as the table owner.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000c1', 'couple-test@example.invalid'),
  ('00000000-0000-4000-8000-0000000000f1', 'family-test@example.invalid'),
  ('00000000-0000-4000-8000-0000000000f0', 'no-profile-test@example.invalid');
insert into profiles (id, email, display_name, role) values
  ('00000000-0000-4000-8000-0000000000c1', 'couple-test@example.invalid', 'Test Couple', 'couple'),
  ('00000000-0000-4000-8000-0000000000f1', 'family-test@example.invalid', 'Test Family', 'family');

insert into topics (key, label, chat_match, sort_order) values ('rls_test_topic', 'RLS test topic', 'rls-test', 99)
  on conflict (key) do nothing;
insert into payments (id, paid_on, payee, amount) values ('10000000-0000-4000-8000-000000000001', '2027-01-01', 'Test Payee', 10);
insert into payment_schedule (id, payee, amount, due_date) values ('10000000-0000-4000-8000-000000000002', 'Test Payee', 10, '2027-02-01');
insert into budget_areas (topic_id, allocation) select id, 10 from topics where key = 'rls_test_topic';
insert into budget_settings (id) values (1) on conflict (id) do nothing;
insert into messages (chat_jid, chat_name, msg_id, "timestamp", text) values ('test-chat', 'Test chat', 'rls-test-msg', now(), 'test');
insert into audit_log (actor_type, actor_name, table_name, action) values ('manual', 'rls test', 'payments', 'insert');
insert into kb_entries (slug, title) values ('rls-test', 'RLS test');
insert into guests (id, name) values ('20000000-0000-4000-8000-000000000001', 'Test Household');
insert into guest_rsvps (guest_id, event_date) values ('20000000-0000-4000-8000-000000000001', '2027-02-14');
insert into invite_codes (code, guest_id) values ('TESTCODE', '20000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(rls_t.seen('profiles'), 0::bigint, 'anon sees no profiles');
select is(rls_t.seen('guests'), 0::bigint, 'anon sees no guests');
select is(rls_t.seen('guest_rsvps'), 0::bigint, 'anon sees no rsvps');
select is(rls_t.seen('invite_codes'), 0::bigint, 'anon sees no invite codes');
select is(rls_t.seen('payments'), 0::bigint, 'anon sees no payments');
select is(rls_t.seen('payment_schedule'), 0::bigint, 'anon sees no payment schedule');
select is(rls_t.seen('budget_areas'), 0::bigint, 'anon sees no budget areas');
select is(rls_t.seen('messages'), 0::bigint, 'anon sees no messages');
select is(rls_t.seen('audit_log'), 0::bigint, 'anon sees no audit log');
select is(rls_t.seen('kb_entries'), 0::bigint, 'anon sees no kb entries');
select is(rls_t.seen('topics'), 0::bigint, 'anon sees no topics');
select ok(rls_t.blocked($$insert into guests (name) values ('Anon Household')$$), 'anon cannot insert guests');
select ok(rls_t.blocked($$update guests set name = 'changed'$$), 'anon cannot update guests');
select ok(rls_t.blocked($$delete from guests$$), 'anon cannot delete guests');
select ok(rls_t.blocked($$insert into payments (paid_on, payee, amount) values ('2027-01-01', 'x', 1)$$), 'anon cannot insert payments');
select ok(rls_t.blocked($$insert into kb_entries (slug, title) values ('anon', 'anon')$$), 'anon cannot insert kb entries');
select ok(rls_t.blocked($$insert into audit_log (actor_type, actor_name, table_name, action) values ('manual', 'anon', 'x', 'insert')$$), 'anon cannot insert audit log rows');

-- ---------------------------------------------------------------- signed in, but no profile
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f0","role":"authenticated"}', true);

select is(rls_t.seen('guests'), 0::bigint, 'a user with no profile sees no guests');
select is(rls_t.seen('payments'), 0::bigint, 'a user with no profile sees no payments');
select ok(rls_t.blocked($$insert into guests (name) values ('Stranger Household')$$), 'a user with no profile cannot insert guests');

-- ---------------------------------------------------------------- family
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);

select cmp_ok(rls_t.seen('guests'), '>=', 1::bigint, 'family sees guests');
select cmp_ok(rls_t.seen('guest_rsvps'), '>=', 1::bigint, 'family sees rsvps');
select cmp_ok(rls_t.seen('invite_codes'), '>=', 1::bigint, 'family sees invite codes');
select ok(not rls_t.blocked($$insert into guests (name) values ('Family Added Household')$$), 'family can insert guests');
select ok(not rls_t.blocked($$update guests set persons = 2 where name = 'Test Household'$$), 'family can update guests');
select ok(not rls_t.blocked($$update guest_rsvps set coming = 1$$), 'family can update rsvps');
select ok(not rls_t.blocked($$update invite_codes set revoked_at = now()$$), 'family can update invite codes');

select is(rls_t.seen('payments'), 0::bigint, 'family is denied payments');
select is(rls_t.seen('payment_schedule'), 0::bigint, 'family is denied payment_schedule');
select is(rls_t.seen('budget_areas'), 0::bigint, 'family is denied budget_areas');
select is(rls_t.seen('budget_settings'), 0::bigint, 'family is denied budget_settings');
select is(rls_t.seen('messages'), 0::bigint, 'family is denied messages');
select is(rls_t.seen('audit_log'), 0::bigint, 'family is denied audit_log');
select is(rls_t.seen('kb_entries'), 0::bigint, 'family is denied kb_entries');
select is(rls_t.seen('app_secrets'), 0::bigint, 'family is denied app_secrets');
select ok(rls_t.blocked($$insert into payments (paid_on, payee, amount) values ('2027-01-01', 'x', 1)$$), 'family cannot insert payments');
select ok(rls_t.blocked($$update payments set amount = 99$$), 'family cannot update payments');
select ok(rls_t.blocked($$delete from payment_schedule$$), 'family cannot delete from payment_schedule');
select ok(rls_t.blocked($$insert into kb_entries (slug, title) values ('family', 'family')$$), 'family cannot insert kb entries');
select ok(rls_t.blocked($$update profiles set display_name = 'changed'$$), 'family cannot update profiles');
select ok(rls_t.blocked($$update profiles set role = 'couple' where id = '00000000-0000-4000-8000-0000000000f1'$$), 'family cannot promote itself to couple');

-- ---------------------------------------------------------------- couple
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);

select cmp_ok(rls_t.seen('payments'), '>=', 1::bigint, 'couple sees payments');
select cmp_ok(rls_t.seen('payment_schedule'), '>=', 1::bigint, 'couple sees payment_schedule');
select cmp_ok(rls_t.seen('budget_areas'), '>=', 1::bigint, 'couple sees budget_areas');
select cmp_ok(rls_t.seen('messages'), '>=', 1::bigint, 'couple sees messages');
select cmp_ok(rls_t.seen('audit_log'), '>=', 1::bigint, 'couple sees audit_log');
select cmp_ok(rls_t.seen('kb_entries'), '>=', 1::bigint, 'couple sees kb_entries');
select cmp_ok(rls_t.seen('guests'), '>=', 1::bigint, 'couple sees guests');
select ok(not rls_t.blocked($$update payments set amount = 11$$), 'couple can update payments');
select ok(not rls_t.blocked($$insert into kb_entries (slug, title) values ('couple', 'couple')$$), 'couple can insert kb entries');
select ok(not rls_t.blocked($$update guests set persons = 3 where name = 'Test Household'$$), 'couple can update guests');

select * from finish();
rollback;
