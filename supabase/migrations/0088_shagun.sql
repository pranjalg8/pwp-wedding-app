-- Separate from shared family actions, the guest list, and the payments ledger.
create table public.shagun_entries (
  id uuid primary key default gen_random_uuid(),
  person text not null check (length(btrim(person)) between 1 and 100),
  direction text not null check (direction in ('received','given')),
  amount integer check (amount > 0),
  gift text check (length(btrim(gift)) between 1 and 200),
  occasion text check (length(btrim(occasion)) between 1 and 100),
  updated_at timestamptz not null default now(),
  check (amount is not null or gift is not null)
);
alter table public.shagun_entries enable row level security;
create policy shagun_couple on public.shagun_entries for all to authenticated
  using ((select public.is_allowed_user())) with check ((select public.is_allowed_user()));
create trigger shagun_modified before update on public.shagun_entries
  for each row execute function public.set_updated_at();
alter publication supabase_realtime add table public.shagun_entries;
