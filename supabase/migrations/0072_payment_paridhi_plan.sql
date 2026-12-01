-- Paridhi's repayments of payments Pranjal has already made: [{"on": "2027-01-01", "amount": 29000}, ...] on the ledger.
-- The cash plan counts each instalment as money coming back to Pranjal on its date (and as Paridhi's to pay). Any part
-- of her share not listed is taken as settled. Same rules as payment_schedule.paridhi_plan (paridhi_plan_ok, 0050).
alter table payments add column if not exists paridhi_plan jsonb not null default '[]'::jsonb;
alter table payments drop constraint if exists payments_paridhi_plan_ok;
alter table payments add constraint payments_paridhi_plan_ok check (paridhi_plan_ok(paridhi_plan, coalesce(paridhi_amount, 0)));

-- Lines already marked paid kept their instalments on the schedule, where the plan never read them. Copy them to the
-- payment they were paid with (several lines paid by one payment add up), when they fit inside its share.
with plans as (
  select s.paid_payment_id as id, jsonb_agg(i order by i ->> 'on') as plan, sum((i ->> 'amount')::numeric) as total
  from payment_schedule s, jsonb_array_elements(s.paridhi_plan) i
  where s.status = 'paid' and s.paid_payment_id is not null
  group by s.paid_payment_id
)
update payments p set paridhi_plan = plans.plan
from plans
where p.id = plans.id and p.paridhi_plan = '[]'::jsonb and plans.total <= coalesce(p.paridhi_amount, 0) + 0.005;
