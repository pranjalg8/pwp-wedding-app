-- guest_invites (replaced by guest_rsvps in 0030) and guest_stays (replaced by room_stays in 0040) were empty and
-- unused. They were dropped from the live database by hand on 2026-12-02; this records that, so a database rebuilt
-- from these files matches. On the live database it does nothing.
drop table if exists public.guest_invites;
drop table if exists public.guest_stays;
