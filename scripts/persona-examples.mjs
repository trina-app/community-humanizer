// Example posts for a persona card, from account timelines already saved on this machine (ScrapeCreators format,
// {handle, posts: [{caption: {text}, like_count}]}; no new reads, no credits). They are real posts, so they go to the
// path in the card's `examples` field (under ~/.cache), never into this repo.
//   node scripts/persona-examples.mjs <card name> [--exclude <json of posts to leave out>] [--max-per-file N] <timeline.json...>
// Per timeline: posts that aren't replies, 20–200 characters, without the account talking about itself (self-intros,
// its own classes, sign-ups, family, "I", "my"), most liked first with the ones at or above the account's median first.
// At most --max-per-file per timeline (default 12; the first file is the main voice), 15 in all.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { homedir } from 'node:os'
import { loadPersona } from '../skills/community-humanizer/lib/persona.mjs'

const args = process.argv.slice(2)
const name = args[0]
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined)
const card = name && loadPersona(name)
if (!card) { console.error('Usage: node scripts/persona-examples.mjs <card name> [--exclude <json>] [--max-per-file N] <timeline.json...>'); process.exit(1) }
const exclude = new Set()
if (opt('--exclude')) for (const x of JSON.parse(readFileSync(opt('--exclude'), 'utf8'))) exclude.add(String(x.text ?? '').trim())
const maxPer = (i) => (i === 0 ? 12 : Number(opt('--max-per-file') ?? 3))
const files = args.slice(1).filter((a, i, xs) => !a.startsWith('--') && !['--exclude', '--max-per-file'].includes(xs[i - 1]))
// the account talking about itself: a persona never borrows that
const SELF = /저를|저희|저도|제가|(?:^|\s)제\s|(?:^|\s)나는|(?:^|\s)내가|(?:^|\s)내\s|강의|신청|팔로우|자기소개|육아|아내|남편|스친/
const out = []
files.forEach((f, i) => {
  const ps = (JSON.parse(readFileSync(f, 'utf8')).posts ?? []).filter((p) => !p.text_post_app_info?.is_reply)
  const likes = ps.map((p) => p.like_count ?? 0).sort((a, b) => a - b)
  const med = likes[Math.floor(likes.length / 2)] ?? 0
  const keep = ps.map((p) => ({ text: String(p.caption?.text ?? '').trim(), likes: p.like_count ?? 0 }))
    .filter((p) => [...p.text].length >= 20 && [...p.text].length <= 200 && !exclude.has(p.text) && !SELF.test(p.text) && !/https?:|@\w/.test(p.text))
    .sort((a, b) => (b.likes >= med) - (a.likes >= med) || b.likes - a.likes)
    .slice(0, maxPer(i))
  console.log(`${f.split('/').pop()}: median ${med} likes, kept ${keep.length}`)
  out.push(...keep)
})
const path = readFileSync(new URL(`../skills/community-humanizer/personas/${name}.md`, import.meta.url), 'utf8').match(/^examples:\s*(.*)$/m)?.[1].trim().replace(/^~(?=\/)/, homedir())
if (!path) { console.error('The card has no examples path.'); process.exit(1) }
mkdirSync(dirname(path), { recursive: true })
writeFileSync(path, JSON.stringify(out.slice(0, 15).map((p) => p.text), null, 1))
console.log(`Wrote ${Math.min(15, out.length)} examples to ${path}`)
for (const p of out.slice(0, 15)) console.log(`--- ${p.likes} likes\n${p.text}`)
