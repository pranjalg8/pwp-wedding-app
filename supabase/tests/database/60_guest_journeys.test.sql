begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000061','family-trip@example.invalid'),
 ('00000000-0000-4000-8000-000000000062','no-trip@example.invalid');
insert into profiles(id,email,display_name,role) values ('00000000-0000-4000-8000-000000000061','family-trip@example.invalid','Fixture','family');
insert into guests(id,name,persons) values ('20000000-0000-4000-8000-000000000061','Fixture',3);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000061","role":"authenticated"}',true);
insert into guest_journeys(guest_id,direction,group_name,journey_date,passengers) values
 ('20000000-0000-4000-8000-000000000061','arrival','Train','2027-02-14',2),
 ('20000000-0000-4000-8000-000000000061','arrival','Car','2027-02-15',1),
 ('20000000-0000-4000-8000-000000000061','departure','Together','2027-02-16',3);
select is((select count(*) from guest_journeys),3::bigint,'two arrivals and one departure');
select throws_ok($$update guest_journeys set passengers=2 where group_name='Car'$$,'P0001','Passengers exceed household size','capacity per direction');
select throws_ok($$update guest_journeys set direction='arrival' where group_name='Together'$$,'P0001','Journey identity cannot change','cannot move a journey silently');
select throws_ok($$update guest_journeys set needs_ride=true,driver_phone='invalid' where group_name='Car'$$,'23514',null,'invalid phone refused');
update guest_journeys set cancelled=true where group_name='Train';
update guest_journeys set passengers=3, needs_ride=true, driver_phone='+91' || repeat('9',10) where group_name='Car';
select is((select passengers from guest_journeys where group_name='Car'),3,'cancellation releases seats');
delete from guest_journeys;
select is((select count(*) from guest_journeys),3::bigint,'family cannot delete history');
select is((select count(*) from guest_pickups),0::bigint,'no legacy rows written');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000062","role":"authenticated"}',true);
select is((select count(*) from guest_journeys),0::bigint,'no profile cannot read');
select * from finish();
rollback;
