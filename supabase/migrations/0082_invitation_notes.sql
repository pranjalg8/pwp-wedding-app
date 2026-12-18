-- A single shared planning note per household in the invitation tracker.
-- Existing guest RLS and auditing apply to the new column.
alter table public.guests
  add column invite_note text check (invite_note is null or char_length(invite_note) <= 1000);
