// Builds the samples for the recipe Threads mode (the default card, personas/recipe.md) from Threads data already saved on
// this machine (no new reads, no ScrapeCreators credits). The measured Clien and Reddit modes learned from ~160 labelled
// comments per community; the first Threads mode had 5 real replies and 7 off-genre posts. This keeps every real
// Korean Threads reply an account owner wrote to a comment under their own post, and Korean AI posts that did at least as
// well as their account usually does. Real posts and replies are never stored in this repo: the results go to
// ~/.cache/community-humanizer/threads-ko-ai-recipe.replies.json and .posts.json, and a machine that writes Threads
// drafts (the reply worker's server too) needs a copy of both.
//   node scripts/threads-recipe-samples.mjs [--skip <accounts>] [--exclude <json>]... <files...>
// Files it reads:
//   ScrapeCreators account timelines and search results ({handle?, posts}) -> posts
//   Bright Data post lists ([{post_id, profile_name, post_content, number_of_likes, comments}]) -> posts, and the
//     owner's own comments with the comment just before them -> replies
//   ScrapeCreators thread caches ({text, replies: [{byAuthor}]}, ~/.cache/community-humanizer/threads/post-*.json) -> replies
//     (the cached "text" there is the comment, opened as its own thread)
// --skip: accounts left out (accounts that post AI-written text teach the AI voice back). --exclude: a JSON list of
// held-out items ({thread|code, text|post|real}) whose threads and texts must not be samples (a test's real side).
// Replies are labelled by type with Sonnet, the same types reply() draws from; posts are labelled relay/explainer/other.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { homedir } from 'node:os'
import { claude } from '../skills/community-humanizer/lib/claude.mjs'
import { REPLY_LABEL } from '../skills/community-humanizer/lib/prompts.mjs'

const args = process.argv.slice(2)
const opt = (k) => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []))
const skip = new Set(opt('--skip').flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean))
const exThreads = new Set(), exTexts = new Set()
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
for (const f of opt('--exclude')) for (const x of JSON.parse(readFileSync(f, 'utf8'))) {
  for (const k of ['thread', 'code']) if (x[k]) exThreads.add(String(x[k]))
  for (const k of ['text', 'post', 'real', 'comment']) if (x[k]) exTexts.add(norm(x[k]))
}
const files = args.filter((a, i) => !['--skip', '--exclude'].includes(a) && !['--skip', '--exclude'].includes(args[i - 1]))
if (!files.length) { console.error('Usage: node scripts/threads-recipe-samples.mjs [--skip <accounts>] [--exclude <json>]... <files...>'); process.exit(1) }

const hangulShare = (s) => (s.match(/[가-힣]/g) ?? []).length / Math.max(1, s.replace(/\s/g, '').length)
const clean = (t) => String(t ?? '').replace(/https?:\/\/\S+/g, '').replace(/@[\w.]+/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
const LINK = /https?:|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr|me|ly)\b/i
// the political word list of the Clien test (benchmark/korean-comments/ko.ts), plus a few words seen in these files
const POL = /국힘|민주당|이재명|잼통|윤석열|윤두창|대통령|정부|탄핵|정치|선거|국회|검찰|조희대|보수|진보|좌파|우파|한동훈|조국|여당|야당|정권|지지율|민생지원금|리박|일베|호남|영남|지역화폐|전국민|부채 탕감|노동법/
const AI = /AI|인공지능|LLM|GPT|지피티|챗GPT|클로드|Claude|클코|코덱스|Codex|제미나이|Gemini|그록|Grok|딥시크|OpenAI|오픈AI|오픈ai|앤트로픽|Anthropic|에이전트|바이브\s?코딩|프롬프트|커서|Cursor|챗봇|로봇/i
const handleOf = (url) => String(url ?? '').replace(/\/+$/, '').split('@').pop()

const posts = [], replies = []
for (const f of files) {
  const j = JSON.parse(readFileSync(f, 'utf8'))
  if (Array.isArray(j?.posts)) {
    for (const p of j.posts) if (!p.text_post_app_info?.is_reply) posts.push({ acct: p.user?.username ?? j.handle, code: p.code, likes: p.like_count ?? 0, text: p.caption?.text ?? '', search: !j.handle })
  } else if (Array.isArray(j)) {
    for (const p of j) {
      if (p.post_content == null) continue
      posts.push({ acct: p.profile_name, code: p.post_id, likes: p.number_of_likes ?? 0, text: p.post_content, search: false })
      const cs = (p.comments ?? []).filter((c) => c.comment_content != null)
      cs.forEach((c, i) => {
        const prev = cs[i - 1]
        if (!prev || handleOf(c.commentor_profile_url) !== p.profile_name || handleOf(prev.commentor_profile_url) === p.profile_name) return
        replies.push({ acct: p.profile_name, thread: p.post_id, comment: prev.comment_content, body: c.comment_content, likes: c.number_of_likes ?? 0, src: 'threads' })
      })
    }
  } else if (j && Array.isArray(j.replies) && typeof j.text === 'string') {
    for (const r of j.replies) if (r.byAuthor && r.text) replies.push({ acct: null, thread: `sc-${basename(f)}`, comment: j.text, body: r.text, likes: r.likes ?? 0, src: 'threads' })
  }
}

