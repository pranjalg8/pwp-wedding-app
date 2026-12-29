begin;
create extension if not exists pgtap with schema extensions;
select plan(7);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000091','family-gift@example.invalid'),
 ('00000000-0000-4000-8000-000000000092','couple-gift@example.invalid');
insert into profiles(id,email,display_name,role) values
 ('00000000-0000-4000-8000-000000000091','family-gift@example.invalid','Family','family'),
 ('00000000-0000-4000-8000-000000000092','couple-gift@example.invalid','Couple','couple');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000092","role":"authenticated"}',true);
insert into shagun_entries(person,direction,amount,gift) values ('A','received',501,null),('B','given',null,'Book');
select is((select count(*) from shagun_entries),2::bigint,'couple can record gifts and money separately');
select throws_ok($$insert into shagun_entries(person,direction) values ('A','given')$$,'23514',null,'empty gift refused');
select throws_ok($$insert into shagun_entries(person,direction,amount) values ('A','given',0)$$,'23514',null,'zero refused');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000091","role":"authenticated"}',true);
select is((select count(*) from shagun_entries),0::bigint,'family cannot read gifts');
select throws_ok($$insert into shagun_entries(person,direction,amount) values ('C','given',501)$$,'42501',null,'family cannot add');
update shagun_entries set amount=100;
delete from shagun_entries;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000092","role":"authenticated"}',true);
select is((select sum(amount) from shagun_entries),501::bigint,'family cannot edit or delete');
update shagun_entries set amount=101 where person='A';
select is((select sum(amount) from shagun_entries),101::bigint,'couple can correct a gift');
select * from finish();
rollback;
