// Fails when two migrations share a number, except the pairs already documented in supabase/migrations/README.md.
// Run from anywhere: node supabase/tests/check-migration-numbers.mjs
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')
// Numbers that were reused before the rule existed. The README must keep mentioning each one.
const documentedDuplicates = ['0018', '0019', '0021', '0044']

const readme = readFileSync(join(dir, 'README.md'), 'utf8')
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
const problems = []

const byNumber = new Map()
for (const f of files) {
  const m = /^(\d{4})_[a-z0-9_]+\.sql$/.exec(f)
  if (!m) {
    problems.push(`${f}: name must look like 0000_snake_case.sql`)
    continue
  }
  byNumber.set(m[1], [...(byNumber.get(m[1]) ?? []), f])
}

for (const [num, list] of byNumber) {
  if (list.length > 1 && !documentedDuplicates.includes(num)) {
    problems.push(`number ${num} is used by ${list.join(' and ')}: take the next free number`)
  }
  if (list.length > 2) problems.push(`number ${num} is used ${list.length} times`)
}
for (const num of documentedDuplicates) {
  if (!readme.includes(num)) problems.push(`${num} is allowed as a duplicate but is not mentioned in migrations/README.md`)
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'))
  process.exit(1)
}
console.log(`ok: ${files.length} migrations, duplicates limited to ${documentedDuplicates.join(', ')}`)
