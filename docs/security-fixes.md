# Security fixes before the wedding (ATT-10)

For Pranjal. Nothing here has been deployed or run on the live project: you merge the PR and do the steps below, in
order. Claude never needs to see a key, a password or the PIN. Allow about 45 minutes in total.

## What changed

| # | Problem | Fix in this PR |
| --- | --- | --- |
| 1 | Invite codes made before this change were a name plus 3 or 5 digits (512 or 32768 endings per name). Someone who knows a guest's name could work through them. The miss limit was shared per name, so a stranger could also lock a household out of its own link for an hour. | New codes: up to 6 letters of the name and **8 random letters and digits** (about a trillion endings per name). The database refuses new codes of the old shape (migration `0081`). `reissue_weak_invite_codes()` gives every household with an old code a new one and records the old code in `invite_codes_retired`. `invite-rsvp` now counts **wrong codes per visitor** (10 an hour, IPv6 counted per /64) and **calls per real code** (20 an hour), with no shared per-name lock. It refuses the old code shape without looking it up. |
| 2 | `send-notifications` trusted the token's `role` claim without checking the signature. (The live function has Supabase's JWT check switched on, which covered this, but one redeploy with `--no-verify-jwt` would have opened it.) | It now accepts only the service-role key itself, compared in constant time (`send-notifications/auth.ts`). A token that merely claims `service_role` is refused. |
| 3 | The nightly backup workflow would upload a dump of `public` and `auth` as an artifact. This repo is public, so anyone can download those artifacts. | The workflow has no schedule any more, and refuses to run on a public repo. `tools/backup/backup.sh` makes the same encrypted backup on your own computer instead (`docs/backup-and-restore.md`). |
| 4 | `verify_pin` had no attempt limit, and anyone could create an account through the magic-link form. | `verify_pin` locks for 15 minutes after 5 wrong PINs, per person (`pin_attempts`). The app shows "Too many wrong PINs, wait 15 minutes". The sign-in page no longer creates accounts (`shouldCreateUser: false`), and an unknown address gets the same "check your email" message as a known one. **You must also switch off sign-ups in the dashboard (step 2 below):** that is what actually stops someone calling the API directly. |

Not in this PR (a follow-up PR, lower priority): limiting CORS on the signed-in functions to the app's address, and
closing the server-side request forgery gaps in `wishlist-fetch`.

## How to test it

Automatic (CI on the PR): 341 unit tests (332 before), including new tests for the per-visitor and per-code limits,
the IPv6 grouping, the old-code refusal, the new code generator and the `send-notifications` caller check. The pgTAP
file `supabase/tests/database/30_security_fixes.test.sql` has 20 new database checks, on top of the existing RLS tests
(`supabase test db`).

By hand, after the steps below:
1. **Invite link:** in the planner, open a household with no code in the invite tracker and press **Make link**. The new
   code is the name's letters plus 8 random characters. Open the link: the reply form loads with the household's days.
2. **Old link:** open a link with an old 3- or 5-digit code. It shows the same "replies closed" page as an unknown code.
3. **Wrong codes:** open the reply site with 10 made-up codes in a row from one phone. The 10th says "Too many tries".
   The real link still works from another network (mobile data instead of Wi-Fi).
4. **PIN:** enter a wrong PIN 5 times. The 6th try, even with the right PIN, says to wait 15 minutes. Wait, then the
   right PIN works again.
5. **Sign-up:** on the sign-in page, enter an address that has no account. It says "check your email", and no email
   arrives. Your own address still gets a link.

## Deploy and migration steps, in order

Do step 1 first, today if you can: it does not depend on the PR.

1. **Rotate the leaked service-role key and end the old session.** Follow `docs/rotate-service-role-key.md`, Option A.
   It now includes updating the Vault secret `service_role_key` and ending every old session with
   `delete from auth.sessions;`.
