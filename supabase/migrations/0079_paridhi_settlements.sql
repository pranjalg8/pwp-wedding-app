-- Paridhi's repayments to Pranjal. He pays every vendor in full for now and collects her share from her; each row is
-- one amount she paid him back. The Budget page adds repayments dated after the funds date to his funds, and takes
-- every repayment off what she still owes for payments already made. Amounts must be positive. Couple-only.
create table paridhi_settlements (
  id uuid primary key default gen_random_uuid(),
  paid_on date not null,
  amount numeric(12,2) not null check (amount > 0),
  method text check (char_length(method) <= 40),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index paridhi_settlements_paid_on_idx on paridhi_settlements (paid_on desc);

alter table paridhi_settlements enable row level security;
create policy "paridhi_settlements: allowed profiles can read" on paridhi_settlements
  for select to authenticated using ((select is_allowed_user()));
create policy "paridhi_settlements: allowed profiles can write" on paridhi_settlements
  for all to authenticated using ((select is_allowed_user())) with check ((select is_allowed_user()));
create trigger paridhi_settlements_audit after insert or update or delete on paridhi_settlements
  for each row execute function audit_row_change();
alter publication supabase_realtime add table paridhi_settlements;
