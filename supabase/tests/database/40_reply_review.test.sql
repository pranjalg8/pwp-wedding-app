begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
insert into auth.users (id,email) values
 ('00000000-0000-4000-8000-0000000000c1','test-couple@example.invalid'),
 ('00000000-0000-4000-8000-0000000000f1','test-family@example.invalid');
insert into profiles(id,email,display_name,role) values
 ('00000000-0000-4000-8000-0000000000c1','test-couple@example.invalid','Test','couple'),
 ('00000000-0000-4000-8000-0000000000f1','test-family@example.invalid','Family','family');
insert into guests(id,name,persons) values ('20000000-0000-4000-8000-000000000001','Fixture',3);
insert into guest_rsvps(id,guest_id,event_date) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2027-02-15');
create function pg_temp.review_fixture(k text, prior int, t time) returns boolean language sql as $$
 select public.apply_shared_reply(k,'20000000-0000-4000-8000-000000000001',3,
 jsonb_build_array(jsonb_build_object('id','30000000-0000-4000-8000-000000000001','event_date','2027-02-15',
 'beforeComing',prior,'beforeMaybe',0,'beforeDeclined',0,'coming',2,'declined',0)),
 case when t is null then null else date '2027-02-14' end,t)
$$;
select ok(not has_function_privilege('anon','public.apply_shared_reply(text,uuid,integer,jsonb,date,time)','execute'),'anonymous access denied');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}',true);
select ok(pg_temp.review_fixture('a',0,'09:30'),'apply attendance and arrival together');
select is((select journey_date from guest_pickups where guest_id='20000000-0000-4000-8000-000000000001'),date '2027-02-14','arrival reaches transport');
select is((select arrive_on from guests where id='20000000-0000-4000-8000-000000000001'),null::date,'stay untouched');
update guest_rsvps set coming=1 where id='30000000-0000-4000-8000-000000000001';
select ok(not pg_temp.review_fixture('a',0,'09:30'),'retry does not replay');
select throws_ok($$select pg_temp.review_fixture('b',0,null)$$,'P0001','Attendance changed. Refresh and review again.','stale update rejected');
select throws_ok($$select pg_temp.review_fixture('b',1,'10:30')$$,'P0001','Travel differs. Review transport or apply attendance alone.','arrival conflict rejected');
select is((select coming from guest_rsvps where id='30000000-0000-4000-8000-000000000001'),1,'attendance rollback');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}',true);
select throws_ok($$select pg_temp.review_fixture('b',1,'09:30')$$,'P0001','Only the couple can update transport','family cannot update rides');
select ok(pg_temp.review_fixture('b',1,null),'family can retry attendance only');
select * from finish();
rollback;
