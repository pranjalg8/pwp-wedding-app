# PwP Wedding Planner

A shared wedding-planning app for Pranjal & Paridhi. Deployed as a static site on
GitHub Pages; real data lives in Supabase (Postgres + Auth + Row Level Security),
kept current by a local script that mirrors new messages out of the WhatsApp
groups via [`wacli`](https://wacli.sh).

**Everything here runs on free tiers**: GitHub (public repo + Actions + Pages)
and Supabase's free plan. No paid services required.

## Why this shape

GitHub Pages only serves static files — there's no backend to accept writes or
restrict access. So the repo (and the deployed page) contains only app code,
nothing sensitive. The actual plan — jewellery budgets, vendor contacts, hotel
bookings — lives in Supabase, gated by real login (magic-link email) restricted
to exactly two accounts via Row Level Security. A PIN is an extra confirmation
step before saving edits, not the only lock on the door.

Every change is audited under two headings (see the Activity page in the app):
- **Manual** — an edit made by a person in the UI (with device info captured
  best-effort: browser user-agent + an optional self-chosen device nickname).
- **Automatic / Sync** — the WhatsApp sync script, or Claude acting on request.
- **Shared links** — changes made by someone using an edit share link (task status, RSVP counts), named after the link.

## What's new

Every version is listed in [CHANGELOG.md](CHANGELOG.md) and in the app under Activity, What's new. Both come from one
file, `web/src/data/releases.json`. To ship a new version, add an entry at the top of that file, run
`npm run changelog` in `web/`, and commit both. A check in the deploy workflow fails if they disagree, and merging to
`main` publishes the newest version as a GitHub release. Keep entries in plain language and leave out anything that
is private to one of you.

## One-time setup

### 1. Supabase project
Project ref `qutawbofxpcqxkxrzebv` is already created. Apply the schema:
1. Run `supabase/migrations/0001_init.sql` (SQL editor, or via the Supabase MCP server once connected).
2. Run `supabase/seed.sql` (seeds the topic list).
3. In **Authentication → Providers**, confirm email/magic-link is enabled (default).
4. Have both Pranjal and Paridhi visit the deployed app once and request a magic
   link (this creates their `auth.users` row even though they can't see any data yet).
5. In the SQL editor, add both as allowed profiles:
   ```sql
   insert into profiles (id, email, display_name) values
     ('<pranjal-auth-uid>', 'pranjal@...', 'Pranjal'),
     ('<paridhi-auth-uid>', 'paridhi@...', 'Paridhi');
   ```
6. Set the admin PIN (do not commit the real PIN anywhere):
   ```sql
   insert into app_secrets (id, pin_hash) values (1, crypt('<pin>', gen_salt('bf')));
   ```

### 2. Frontend (`web/`)
```bash
cd web
cp .env.example .env.local   # fill in VITE_SUPABASE_ANON_KEY (Project Settings -> API)
npm install
npm run dev                  # local preview
```

### 3. GitHub Pages deploy
1. Repo Settings → Pages → Source: **GitHub Actions**.
2. Repo Settings → Secrets and variables → Actions, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (the anon key is meant to be public — RLS is the
     real access control — but it's kept out of the repo for cleanliness)
3. Push to `main` — `.github/workflows/deploy.yml` builds `web/` and publishes
   `web/dist` to Pages automatically.

### 4. WhatsApp sync (`sync/`)
Runs locally on Pranjal's Mac — reuses the already-authenticated `wacli` store.
```bash
cd sync
cp .env.example .env   # fill in SUPABASE_SERVICE_ROLE_KEY (Project Settings -> API) — never commit this
npm install
npm run sync            # one-off run; discovers all "PwP*" groups automatically
```
For ongoing sync every 30 minutes, install the launchd job:
```bash
cp com.pranjal.pwpsync.plist.example ~/Library/LaunchAgents/com.pranjal.pwpsync.plist
# edit WorkingDirectory in that file to this repo's absolute sync/ path
launchctl load ~/Library/LaunchAgents/com.pranjal.pwpsync.plist
```

## Keeping private data out of the repo

The repo is public, so a guard stops personal data and secrets from being committed.
- `.gitignore` covers `.env*` (except `.env.example`), `guest-list/`, and `*.xlsx`, `*.xls`, `*.csv`, `*.pdf`, `*.dump*` (except under `web/public/`).
- `tools/guard/scan.mjs` fails on files like those, and on added text that looks like a JWT, an API key, a phone number or an email address. The **Private-data guard** workflow runs it on every pull request. Mark a genuine false positive with `guard:ignore` in a comment on that line.
- **Optional pre-commit hook** that runs the same scan on staged changes: `git config core.hooksPath .githooks` (once per clone). Run `node tools/guard/scan.mjs --tree` to scan everything tracked.
- Migrations look users up by role or id, never by a literal email address. See `supabase/migrations/README.md`.
- If personal details ever reach git history, see `docs/purging-history.md`.

## Repo layout
```
web/        React + Vite + Mantine SPA (the deployed app)
supabase/   SQL schema (migrations) + seed data
sync/       Local WhatsApp -> Supabase sync script, run via launchd
.github/    Actions workflow that builds web/ and deploys to Pages
```

## Notifications (outbox)

The app can email one of you when the other finishes something. The Supabase half is built; the AWS half
([core-services](https://github.com/pranjalg8/core-services) pub/sub) is not connected yet.

- `notification_outbox` (migration `0016`) is a queue. A trigger on `swipes` queues one event for your partner the
  first time you answer every card in a deck; `enqueue_weekly_nudges()` (scheduled with pg_cron every Monday
  04:00 UTC, migration `0017`) queues a reminder if you have not finished a deck your partner started.
- **Privacy:** an event is only queued for a person who can see that deck, so a hidden destination never shows up in
  someone else's email.
- `supabase/functions/send-notifications` reads pending rows and publishes them to core-services. It is **service
  role only** and is a **dry run** (reports what it would send, changes nothing) until configured with
  `CORE_PUBSUB_URL` and a sign-in (see the header of `index.ts`).
- Still needed on the AWS side: a tenant and service user, one pub/sub topic per person (`notify-pranjal`,
  `notify-paridhi`) with each person's email subscribed and confirmed, and a way for a server to sign in (the
  Cognito app client only allows SRP today).

## Budget review

A reviewer for the Budget numbers. It finds problems and asks about them; it never changes a figure.

**1. The checks** (`supabase/functions/budget-review/checks.ts`): plain TypeScript, no network. The Budget page, the
nightly run and the tests (`web/src/lib/__tests__/budgetReview.test.ts`) all run this same file. Each finding has a
stable code, a severity (`error`, `warning`, `info`) and a plain message.

| Code | What it catches |
| --- | --- |
| `LINE_ARITHMETIC` | quantity x rate + adjustment is not the amount |
| `PARIDHI_EXCEEDS_AMOUNT`, `PARIDHI_PLAN_EXCEEDS` | her share (or her instalments) above the amount / her share |
| `PARIDHI_ROUNDED` | a round share (70,000) on a line that is calculated from quantity and rate |
| `SPLIT_NOTE_MISMATCH` | the note says "Split 1:2" but her share is not a third of the amount |
| `NOTE_AMOUNT_MISMATCH` | the note states a total or a "still to pay" that the row does not follow |
| `PAID_NOT_IN_LEDGER`, `PAID_ITEM_NOT_IN_LEDGER` | marked paid (schedule or planner item) with no payments-ledger entry |
| `PAID_STILL_PENDING`, `DOUBLE_COUNT`, `LEDGER_LINK_BROKEN` | a payment counted twice, or a link to a payment that is gone |
| `PAYMENT_NOTE_MISMATCH` | a payment's amount differs from the figure in its own note (a typo) |
| `PAYMENT_PARIDHI_EXCEEDS` | her part of a ledger entry is more than the payment |
| `PAYMENT_UNVERIFIED`, `PAYMENT_NO_REFERENCE` | receipt not checked, no reference. **Off by default**; set `checkReceipts: true` in the review input to switch on |
| `STAY_QUANTITY_MISMATCH` | room-nights on a hotel line differ from `stay_nights` |
| `DUE_PAST`, `DUE_BEFORE_HANDOVER` | pending past its date; new-home line due before possession |
| `HEADER_OVER_BUDGET` | gold, wedding, post-wedding (and the buffer, once it has a figure) over budget |
| `ESTIMATE_NOT_MARKED`, `GST_NOT_STATED`, `UNASSIGNED_AREA` | rough or round figures not marked as estimates; vendor lines silent on GST; lines with no area |
| `TOTALS_DO_NOT_TIE` | the totals the page shows differ from the rows in the database |

The regression tests are real mistakes from the review of 20 Nov 2026 (Hotel Sai's GST and Paridhi's rounded share,
the new-home rent share, three payments missing from the ledger, a NEFT of 87,000 recorded as 82,000). When a new
mistake gets past the checks, add a test for it first, then the check.

**2. The wording** (`budget-review/llm.ts`, `index.ts`): for each new finding the edge function sends Gemini the
checker's message, the row, its note and up to four recent chat messages that mention the payee, and stores the short
question it writes in `budget_flags.question`. It reuses the chatbot's secrets (`GEMINI_API_KEY`, `GEMINI_MODEL`); the
chat and notes are quoted as data, the answer is stored as text and never executed. Without a key the checks still
run and the page shows the plain message.

**3. On the Budget page** (`BudgetReview.tsx`): the checks run in the browser on every change, so the numbers are
always reviewed. Stored flags (`budget_flags`, migration `0057`, read-only for browsers) add the question and remember
your answer. **Fix** opens the normal editor for the row, **It is right** and **Dismiss** record your decision; all
three ask for the PIN first, and the editors and `decide_budget_flag()` write through the audit trail. A flag stays
quiet until one of its figures changes. **Review now** runs the edge function on demand; the nightly run is
`.github/workflows/budget-review.yml` (02:30 India time).

To deploy: apply migration `0057`; deploy the `budget-review` function; set the Edge Function secret
`BUDGET_REVIEW_TOKEN` (any long random string) and add the same value as a repository secret, next to the existing
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `GEMINI_API_KEY` is the one the chatbot already uses.

## Data model
- `topics` — fixed planning areas (jewellery, outfits, decor, ...).
- `planning_items` — the actual plan: decisions, todos, vendors, budget lines.
- `messages` — raw synced WhatsApp messages, shown per-topic for traceability
  back to the source conversation.
- `audit_log` — every change, `actor_type` of `manual`, `sync` or `link`.
- `app_secrets` / `verify_pin()` — the admin PIN, hashed, checked server-side
  only (never shipped to the browser).
