begin;
create extension if not exists pgtap with schema extensions;
select plan(15);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000051','logistics-family@example.invalid'),
 ('00000000-0000-4000-8000-000000000052','logistics-outsider@example.invalid');
insert into profiles(id,email,display_name,role)
 values ('00000000-0000-4000-8000-000000000051','logistics-family@example.invalid','Fixture','family');
insert into guests(id,name) values ('20000000-0000-4000-8000-000000000051','Fixture');
insert into stay_sites(id,name,role,has_lift,booking_note)
 values ('30000000-0000-4000-8000-000000000051','Fixture hotel','other',false,'private booking');
insert into stay_rooms(id,site_id,label,paid_by,notes)
 values ('40000000-0000-4000-8000-000000000051','30000000-0000-4000-8000-000000000051','QA 51','shared','private room');
insert into stay_nights(site_id,night,rooms)
 values ('30000000-0000-4000-8000-000000000051','2027-02-15',1);
insert into room_stays(guest_id,room_id)
 values ('20000000-0000-4000-8000-000000000051','40000000-0000-4000-8000-000000000051');
select ok(not has_table_privilege('anon','family_stay_sites','select') and not has_table_privilege('anon','family_stay_rooms','select'),'public cannot read room projections');
select ok(not has_table_privilege('authenticated','family_stay_rooms','update') and not has_table_privilege('authenticated','family_stay_sites','insert'),'no write through projections');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000051","role":"authenticated"}',true);
select is((select count(*) from stay_rooms),0::bigint,'private rooms hidden');
select is((select count(*) from stay_sites),0::bigint,'private hotels hidden');
select is((select name from family_stay_sites where id='30000000-0000-4000-8000-000000000051'),'Fixture hotel','hotel visible');
select is((select label from family_stay_rooms where id='40000000-0000-4000-8000-000000000051'),'QA 51','room label visible');
select is((select count(*) from information_schema.columns where table_schema='public' and table_name in ('family_stay_sites','family_stay_rooms') and column_name in ('notes','booking_note','paid_by')),0::bigint,'no private columns');
select is((select rooms from stay_nights where site_id='30000000-0000-4000-8000-000000000051'),1,'inventory visible');
select is((select count(*) from room_stays where guest_id='20000000-0000-4000-8000-000000000051'),1::bigint,'placement visible');
update room_stays set people=4 where guest_id='20000000-0000-4000-8000-000000000051';
select is((select people from room_stays where guest_id='20000000-0000-4000-8000-000000000051'),null::integer,'no room changes');
insert into guest_pickups(guest_id,driver) values ('20000000-0000-4000-8000-000000000051','Fixture A');
update guest_pickups set driver='Fixture B' where guest_id='20000000-0000-4000-8000-000000000051';
select is((select driver from guest_pickups where guest_id='20000000-0000-4000-8000-000000000051'),'Fixture B','family can add and edit rides');
delete from guest_pickups where guest_id='20000000-0000-4000-8000-000000000051';
select is((select count(*) from guest_pickups where guest_id='20000000-0000-4000-8000-000000000051'),1::bigint,'family cannot delete rides');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000052","role":"authenticated"}',true);
select is((select count(*) from guest_pickups),0::bigint,'no profile, no rides');
select is((select count(*) from family_stay_sites),0::bigint,'no profile, no hotels');
select is((select count(*) from family_stay_rooms),0::bigint,'no profile, no room labels');
select * from finish();
rollback;
