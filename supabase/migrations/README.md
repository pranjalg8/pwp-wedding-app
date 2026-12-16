# Migrations

Files are applied in filename order. Early on, several migrations were written in parallel and share a number
(`0018`, `0019` and `0021` each appear twice). They are independent of each other, so the order inside a pair does
not matter, and they were already applied to the live database under their own timestamped versions. They are left
as they are rather than renamed, so the files still match the live migration history.

New migrations: take the next free number, one file per change, and keep each one additive where you can. Never
reuse a number, even one that looks free in the middle (`0051` is kept for the quote reader in PR #81; `0044` and `0018`
to `0021` are older pairs), and never edit a migration that has been applied: write a new one. The next number is `0082`.
`0075` drops `guest_invites` (replaced by `guest_rsvps` in `0030`) and `guest_stays` (replaced by the room board's
`room_stays` in `0040`). `0076` widens the invite code pattern to 6-14 characters and adds `invite_rate_peek` for
the reply form's miss limits. `0078` adds `guest_pickups`, `run_sheet_items` and the food and kids columns on `guests`. `0079` adds
`paridhi_settlements`, Paridhi's repayments to Pranjal. `0080` queues an alert in `notification_outbox` for each new invite reply. `0081` refuses new weak invite codes, adds
`reissue_weak_invite_codes()` and `invite_codes_retired`, and limits `verify_pin` to 5 wrong PINs in 15 minutes (`pin_attempts`).

The CI job `Database access tests` (`.github/workflows/rls-tests.yml`) starts a local Supabase, applies every migration and
runs the pgTAP tests in `supabase/tests/database`. It also fails on a reused migration number, apart from the pairs listed
above (`0018`, `0019`, `0021`, `0044`). A new table needs row level security; a table the family role may write to must be
added to `family_tables()` in `20_every_table.test.sql`.

## Rules for new migrations

- **Never put a literal email address, phone number or name in a migration.** The repo is public. Look people up by
  role or id instead, for example `where role = 'owner'` or `where id = <uuid from auth.users>`, or take the value from
  a parameter or a table that is filled in outside git.
- Migrations 0009, 0013 and 0014 pre-date this rule and are the only exceptions the private-data guard allows.
