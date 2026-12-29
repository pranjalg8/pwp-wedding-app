-- Private tasks, task options and their policies stay separate. Only items
-- explicitly created here are shared with everyone on the family team.
create table public.family_actions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('task','outfit')),
  person text not null check (char_length(person) <= 80 and person ~ '[^[:space:]]'),
  title text not null check (char_length(title) <= 160 and title ~ '[^[:space:]]'),
  function_id uuid references public.wedding_functions(id) on delete set null,
  notes text check (char_length(notes) <= 600),
  done boolean not null default false,
  updated_at timestamptz not null default now()
);
create index family_actions_function_idx on public.family_actions(function_id);
alter table public.family_actions enable row level security;
create policy "team reads family items" on public.family_actions for select to authenticated
  using ((select public.is_guest_helper()));
create policy "team adds family items" on public.family_actions for insert to authenticated
  with check ((select public.is_guest_helper()));
create policy "team edits family items" on public.family_actions for update to authenticated
  using ((select public.is_guest_helper())) with check ((select public.is_guest_helper()));
create policy "couple deletes family items" on public.family_actions for delete to authenticated
  using ((select public.is_allowed_user()));
create trigger family_actions_modified before update on public.family_actions
  for each row execute function public.set_updated_at();
create trigger family_actions_audit after insert or update or delete on public.family_actions
  for each row execute function public.audit_row_change();
alter publication supabase_realtime add table family_actions;
