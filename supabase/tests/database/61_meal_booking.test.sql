begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000071','family-meal@example.invalid'),
 ('00000000-0000-4000-8000-000000000072','couple-meal@example.invalid');
insert into profiles(id,email,display_name,role) values
 ('00000000-0000-4000-8000-000000000071','family-meal@example.invalid','Family','family'),
 ('00000000-0000-4000-8000-000000000072','couple-meal@example.invalid','Couple','couple');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}',true);
insert into meals(meal_date,meal,for_whom,people,rate) values
 ('2027-02-14','lunch','Staff and drivers',5,125),
 ('2027-02-15','lunch','Staff and drivers',5,125);
select is((select sum(people*rate) from meals where for_whom='Staff and drivers'),1250::numeric,'couple can book multiple days');
select throws_ok($$insert into meals(meal_date,meal,for_whom) values
 ('2027-02-14','dinner','Staff and drivers'),('2027-02-15','lunch','Staff and drivers')$$,'23505',null,'reject duplicate');
select is((select count(*) from meals where for_whom='Staff and drivers'),2::bigint,'no partial booking');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}',true);
select is((select count(*) from meals),0::bigint,'family cannot read meal prices');
select * from finish();
rollback;
