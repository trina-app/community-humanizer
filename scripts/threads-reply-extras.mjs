// Builds the extra reply samples for Threads mode from a Clien comment pool that is already labelled and cached on this
// machine (no new reads, no ScrapeCreators credits). The Threads author replies have no jokes and few one-liners, so
// thread-reply adds short Clien comments of those types. Real comments are never stored in this repo: the result goes to
// ~/.cache/community-humanizer/threads-ko-ai-extra.json, and a server that runs thread-reply needs a copy of that file.
//   node scripts/threads-reply-extras.mjs <labelled pool .json> [more pools...]
// It keeps joke, one-liner, agree and thanks comments of 40 characters or fewer without links, then asks Haiku to drop
// anything about politics or sneering at a person or a group, at most 6 of each type, most 공감 first.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { claude } from '../skills/community-humanizer/lib/claude.mjs'

const files = process.argv.slice(2)
if (!files.length) { console.error('Usage: node scripts/threads-reply-extras.mjs <labelled pool .json> [more pools...]'); process.exit(1) }
const TYPES = ['joke', 'one-liner', 'agree', 'thanks']
const seen = new Set()
const cands = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))
  .filter((c) => TYPES.includes(c.type) && [...c.body.trim()].length <= 40 && !/https?:|www\.|\.com\b/i.test(c.body))
  .filter((c) => !seen.has(c.body.trim()) && seen.add(c.body.trim()))
  .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
const ASK = (s) => `A short Korean comment from an online forum:\n\n${s}\n\nIs it about politics (elections, politicians, parties, a government, ideology), or does it sneer at or insult a person or a group? Answer yes or no only.`
const out = []
for (const t of TYPES) {
  for (const c of cands.filter((x) => x.type === t)) {
    if (out.filter((x) => x.type === t).length >= 6) break
    const a = await claude('haiku', ASK(c.body.trim())).catch(() => 'yes')
    if (/^\s*no\b/i.test(a)) out.push({ type: t, body: c.body.trim(), src: 'clien' })
  }
}
const dir = join(homedir(), '.cache', 'community-humanizer')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'threads-ko-ai-extra.json'), JSON.stringify(out, null, 1))
console.log(`Kept ${out.length} of ${cands.length} short comments: ${TYPES.map((t) => `${t} ${out.filter((x) => x.type === t).length}`).join(', ')}`)
for (const x of out) console.log(`[${x.type}] ${x.body}`)
