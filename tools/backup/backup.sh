#!/usr/bin/env bash
# Private database backup, run on the couple's own computer (replaces the GitHub workflow, whose artifacts are public).
# Dumps the public and auth schemas, checks the dump holds the main planner tables, encrypts it with a passphrase and
# keeps the newest 30 copies in a folder outside this repository. See docs/backup-and-restore.md.
#
#   SUPABASE_DB_URL      the Session pooler connection string (Supabase > Connect), with the database password
#   BACKUP_PASSPHRASE    a long passphrase, kept in your password manager
#   BACKUP_DIR           optional; default ~/PwP-backups (never inside the repository)
#
# The two secrets are read from the environment or from ~/.pwp-backup.env (chmod 600), never from the repo.
set -euo pipefail

if [ -f "$HOME/.pwp-backup.env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.pwp-backup.env"
fi
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL (see docs/backup-and-restore.md)}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE (see docs/backup-and-restore.md)}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/PwP-backups}"

repo_root="$(cd "$(dirname "$0")/../.." && pwd)"
case "$(cd "$(dirname "$BACKUP_DIR")" 2>/dev/null && pwd)/$(basename "$BACKUP_DIR")" in
  "$repo_root"*) echo "BACKUP_DIR must be outside the repository" >&2; exit 1 ;;
esac

for tool in pg_dump pg_restore gpg; do
  command -v "$tool" >/dev/null || { echo "$tool is not installed (macOS: brew install libpq gnupg)" >&2; exit 1; }
done

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --no-privileges --schema=public --schema=auth --file="$work/planner.dump"

pg_restore --list "$work/planner.dump" > "$work/contents.txt"
for table in guests guest_rsvps payments payment_schedule tasks room_stays; do
  grep -q "TABLE DATA public $table " "$work/contents.txt" || { echo "The dump has no data for $table" >&2; exit 1; }
done

out="$BACKUP_DIR/planner-$(date -u +%F-%H%M).dump.gpg"
gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 \
  --output "$out" "$work/planner.dump" 3<<<"$BACKUP_PASSPHRASE"
chmod 600 "$out"

# Keep the newest 30.
ls -1t "$BACKUP_DIR"/planner-*.dump.gpg | tail -n +31 | while read -r old; do rm -f "$old"; done
echo "Backup written: $out"
