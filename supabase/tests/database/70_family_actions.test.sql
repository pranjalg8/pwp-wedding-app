begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000071','actions-family@example.invalid'),
 ('00000000-0000-4000-8000-000000000072','actions-outsider@example.invalid'),
 ('00000000-0000-4000-8000-000000000073','actions-couple@example.invalid');
insert into profiles(id,email,display_name,role) values
 ('00000000-0000-4000-8000-000000000071','actions-family@example.invalid','Fixture family','family'),
 ('00000000-0000-4000-8000-000000000073','actions-couple@example.invalid','Fixture couple','couple');
insert into wedding_functions(id,key,name,event_date,slot,sort_order)
 values ('10000000-0000-4000-8000-000000000071','fixture_actions','Fixture ceremony','2027-02-15','first_half',91);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}',true);
insert into family_actions(kind,person,title,function_id,updated_at) values
 ('task','Helper','Bring flowers','10000000-0000-4000-8000-000000000071','2020-01-01'),
 ('outfit','Helper','Blue suit',null,'2020-01-01');
select is((select count(*) from family_actions),2::bigint,'family creates and reads both kinds');
select is((select done from family_actions where kind='task'),false,'new task starts open');
update family_actions set done=true where kind='task' and updated_at='2020-01-01';
update family_actions set done=false where kind='task' and updated_at='2020-01-01';
select is((select done from family_actions where kind='task'),true,'family update invalidates stale edit');
delete from family_actions;
select is((select count(*) from family_actions),2::bigint,'family cannot delete');
select is((select count(*) from tasks),0::bigint,'private tasks remain hidden');
select throws_ok($$update family_actions set person='   '$$,'23514',null,'reject blank person');
select throws_ok($$update family_actions set title=repeat('a',161)$$,'23514',null,'reject overlong title');
select throws_ok($$update family_actions set kind='private'$$,'23514',null,'reject unknown kind');
select throws_ok($$update family_actions set notes=repeat('a',601)$$,'23514',null,'reject overlong notes');

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}',true);
select is((select count(*) from family_actions),0::bigint,'no profile cannot read');
select throws_ok($$insert into family_actions(kind,person,title) values('task','Test','Private')$$,'42501',null,'no profile cannot add');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000073","role":"authenticated"}',true);
update family_actions set notes='Packed' where kind='outfit';
select is((select notes from family_actions where kind='outfit'),'Packed','couple can edit');
insert into family_actions(kind,person,title) values ('task','Helper','Backup');
select is((select count(*) from family_actions),3::bigint,'couple can add');
delete from family_actions where kind='outfit';
select is((select count(*) from family_actions),2::bigint,'couple can delete');
reset role;
delete from wedding_functions where id='10000000-0000-4000-8000-000000000071';
select is((select count(*) from family_actions where function_id is null),2::bigint,'removing a ceremony preserves tasks');
select ok(exists(select 1 from audit_log where table_name='family_actions' and action='delete'),'deletion audited');
select * from finish();
rollback;
