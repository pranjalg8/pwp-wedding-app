# Backup and restore

Backups are made on your own computer with `tools/backup/backup.sh`, and kept in a folder outside the repository
(`~/PwP-backups` by default). The script dumps the `public` and `auth` schemas, checks that the dump holds the main
planner tables, encrypts it with your passphrase and keeps the newest 30 copies.

**Why not GitHub any more:** this repository is public, and anyone can download a public repository's workflow
artifacts. Even an encrypted dump of the guest list, phone numbers, payments and sign-in records should not be stored
there. `.github/workflows/backup.yml` now has no schedule, and a manual run stops at its first step unless the
repository has been made private. If you make the repository private later, you can use it again (the old set-up
steps are in this file's git history).

Files in the `documents` storage bucket are not in the dump. Keep the original vendor quotes elsewhere.

## Set it up (you do this once)

Never paste either value into a chat. Claude does not need to see them.

1. Install the tools: `brew install libpq gnupg`, then `brew link --force libpq` so `pg_dump` is on your path.
2. In Supabase, open **Connect** and copy the **Session pooler** connection string, with the database password filled
   in. (The **Transaction pooler**, port `6543`, does not work with `pg_dump`.)
3. Create `~/.pwp-backup.env` (in your home folder, not in the repo) with two lines, then run `chmod 600 ~/.pwp-backup.env`:

```bash
SUPABASE_DB_URL='<the Session pooler string>'
BACKUP_PASSPHRASE='<a long passphrase, also saved in your password manager>'
```

4. Run `tools/backup/backup.sh` from the repo. It prints the path of the new backup.
5. To run it every night, add it to the same launchd set-up as the sync (or a `crontab -e` line such as
   `30 2 * * * /path/to/repo/tools/backup/backup.sh`). Check `~/PwP-backups` now and then.
6. If you already added `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` as GitHub secrets, delete them:
   **Settings > Secrets and variables > Actions**.

## Restore

Practise this once on a new, empty Supabase project. Never restore over the live project without a fresh backup first.

1. Take the newest file from `~/PwP-backups`.
2. Decrypt it. `gpg` asks for the passphrase:

```bash
gpg --output planner.dump --decrypt planner-YYYY-MM-DD.dump.gpg
```

3. Restore the planner tables into the new project, using that project's connection string:

```bash
pg_restore --dbname "$TARGET_DB_URL" --no-owner --no-privileges --schema=public planner.dump
```

4. Compare the row counts of `guests`, `payments` and `payment_schedule` with the live project.