// --- replies ---
const seenR = new Set()
const rc = replies
  .filter((r) => !skip.has(r.acct) && !exThreads.has(r.thread) && !exTexts.has(norm(r.body)) && !exTexts.has(norm(r.comment)))
  .map((r) => ({ ...r, comment: clean(r.comment), body: clean(r.body) }))
  .filter((r) => r.body && r.comment && [...r.body].length <= 300 && hangulShare(r.body) > 0.3 && !LINK.test(r.body) && !POL.test(r.body + r.comment))
  .filter((r) => !seenR.has(r.body) && seenR.add(r.body))
console.error(`replies: ${rc.length} of ${replies.length}`)
for (let i = 0; i < rc.length; i += 40) {
  const batch = rc.slice(i, i + 40)
  try {
    const r = await claude('sonnet', `${REPLY_LABEL}\n\n${batch.map((x, k) => `[${k + 1}] 댓글: ${x.comment.slice(0, 200).replace(/\s+/g, ' ')}\n답글: ${x.body.slice(0, 300).replace(/\s+/g, ' ')}`).join('\n')}`)
    const lab = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1))
    batch.forEach((x, k) => (x.type = lab[String(k + 1)]))
  } catch (e) { console.error(`labelling failed for replies ${i + 1}-${i + batch.length}`) }
}
const outR = rc.filter((r) => r.type).sort((a, b) => b.likes - a.likes).map(({ thread, comment, body, likes, type, src }) => ({ thread, comment, body, likes, type, src }))

// --- posts: Korean, about AI, at least as liked as the account's median (search results: 100+), not held out ---
const byAcct = {}
for (const p of posts.filter((p) => !p.search)) (byAcct[p.acct] ??= new Map()).set(p.code, p.likes)
const med = (m) => { const a = [...(m?.values() ?? [])].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null }
const seenP = new Set()
const pc = posts
  .map((p) => ({ ...p, raw: norm(p.text), text: clean(p.text), median: byAcct[p.acct]?.size >= 3 ? med(byAcct[p.acct]) : null }))
  .filter((p) => p.acct && !skip.has(p.acct) && !exThreads.has(p.code) && !exTexts.has(p.raw) && !exTexts.has(norm(p.text)))
  .filter((p) => [...p.text].length >= 20 && [...p.text].length <= 500 && hangulShare(p.text) > 0.5 && AI.test(p.text) && !POL.test(p.text))
  .filter((p) => (p.median == null ? p.likes >= 100 : p.likes >= p.median && p.likes >= 10))
  .filter((p) => !seenP.has(p.text) && seenP.add(p.text))
  .map((p) => ({ ...p, lift: p.median == null ? p.likes / 100 : p.likes / Math.max(1, p.median) }))
console.error(`posts: ${pc.length} of ${posts.length}`)
const ASK = (xs) => `Each numbered item is a Korean Threads post. Label each with one word:\n- relay: passes on news or a finding from somewhere else (a launch, a study, a number, what a company or person said or did)\n- explainer: explains a tool, a feature or how to do something\n- other: a self-introduction, what the writer made, tried or did themselves, a promotion of the writer's own course, service, channel or event, an ad, a giveaway, a personal story, a greeting, an opinion or reaction with no news\n\n${xs.map((p, i) => `[${i + 1}] ${p.text.replace(/\n+/g, ' / ')}`).join('\n')}\n\nAnswer with JSON only: {"1": "relay", "2": "other"}`
for (let i = 0; i < pc.length; i += 30) {
  const batch = pc.slice(i, i + 30)
  try { const r = await claude('sonnet', ASK(batch)); const j = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)); batch.forEach((p, k) => (p.kind = j[String(k + 1)])) } catch {}
}
// relay first, then explainer; within each, most liked (the lift over a median of 1 or 2 likes says little); at most 2
// per account
const rank = { relay: 0, explainer: 1 }
const per = {}
const outP = pc.filter((p) => p.kind in rank).sort((a, b) => rank[a.kind] - rank[b.kind] || b.likes - a.likes)
  .filter((p) => (per[p.acct] = (per[p.acct] ?? 0) + 1) <= 2)
  .map(({ text, likes, lift, kind }) => ({ text, likes, lift: Math.round(lift * 100) / 100, kind }))

const dir = join(homedir(), '.cache', 'community-humanizer')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'threads-ko-ai-recipe.replies.json'), JSON.stringify(outR, null, 1))
writeFileSync(join(dir, 'threads-ko-ai-recipe.posts.json'), JSON.stringify(outP, null, 1))
const count = (xs, k) => Object.entries(xs.reduce((m, x) => ((m[x[k]] = (m[x[k]] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')
console.log(`replies ${outR.length} (${count(outR, 'type')}); posts ${outP.length} (${count(outP, 'kind')})`)
