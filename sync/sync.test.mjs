// Runs sync.mjs against a fake wacli that logs its arguments. No real WhatsApp store or Supabase is touched.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let log = '';

before(() => {
  const dir = mkdtempSync(path.join(tmpdir(), 'fake-wacli-'));
  const logFile = path.join(dir, 'args.log');
  const bin = path.join(dir, 'wacli');
  // One fake group, so the export path runs too. `messages export` writes its JSON to the --output file.
  writeFileSync(bin, [
    '#!/bin/sh',
    `echo "$*" >> "${logFile}"`,
    'out=""; prev=""',
    'for a in "$@"; do [ "$prev" = "--output" ] && out="$a"; prev="$a"; done',
    'if [ -n "$out" ]; then echo \'{"data":{"messages":[]}}\' > "$out"; exit 0; fi',
    'echo \'{"success":true,"data":[{"JID":"1@g.us","Name":"PwP Test"}]}\'',
    '',
  ].join('\n'));
  chmodSync(bin, 0o755);
  try {
    execFileSync(process.execPath, ['sync.mjs'], {
      cwd: import.meta.dirname,
      env: { ...process.env, WACLI_BIN: bin, SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'test-key' },
      stdio: 'ignore',
      timeout: 30000,
    });
  } catch {
    // the dummy Supabase URL may make the run exit non-zero; only the wacli calls matter here
  }
  log = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';
});

test('lists groups and exports messages', () => {
  assert.ok(log.includes('groups list'));
  assert.ok(log.includes('messages export'));
});

test('never runs wacli sync', () => {
  assert.ok(!log.split('\n').some((l) => l.split(' ').includes('sync')));
});

test('every wacli call is read-only', () => {
  assert.ok(log.trim().split('\n').every((l) => l.includes('--read-only')));
});
