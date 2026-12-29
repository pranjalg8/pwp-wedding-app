// Run after building the two branches with the same backend configuration.
// Stage both outputs together because GitHub Pages replaces an entire site.
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const [classic, next, out] = process.argv.slice(2).map(p => resolve(p));
assert(classic && next && out, 'Pass classic dist, v2 dist and a fresh staging directory');
assert(!existsSync(out), 'Use a new staging directory');
assert(!existsSync(join(classic, 'v2')), 'Classic output already contains v2');
for (const [dir, base, prefix] of [[classic, '/pwp-wedding-app/', 'pwp-shell-'], [next, '/pwp-wedding-app/v2/', 'pwp-v2-shell-']]) {
  const read = file => readFileSync(join(dir, file), 'utf8');
  const index = read('index.html');
  const asset = index.match(/<script[^>]+src="([^"]+)"/)?.[1];
  assert(asset?.startsWith(base + 'assets/') && existsSync(join(dir, asset.substring(base.length))), 'Incorrect base or missing entry bundle');
  assert(read('sw.js').includes("const PREFIX = '" + prefix + "'"), 'Cache namespace mismatch');
  assert.equal(JSON.parse(read('manifest.webmanifest')).scope, './');
}
mkdirSync(out, { recursive: true });
cpSync(classic, out, { recursive: true });
cpSync(next, join(out, 'v2'), { recursive: true });
