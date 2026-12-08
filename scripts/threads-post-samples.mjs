// Builds the post samples for Threads mode (post --to threads/ko-ai) from Threads posts already saved on this machine
// (no new reads, no ScrapeCreators credits): ScrapeCreators search results ({query, posts}) and account timelines
// ({handle, posts}), and Bright Data post lists ([{profile_name, post_content, number_of_likes}]). The 2026-12-08 review found the old samples were self-intros, a course
// promo and TV appearances, with no news relay at all; this keeps short relay and explainer posts by real Korean AI
// accounts. Real posts are never stored in this repo: the result goes to
// ~/.cache/community-humanizer/threads-ko-ai-relay.posts.json, and a machine that writes posts needs a copy of that file.
//   node scripts/threads-post-samples.mjs [--exclude <json with posts to leave out, e.g. a test's real side>] [--skip <accounts>] <files...>
// Keeps: Korean posts about AI of 30–300 characters (some accounts in the files also post about other things), liked at least as much as
// their account's median (timelines and Bright Data, where the account's other posts are in the files) and 10+ times, or
// 100+ times (search results), not by the --skip accounts, then asks
// Sonnet which are a relay (passes on news from elsewhere) or an explainer (explains a tool, a feature or how to do
// something); self-intros, what the writer made themselves, promos, ads and personal posts are dropped. At most 4 per
// account and 10 in all, posts of 200 characters or fewer first, then most liked against the account's median.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { claude } from '../skills/community-humanizer/lib/claude.mjs'

const args = process.argv.slice(2)
const exI = args.indexOf('--exclude')
const exclude = new Set()
if (exI >= 0) for (const x of JSON.parse(readFileSync(args[exI + 1], 'utf8'))) exclude.add(String(x.text ?? x.post_content ?? '').trim())
const files = args.filter((a, i) => ![exI, exI + 1].includes(i) || exI < 0).filter((a, i, xs) => a !== '--skip' && xs[i - 1] !== '--skip')
if (!files.length) { console.error('Usage: node scripts/threads-post-samples.mjs [--exclude <json>] [--skip <accounts>] <files...>'); process.exit(1) }
// --skip a,b,c: accounts to leave out, such as accounts that post AI-written content (their posts teach the AI voice back)
const skI = args.indexOf('--skip')
const AI_RUN = new Set(skI >= 0 ? args[skI + 1].split(',').map((s) => s.trim()).filter(Boolean) : [])
const AI = /AI|인공지능|LLM|GPT|지피티|챗GPT|클로드|Claude|클코|코덱스|Codex|제미나이|Gemini|그록|Grok|딥시크|OpenAI|오픈AI|앤트로픽|Anthropic|에이전트|바이브\s?코딩|프롬프트|커서|Cursor/i
const hangulShare = (s) => (s.match(/[가-힣]/g) ?? []).length / Math.max(1, s.replace(/\s/g, '').length)
const clean = (t) => String(t ?? '').replace(/https?:\/\/\S+/g, '').replace(/@[\w.]+/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()

const posts = []
for (const f of files) {
  const j = JSON.parse(readFileSync(f, 'utf8'))
  if (Array.isArray(j?.posts)) {
    for (const p of j.posts) if (!p.text_post_app_info?.is_reply) posts.push({ acct: p.user?.username ?? j.handle, likes: p.like_count ?? 0, text: p.caption?.text ?? '', search: !j.handle })
  } else if (Array.isArray(j)) {
    for (const p of j) if (p.post_content != null) posts.push({ acct: p.profile_name, likes: p.number_of_likes ?? 0, text: p.post_content, search: false })
  }
}
const byAcct = {}
for (const p of posts.filter((p) => !p.search)) (byAcct[p.acct] ??= []).push(p.likes)
const med = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)] ?? 0 }
const seen = new Set()
const cands = posts
  .map((p) => ({ ...p, raw: String(p.text).trim(), text: clean(p.text), median: p.search ? null : med(byAcct[p.acct]) }))
  .filter((p) => p.acct && !AI_RUN.has(p.acct) && !exclude.has(p.raw) && !exclude.has(p.text))
  .filter((p) => [...p.text].length >= 30 && [...p.text].length <= 300 && hangulShare(p.text) > 0.5 && AI.test(p.text))
  .filter((p) => (p.search ? p.likes >= 100 : p.likes >= p.median && p.likes >= 10))
  .filter((p) => !seen.has(p.text) && seen.add(p.text))
  .map((p) => ({ ...p, lift: p.search ? p.likes / 100 : p.likes / Math.max(1, p.median) }))
console.error(`${cands.length} candidates from ${posts.length} posts`)

const ASK = (xs) => `Each numbered item is a Korean Threads post. Label each with one word:\n- relay: passes on news or a finding from somewhere else (a launch, a study, a number, what a company or person said or did)\n- explainer: explains a tool, a feature or how to do something\n- other: a self-introduction, what the writer made, tried or did themselves, a promotion of the writer's own course, service, channel or event, an ad, a giveaway, a personal story, a greeting, an opinion or reaction with no news\n\n${xs.map((p, i) => `[${i + 1}] ${p.text.replace(/\n+/g, ' / ')}`).join('\n')}\n\nAnswer with JSON only: {"1": "relay", "2": "other"}`
for (let i = 0; i < cands.length; i += 30) {
  const batch = cands.slice(i, i + 30)
  try { const r = await claude('sonnet', ASK(batch)); const j = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)); batch.forEach((p, k) => (p.kind = j[String(k + 1)])) } catch {}
}
const per = {}
const keep = cands.filter((p) => p.kind === 'relay' || p.kind === 'explainer').sort((a, b) => ([...a.text].length > 200) - ([...b.text].length > 200) || b.lift - a.lift).filter((p) => (per[p.acct] = (per[p.acct] ?? 0) + 1) <= 4).slice(0, 10)
const dir = join(homedir(), '.cache', 'community-humanizer')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'threads-ko-ai-relay.posts.json'), JSON.stringify(keep.map((p) => p.text), null, 1))
console.log(`Kept ${keep.length}: ${keep.filter((p) => p.kind === 'relay').length} relay, ${keep.filter((p) => p.kind === 'explainer').length} explainer, ${new Set(keep.map((p) => p.acct)).size} accounts, median ${med(keep.map((p) => [...p.text].length))} characters`)
for (const p of keep) console.log(`--- ${p.kind}, ${p.likes} likes${p.median != null ? ` (median ${p.median})` : ''}\n${p.text}`)