2. **Switch off sign-ups.** Supabase dashboard, **Authentication, Sign In / Providers** (older dashboards:
   **Authentication, Providers, Email**): turn **Allow new users to sign up** off and save. Magic links keep working
   for existing accounts. To add a family member later: **Authentication, Users, Add user, Send invitation**, then add
   their `profiles` row with role `family` as before.
3. **Merge the PR.** The Deploy workflow publishes the new web app. Wait for it to go green. (The app must make strong
   codes before the database starts refusing weak ones.)
4. **Apply migration `0081`.** Either `supabase db push` from your laptop (linked to the project), or paste
   `supabase/migrations/0081_security_fixes.sql` into the SQL Editor and run it. This changes no codes by itself.
5. **Deploy the two changed edge functions** with the same settings they have today:

   ```bash
   supabase functions deploy invite-rsvp --no-verify-jwt --project-ref <your project ref>
   supabase functions deploy send-notifications --project-ref <your project ref>
   ```

   `send-notifications` keeps Supabase's JWT check on (no `--no-verify-jwt`).
6. **Printed cards check.** Have any QR invite cards been **printed** with a code that ends in 3 or 5 digits? If yes,
   they stop working after step 7, so reprint them (or wait to run step 7 until you have decided). On 16 Dec the
   card bucket was empty and only one household had a message logged after its code was made.
7. **Reissue the old codes.** In the SQL Editor: `select reissue_weak_invite_codes();`. It returns how many households
   got a new code (about 75 on 16 Dec). Running it again returns 0.
8. **Resend the few links that were already sent.** In the SQL Editor, list the households that had a message logged
   after their old code was made:

   ```sql
   select g.name, r.code as old_code, r.replaced_by as new_code
   from invite_codes_retired r
   join guests g on g.id = r.guest_id
   where exists (select 1 from invite_sends s where s.guest_id = r.guest_id);
   ```

   For each one, open the household in the invite tracker and send the invite again: the message now carries the new
   link. Nothing is sent to anyone automatically.
9. **Backups.** Delete the GitHub secrets `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` if you added them. Set up the
   backup on your computer (`docs/backup-and-restore.md`), run it once, and try one restore on a scratch project.
10. Do the hand tests above.

If something goes wrong: the web app and the functions can be rolled back by redeploying the previous version. The
migration only adds things, apart from `verify_pin`; to undo the reissue for one household, copy its `old_code` back
from `invite_codes_retired` in the Table Editor. (Turn off the `invite_codes_refuse_weak` trigger first, then turn it back on.)

## Key rotation, in short

The full runbook is `docs/rotate-service-role-key.md`. The short version:
1. Supabase, **Project Settings, JWT Keys**: generate a new JWT secret. The old anon and service-role keys stop working.
2. Copy the new `service_role` key into `sync/.env` on your Mac, and into the Vault secret `service_role_key` if it exists.
3. Copy the new `anon` key into `web/.env.local` and the GitHub secret `VITE_SUPABASE_ANON_KEY`, then re-run Deploy.
4. SQL Editor: `delete from auth.sessions;` to end every old session, including the leaked 3 Oct one.
5. Sign in again with a new magic link, run the sync once, and check **Authentication, Users** has only accounts you know.

## Your decision: the two email addresses in git history

Migrations `0013` and `0014` contain two personal email addresses, and they are in the public history. Nothing has
been rewritten. The options and their costs are in `docs/purging-history.md`:
- **Leave it** (no work; the guard stops it happening again), or
- **Purge** with `git filter-repo` (all commit hashes change, clones and open PRs must be redone, and GitHub Support
  must be asked to clear cached views), or
- **Make the repo private** (this also lets the backup workflow be used again, but GitHub Pages for a private repo
  needs a paid GitHub plan, and the planner is published from this repo's Pages).

My recommendation: **leave it** until after the wedding, and if those mailboxes get unwanted mail, change them. A purge
is the most work and cannot recall copies that were already made.
