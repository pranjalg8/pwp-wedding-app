-- How each household's invite looks: the language of its WhatsApp card and invite page, and which photos the page shows
-- ('roka' = only the roka photo, for parents' friends and relatives). Set in the Send dialog; read by invite-rsvp.
alter table guests
  add column if not exists invite_lang text not null default 'en' check (invite_lang in ('en', 'hi')),
  add column if not exists invite_photos text not null default 'all' check (invite_photos in ('all', 'roka'));

-- Papa's households start in Hindi with the roka photo only; anyone can be changed in the Send dialog.
update guests set invite_lang = 'hi', invite_photos = 'roka' where handled_by = 'papa';

-- The WhatsApp cards (PDFs built from Papa's R-24 card), as <version>/<en|hi>.pdf. Private: they name family members.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invite-cards', 'invite-cards', false, 5242880, array['application/pdf', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Read: anyone who sends invites (the couple, and Papa and Puru's family accounts). Upload and replace: the couple only.
create policy "invite-cards bucket: invite senders read" on storage.objects
  for select to authenticated using (bucket_id = 'invite-cards' and (select is_guest_helper()));
create policy "invite-cards bucket: allowed users upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'invite-cards' and is_allowed_user());
create policy "invite-cards bucket: allowed users replace" on storage.objects
  for update to authenticated using (bucket_id = 'invite-cards' and is_allowed_user())
  with check (bucket_id = 'invite-cards' and is_allowed_user());
