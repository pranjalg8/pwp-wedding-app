# RSVP sheet: invite replies in a private Google Sheet

A Google Apps Script inside a private sheet pulls a read-only snapshot of the invite replies from a Supabase edge
function every 30 minutes and rewrites two tabs. Nothing is pushed from the website, and no Google credentials are
stored anywhere except the sheet itself. It is separate from the budget sheet (`tools/sheet-sync/`) and uses its own
token, so the budget sheet can never read guest replies.

```
Apps Script (every 30 min, or menu "Refresh now")
   └─ GET rsvp-snapshot  with header x-sheet-token  ──►  edge function (service role, read-only)
```

## What it writes

- **Replies**: one row per household with a live invite link. Newest replies first, then households that have not
  replied, by name. Columns: household, side, looked after by, household size, replied by, then for 13, 14 and 15 Feb
  the answer and head count ("Not invited" for a day they were not asked about), most people coming, room nights,
  people in the room, share a room, arriving and leaving (travel plans, Papa's households), travel, note, times sent,
  last updated.
- **Room nights follow attendance**, for every household including Papa's: yes to 14 and 15 Feb keeps both nights
  (even if they check out before or after the wedding, the luggage is in the room); a 15 Feb whole-day guest has the
  night of 15 Feb; wedding-only guests none. "Not sure" counts once it becomes a yes. Older replies that picked nights
  are worked out the same way, from their answers.
  A household that sent the form more than once shows its latest reply.
- **Totals**: per day, households coming, not sure and can't make it, and people coming; per room night (14 and
  15 Feb), households and people (how many rooms that is depends on the room plan, which the snapshot does not hold);
  and how many households have replied.

The script owns these two tabs and rewrites them in full each time, so keep your own notes on another tab. Replies
marked *dismissed* in the planner are left out.

The sheet holds guest names and replies: keep it private (don't share it beyond the family and wedding team) and
never paste its link or ID into git or the public site. Phone numbers, contacts and invite codes are not sent.

## One-time setup

The secret and the edge function are set up from the planner side; these steps are for the sheet.

1. Create a new blank Google Sheet in your account, named for example **PwP RSVP replies**. Keep sharing off.
2. *Extensions > Apps Script*. Replace the contents of `Code.gs` with [`Code.gs`](./Code.gs) from this folder and save.
3. *Project Settings* (gear) > *Script properties* > *Add script property*:
   - `SNAPSHOT_URL` = `https://qutawbofxpcqxkxrzebv.supabase.co/functions/v1/rsvp-snapshot`
   - `SNAPSHOT_TOKEN` = the token (the same value as the `RSVP_SHEET_TOKEN` edge function secret)
4. In the editor pick `onOpen` and press *Run*. Approve the permissions: this spreadsheet, and "connect to an external
   service". Google warns that the script is unverified: *Advanced > Go to project (unsafe) > Allow* (it is your own
   script).
5. Reload the sheet. In the **RSVP sync** menu, press *Refresh now*, then *Install 30-minute timer*.

### Rotating the token

Make a new token (`openssl rand -hex 32`), set `RSVP_SHEET_TOKEN`:
```bash
supabase secrets set RSVP_SHEET_TOKEN=<the token> --project-ref qutawbofxpcqxkxrzebv
```
then update `SNAPSHOT_TOKEN` in Script properties. Until both match the sync fails with a 401 and writes nothing.

## The edge function

`supabase/functions/rsvp-snapshot/` (`rules.ts` has the shaping, covered by
`web/src/lib/__tests__/rsvpSnapshot.test.ts`; the token check is shared with `sheet-snapshot`). Deploy with
`supabase functions deploy rsvp-snapshot --no-verify-jwt --project-ref qutawbofxpcqxkxrzebv`.

- 401 unless `x-sheet-token` matches `RSVP_SHEET_TOKEN` (constant-time; a missing secret never matches).
- Reads only, with the service role inside the function: households with a live invite link (name, side, kind,
  who looks after them, size), their invited days, and their replies. No CORS headers.
