#!/usr/bin/env node
// Private-data guard. This repo is public, so nothing personal or secret may land in it.
//   node tools/guard/scan.mjs --diff <base>   scan what the current branch adds relative to <base> (CI, PRs)
//   node tools/guard/scan.mjs --staged        scan what is staged (pre-commit hook)
//   node tools/guard/scan.mjs --tree          scan every tracked file (should always be clean)
// Fails (exit 1) on: files under guest-list/, non-example .env files, spreadsheets/CSV/PDF/dumps outside
// web/public, and added text that looks like a JWT, an API key, a phone number or an email address.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 })
const [mode, base] = process.argv.slice(2)

const FORBIDDEN_FILE = [
  [/^guest-list\//, 'files under guest-list/ are private'],
  [/(^|\/)\.env(\.[^/]*)?$/, 'env files hold secrets (only .env.example is allowed)'],
  [/\.(xlsx|xls|csv|pdf|dump[^/]*)$/i, 'spreadsheets, CSVs, PDFs and dumps may hold personal data'],
]
const ALLOWED_FILE = [/(^|\/)\.env\.example$/, /^web\/public\//]

// Files that are known to hold literal addresses already in history. Do not add to this list:
// new migrations look people up by role or id (see supabase/migrations/README.md).
const LEGACY_TEXT_ALLOW = [
  /\.(svg|lock)$|package-lock\.json$/, // generated files, no prose
 /^supabase\/migrations\/00(09|13|14)_/]

// example.* and the reserved test TLDs (.invalid, .test, .example; RFC 2606) are never real addresses
const EMAIL_OK = /@(example\.(com|org|net)|[a-z0-9.-]+\.(invalid|test|example)|users\.noreply\.github\.com|localhost)$|^(noreply|no-reply)@|^[^@]*\.\.\.@|@\.\.\./i
const TEXT_RULES = [
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/],
  ['sk- key', /\bsk-[A-Za-z0-9_-]{16,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{30,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['phone number', /(?<![\w.])\+\d{1,3}[ -]?\d(?:[ -]?\d){7,11}(?!\d)|(?<![\w.+-])[6-9]\d{9}(?!\d)/],
]

const problems = []
const flag = (file, line, what) => problems.push(`${file}${line ? ':' + line : ''}  ${what}`)

function checkFile(file) {
  if (ALLOWED_FILE.some((r) => r.test(file))) return false
  for (const [re, why] of FORBIDDEN_FILE) if (re.test(file)) { flag(file, 0, why); return true }
  return false
}

function checkLine(file, n, text) {
  if (LEGACY_TEXT_ALLOW.some((r) => r.test(file))) return
  if (/guard:ignore/.test(text)) return
  const fixture = /(^|\/)__tests__\//.test(file) // tests use fake contact details; keys and tokens are still checked
  for (const [name, re] of TEXT_RULES) {
    if (fixture && name === 'phone number') continue
    if (re.test(text)) flag(file, n, `looks like a ${name}`)
  }
  if (!fixture) for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g)) {
    if (!EMAIL_OK.test(m[0]) && !/\.(png|jpe?g|svg|webp|gif)$/i.test(m[0])) flag(file, n, 'looks like an email address')
  }
}

if (mode === '--tree') {
  for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
    if (checkFile(file)) continue
    let body
    try { body = readFileSync(file, 'utf8') } catch { continue }
    if (body.includes('\0')) continue
    body.split('\n').forEach((t, i) => checkLine(file, i + 1, t))
  }
} else if (mode === '--diff' || mode === '--staged') {
  const range = mode === '--diff' ? [`${base}...HEAD`] : ['--cached']
  const added = git('diff', '--name-only', '--diff-filter=AR', '-z', ...range).split('\0').filter(Boolean)
  for (const f of added) checkFile(f)
  let file = '', n = 0
  for (const l of git('diff', '-U0', '--no-color', '--diff-filter=AMR', ...range).split('\n')) {
    if (l.startsWith('+++ ')) { file = l.slice(6); continue }
    const h = l.match(/^@@ .*\+(\d+)/)
    if (h) { n = +h[1]; continue }
    if (l.startsWith('+') && file && !FORBIDDEN_FILE.some(([r]) => r.test(file))) checkLine(file, n++, l.slice(1))
  }
} else {
  console.error('usage: scan.mjs --diff <base> | --staged | --tree')
  process.exit(2)
}

if (problems.length) {
  console.error('Private-data guard failed:\n' + problems.map((p) => '  ' + p).join('\n'))
  console.error('\nIf a line is a false positive, add "guard:ignore" in a comment on it. Never commit real personal data.')
  process.exit(1)
}
console.log('Private-data guard: clean')
