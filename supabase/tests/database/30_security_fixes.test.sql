-- Migration 0081: weak invite codes are refused and reissued, and verify_pin locks after 5 wrong PINs.
-- All people here are synthetic: ids are fixed fake UUIDs and addresses use the reserved .invalid domain.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000c3', 'couple-pin-test@example.invalid'),
  ('00000000-0000-4000-8000-0000000000f3', 'family-pin-test@example.invalid');
insert into profiles (id, email, display_name, role) values
  ('00000000-0000-4000-8000-0000000000c3', 'couple-pin-test@example.invalid', 'Test Couple', 'couple'),
  ('00000000-0000-4000-8000-0000000000f3', 'family-pin-test@example.invalid', 'Test Family', 'family');
insert into app_secrets (id, pin_hash) values (1, extensions.crypt('2468', extensions.gen_salt('bf')))
  on conflict (id) do update set pin_hash = excluded.pin_hash;

insert into guests (id, name) values
  ('30000000-0000-4000-8000-000000000001', 'Test Weak Three'),
  ('30000000-0000-4000-8000-000000000002', 'Test Weak Five'),
  ('30000000-0000-4000-8000-000000000003', 'Test Random'),
  ('30000000-0000-4000-8000-000000000004', 'Test Revoked'),
  ('30000000-0000-4000-8000-000000000005', 'Test New');

-- Codes of the old shape already in the table (as on the live database) are loaded with the guard switched off.
alter table invite_codes disable trigger invite_codes_refuse_weak;
insert into invite_codes (code, guest_id) values
  ('TESTWQ472', '30000000-0000-4000-8000-000000000001'),
  ('TESTWF47283', '30000000-0000-4000-8000-000000000002'),
  ('K7M2QXAB', '30000000-0000-4000-8000-000000000003');
insert into invite_codes (code, guest_id, revoked_at) values ('TESTRV472', '30000000-0000-4000-8000-000000000004', now());
alter table invite_codes enable trigger invite_codes_refuse_weak;

-- ---------------------------------------------------------------- weak codes
select ok(is_weak_invite_code('ASHA472') and is_weak_invite_code('ASHA47283'), 'name codes with 3 or 5 digits are weak');
select ok(not is_weak_invite_code('K7M2QXAB') and not is_weak_invite_code('ASHAK7M2QXAB'), 'random and new name codes are not weak');
select throws_ok(
  $$insert into invite_codes (code, guest_id) values ('TESTNW472', '30000000-0000-4000-8000-000000000005')$$,
  '23514', null, 'a new code of the old shape is refused');
select lives_ok(
  $$insert into invite_codes (code, guest_id) values ('TESTNWK7M2QXAB', '30000000-0000-4000-8000-000000000005')$$,
  'a new strong code is accepted');
select lives_ok(
  $$update invite_codes set revoked_at = now() where code = 'TESTRV472'$$,
  'an old code can still be turned off before the reissue');

-- Only the couple (or the service role, with no signed-in user) may reissue.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
select throws_ok($$select reissue_weak_invite_codes()$$, '42501', null, 'family cannot reissue codes');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select reissue_weak_invite_codes()$$, '42501', null, 'anon cannot reissue codes');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
select is(reissue_weak_invite_codes(), 2, 'the couple reissues the two live weak codes');
select is(reissue_weak_invite_codes(), 0, 'a second run has nothing to do');
reset role;

select is(
  (select count(*) from invite_codes where guest_id::text like '30000000-%' and revoked_at is null and is_weak_invite_code(code)),
  0::bigint, 'no live weak code is left');
select matches(
  (select code from invite_codes where guest_id = '30000000-0000-4000-8000-000000000001'),
  '^TESTWQ[A-HJ-NP-Z2-9]{8}$', 'the new code keeps the name letters and adds 8 random characters');
select is((select code from invite_codes where guest_id = '30000000-0000-4000-8000-000000000003'), 'K7M2QXAB',
  'a strong random code is left as it is');
select is((select code from invite_codes where guest_id = '30000000-0000-4000-8000-000000000004'), 'TESTRV472',
  'a revoked old code is left as it is');
select is(
  (select count(*) from invite_codes_retired r join invite_codes c on c.guest_id = r.guest_id and c.code = r.replaced_by
    where r.code in ('TESTWQ472', 'TESTWF47283')),
  2::bigint, 'each old code is recorded with its replacement, for the re-send list');

-- The family can read the re-send list but not add to it.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
select is((select count(*) from invite_codes_retired where code like 'TESTW%'), 2::bigint, 'family can read the re-send list');
select throws_ok(
  $$insert into invite_codes_retired (code, guest_id, replaced_by) values ('X', '30000000-0000-4000-8000-000000000005', 'Y')$$,
  '42501', null, 'family cannot add to the re-send list');

-- ---------------------------------------------------------------- verify_pin attempt limit
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
select is(verify_pin('2468'), true, 'the right PIN is accepted');
select is(
  (select bool_and(not verify_pin('0000')) from generate_series(1, 5)),
  true, 'five wrong PINs are refused');
select throws_ok($$select verify_pin('2468')$$, 'P0001', 'Too many wrong PINs. Please wait 15 minutes and try again.',
  'after five wrong PINs even the right one is refused for 15 minutes');

-- The lock is per person.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
select is(verify_pin('2468'), true, 'someone else is not locked out');

select * from finish();
rollback;
