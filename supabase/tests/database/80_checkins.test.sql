begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000081','family-arrival@example.invalid'),
 ('00000000-0000-4000-8000-000000000082','couple-arrival@example.invalid'),
 ('00000000-0000-4000-8000-000000000083','no-arrival@example.invalid');
insert into profiles(id,email,display_name,role) values
 ('00000000-0000-4000-8000-000000000081','family-arrival@example.invalid','Fixture','family'),
 ('00000000-0000-4000-8000-000000000082','couple-arrival@example.invalid','couple-arrival@example.invalid','couple');
insert into guests(id,name,persons) values ('20000000-0000-4000-8000-000000000081','Fixture',3);
insert into guest_rsvps(guest_id,event_date) values ('20000000-0000-4000-8000-000000000081','2027-02-14');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000081","role":"authenticated"}',true);
select is((save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',1,null)).actor,'Fixture','family check-in');
select ok((select checked_by=auth.uid() and checked_at>=now() from guest_checkins),'server identity and time');
select is((save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',1,null)).revision,1,'duplicate no-op');
select throws_ok($$select save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',4,1)$$,'22023',null,'over capacity');
select throws_ok($$select save_checkin('20000000-0000-4000-8000-000000000081','2027-02-15',1,null)$$,'22023',null,'wrong day');
select throws_ok($$update guest_checkins set people=0$$,'42501',null,'cannot bypass revision');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000082","role":"authenticated"}',true);
select is((save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',2,1)).actor,null::text,'couple correction masks email');
select throws_ok($$select save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',1,1)$$,'P0001','Check-in changed','stale correction');
select is((save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',0,2)).revision,3,'undo retains history');
select throws_ok($$select save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',1,null)$$,'P0001','Check-in changed','offline replay blocked');
select is((select people from guest_checkins),0,'undo persisted');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000083","role":"authenticated"}',true);
select is((select count(*) from guest_checkins),0::bigint,'no profile cannot read');
select throws_ok($$select save_checkin('20000000-0000-4000-8000-000000000081','2027-02-14',1,3)$$,'42501',null,'no profile cannot write');
select * from finish();
rollback;
