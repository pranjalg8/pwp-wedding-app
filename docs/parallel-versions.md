# Running Classic and v2 together

Keep Classic on /pwp-wedding-app/ and v2 on /pwp-wedding-app/v2/. Each has its own hash routes, manifest, offline shell and edit unlock. Same-origin browser sessions share Supabase sign-in and sign-out. Versions are not a security boundary. Both use the same database and row policies. Never copy wedding records between versions.

Use v1/parallel-compat for Classic fixes and v2/parallel-review for the new UI. Port shared logic fixes and regression tests to both. Keep migrations additive and test against both clients. A shared row is visible subject to permissions and filters. Realtime applies to subscribed tables. Reload other views before editing. Classic cannot represent every v2 feature, including split journeys, family actions and shagun. Use v2 for the final driver lists when trips are split.

## Local checks

Use disposable local Supabase with fictional records only. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the sandbox and VITE_CORE_DB_URL to a loopback test endpoint. Check for environment overrides before building. Run npm ci, npm test, npm run realtime:check, npm run changelog:check, npm run lint and npm run build in each web directory. From the v2 repository with the Classic worktree alongside it, run

```sh
stage=$(mktemp -d)
node web/scripts/assemble-parallel.mjs ../pwp-classic-local/web/dist web/dist "$stage/pwp-wedding-app"
python3 -m http.server 4193 --bind 127.0.0.1 --directory "$stage"
```

At 375px, use the same couple account in two tabs. Create an invited test household of four with three confirmed for a public function. Check in three via Classic Wedding week, then find the household under Kaun aa gaya in v2 and change the total to two. Check Classic before and after reload. Test offline shell reload in both after online visits. Offline access does not guarantee fresh data. Verify family visibility separately, including a direct Gaadi link from Home and no access to private finance screens.

## Future release only

1. Reconcile both branches with current upstream, review the two full commit hashes and back up the database. Confirm Supabase redirect URLs for both paths. Test sensitive access and old invitation links in staging.
2. Replace the default branch's single-site deployment workflow with the reviewed manual paired workflow before allowing parallel releases. Disable any competing root-only deployment. GitHub Pages replaces the whole site. Do not merge v2 over Classic.
3. Stage Classic compatibility before changing check-in permissions. Use a reviewed Classic-only preparation build before the first paired launch. Let clients refresh and reconcile outstanding offline entries. Arrange a write pause at cutover. Older cached clients that write directly cannot save check-ins after 0089. Never replay unattributed writes automatically.
4. Review migrations 0084 through 0089 against actual migration history, policies, RPCs and realtime publication. Apply only approved missing migrations in sequence, without fixtures, resets or seeds. The Pages workflow does not migrate the database.
5. Run the manual paired workflow with trusted, reviewed commit SHAs. Verify both paths, login, service worker scopes and links. Record the published pair. For one-sided updates pin the other SHA. Roll back with a known compatible pair, never by restoring stale wedding records. Keep Classic available until an explicit retirement decision.
