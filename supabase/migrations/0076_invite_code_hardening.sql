-- Harder-to-guess invite codes. New name codes carry 5 digits from 2-9 (32768 endings per name instead of 512), so the
-- pattern now allows up to 14 characters: 9 letters of the name and 5 digits. Every code already issued (6 to 12
-- characters) still matches, so links already sent keep working; nothing is rewritten or revoked.
-- Also adds a read-only count for the edge function's miss limits (failed lookups per name prefix and per visitor).

alter table invite_codes drop constraint invite_codes_code_check;
alter table invite_codes add constraint invite_codes_code_check check (code ~ '^[A-Z2-9]{6,14}$');

-- This hour's count for a bucket, without adding a hit. Used only by the edge function.
create or replace function invite_rate_peek(p_bucket text)
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    (select hits from invite_rate where bucket = p_bucket and hour = date_trunc('hour', now())),
    0
  );
$$;
revoke all on function invite_rate_peek(text) from public, anon, authenticated;
grant execute on function invite_rate_peek(text) to service_role;
