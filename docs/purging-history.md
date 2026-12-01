# Optional: purging personal details from git history

For the repo owner. This is your decision; nothing here has been done.

**State today:** the guest list has never been committed. Two old migrations (0013, 0014) contain personal email
addresses, and they are in history and in every clone and fork.

**Options**
1. Leave it. Low risk if the addresses are not sensitive. The new guard stops it happening again.
2. Rewrite history with [`git filter-repo`](https://github.com/newren/git-filter-repo) (`--replace-text` to swap the
   addresses for placeholders in those two files). Drawbacks: every commit hash changes, open PRs and local clones must
   be re-cloned, and GitHub keeps old commits reachable by hash and in forks until you ask GitHub Support to purge
   cached views.
3. Make the repo private, or start a fresh repo from the current tree, if a clean history matters more than continuity.

**Whichever you pick:** the addresses stay valid contact details, so consider whether the mailboxes should change.
Anything already scraped cannot be recalled. Also rotate any key you ever suspect was committed
(`docs/rotate-service-role-key.md`).
