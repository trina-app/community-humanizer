// Builds the reply samples for the Threads reply mode (2026-12-08 rebuild) from real Korean Threads threads saved on this
// machine: comments under a post and the replies the post's author wrote to them. The first Threads reply modes learned
// from 5 to 115 replies; the measured Clien mode learned from 160 labelled comments per community. Real replies are never
// stored in this repo: the result goes to ~/.cache/community-humanizer/threads-ko-replies.v3.json (the post authors'
// replies, the samples) and threads-ko-replies.v3.commenters.json (everyone else's comments and replies, for measuring
// only). A machine that writes Threads replies (the reply worker's server too) needs a copy of the first file.
//   node scripts/threads-reply-samples.mjs --raw <dir> [--old <labelled replies .json>] [--exclude <json>]... [--out <dir>]
// --raw: what the collector saved (post-<code>.json: a post and its comments; comment-<code>.json: one comment opened, with
//   the replies under it). Every item there has a role (author, commenter, other) and no username.
// --old: an older labelled sample file ({thread, comment, body, likes, type}, e.g. threads-ko-ai-recipe.replies.json),
//   merged in and given comment intents.
// --exclude: held-out items ({thread|code, comment, real|body}) whose threads and texts must not be samples.
// --out: write the two files here instead of the cache (to measure everything, held-out threads included).
// Labels, all by Sonnet: the reply type (REPLY_LABEL, the types reply() draws from), and for each comment-reply pair the
// comment's intent (the THREAD_INTENT kinds) and whether the reply answers what the comment asked (REPLY_PAIR_LABEL).
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { claude } from '../skills/community-humanizer/lib/claude.mjs'
import { LABEL, REPLY_LABEL, REPLY_PAIR_LABEL } from '../skills/community-humanizer/lib/prompts.mjs'

const args = process.argv.slice(2)
const opt = (k) => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []))
const raw = opt('--raw')[0]
if (!raw) { console.error('Usage: node scripts/threads-reply-samples.mjs --raw <dir> [--old <json>] [--exclude <json>]...'); process.exit(1) }
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const exThreads = new Set(), exTexts = new Set()
for (const f of opt('--exclude')) for (const x of JSON.parse(readFileSync(f, 'utf8'))) {
  for (const k of ['thread', 'code']) if (x[k]) exThreads.add(String(x[k]))
  for (const k of ['real', 'body']) if (x[k]) exTexts.add(norm(x[k]))
}
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const hangulShare = (s) => (s.match(/[가-힣]/g) ?? []).length / Math.max(1, s.replace(/\s/g, '').length)
const LINK = /https?:|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr|me|ly)\b/i
// the political word list of threads-recipe-samples.mjs
const POL = /국힘|민주당|이재명|잼통|윤석열|윤두창|대통령|정부|탄핵|정치|선거|국회|검찰|조희대|보수|진보|좌파|우파|한동훈|조국|여당|야당|정권|지지율|민생지원금|리박|일베|호남|영남|지역화폐|전국민|부채 탕감|노동법|공산|CBDC/

const files = readdirSync(raw)
const posts = Object.fromEntries(files.filter((f) => /^post-.*\.json$/.test(f)).map((f) => { const j = J(join(raw, f)); return [j.code, j] }))
const authorR = [], others = []
for (const f of files.filter((f) => /^comment-.*\.json$/.test(f))) {
  const c = J(join(raw, f))
  if (c.commentByAuthor || !c.text) continue
  const p = posts[c.root]
  for (const r of c.replies) {
    if (!r.text) continue
    const x = { thread: c.root, post: p?.text ?? '', niche: p?.niche ?? null, comment: c.text, body: r.text, likes: r.likes, src: 'threads-sc' }
    if (r.role === 'author') authorR.push(x)
    else others.push({ ...x, role: r.role === 'commenter' ? 'commenter-followup' : 'other-reply' })
  }
}
for (const p of Object.values(posts)) for (const c of p.comments) if (c.role !== 'author' && c.text) others.push({ thread: p.code, post: p.text, niche: p.niche, comment: null, body: c.text, likes: c.likes, role: 'top-level', src: 'threads-sc' })
const old = opt('--old').flatMap((f) => J(f).map((x) => ({ ...x, post: '', niche: null, src: x.src === 'threads' ? 'old-pool' : x.src })))

const fine = (r) => r.body && [...r.body].length <= 300 && hangulShare(r.body) > 0.3 && !LINK.test(r.body) && !POL.test(`${r.body}\n${r.comment ?? ''}`)
// samples must not come from held-out threads; everyone else's comments are only measured, so they keep every thread
const ok = (r) => fine(r) && !exThreads.has(r.thread) && !exTexts.has(norm(r.body))
const seen = new Set()
const uniq = (r) => !seen.has(norm(r.body)) && seen.add(norm(r.body))
const pool = [...authorR, ...old].filter((r) => ok(r) && r.comment).filter(uniq)
const rest = others.filter(fine).filter(uniq)
console.error(`author replies: ${pool.length} (new ${pool.filter((r) => r.src === 'threads-sc').length}, old ${pool.filter((r) => r.src !== 'threads-sc').length}); others: ${rest.length}`)

async function label(items, prompt, fmt, apply, size = 40) {
  for (let i = 0; i < items.length; i += size) {
    const batch = items.slice(i, i + size)
    for (let a = 0; a < 2; a++) {
      try {
        const r = await claude('sonnet', `${prompt}\n\n${batch.map((x, k) => `[${k + 1}] ${fmt(x)}`).join('\n')}`)
        const j = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1))
        batch.forEach((x, k) => apply(x, j[String(k + 1)]))
        break
      } catch { if (a) console.error(`labelling failed for ${i + 1}-${i + batch.length}`) }
    }
  }
}
const one = (s, n) => String(s).slice(0, n).replace(/\s+/g, ' ')
// the reply type (old samples already have one)
await label(pool.filter((r) => !r.type), REPLY_LABEL, (x) => `댓글: ${one(x.comment, 200)}\n답글: ${one(x.body, 300)}`, (x, v) => (x.type = v))
// the comment's intent and whether the reply answers it
await label(pool, REPLY_PAIR_LABEL, (x) => `댓글: ${one(x.comment, 200)}\n답글: ${one(x.body, 300)}`, (x, v) => { x.intent = v?.intent; x.literal = v?.literal })
// everyone else's comments and replies: their type as a comment (LABEL)
await label(rest, LABEL, (x) => one(x.body, 400), (x, v) => (x.type = v))

const dir = opt('--out')[0] ?? join(homedir(), '.cache', 'community-humanizer')
mkdirSync(dir, { recursive: true })
const keep = ({ thread, niche, comment, body, likes, type, intent, literal, src }) => ({ thread, niche, comment, body, likes, type, intent, literal, src })
const outA = pool.filter((r) => r.type && r.intent).sort((a, b) => b.likes - a.likes).map(keep)
const outO = rest.filter((r) => r.type).map(({ thread, niche, comment, body, likes, type, role }) => ({ thread, niche, comment, body, likes, type, role }))
writeFileSync(join(dir, 'threads-ko-replies.v3.json'), JSON.stringify(outA, null, 1))
writeFileSync(join(dir, 'threads-ko-replies.v3.commenters.json'), JSON.stringify(outO, null, 1))
const count = (xs, k) => Object.entries(xs.reduce((m, x) => ((m[x[k]] = (m[x[k]] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')
console.log(`author replies ${outA.length} (types: ${count(outA, 'type')}; intents: ${count(outA, 'intent')}); others ${outO.length} (${count(outO, 'role')})`)
