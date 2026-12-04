-- is_guest_helper() is security definer, like is_allowed_user(), but was never revoked from anon the way
-- is_allowed_user() was in 0003. For anon it only ever returns false, so nothing leaked; this closes the gap so
-- the rule "anon can execute no security definer function" holds. The guest and invite policies that call it
-- are for authenticated users only, so anon behaviour does not change.
revoke execute on function is_guest_helper() from public, anon;
grant execute on function is_guest_helper() to authenticated;
