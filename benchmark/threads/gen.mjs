// Threads recipe test (PROTOCOL.md): writes A, B and C for every item of the four sets, twice.
//   node gen.mjs notes          title + notes for the held-out real posts (Sonnet, the post test's gist prompt, Threads)
//   node gen.mjs intents        the comment intent of the held-out real replies (Haiku, THREAD_INTENT), shared by A and C
//   node gen.mjs run <run> [set...]   sets: rev-replies rev-posts hold-replies hold-posts
// A = the Threads mode before this change (commit bbf52bb, card relay-eum), run from an exported copy (SNAP_A).
// B = the measured Clien prompts as they are: replyPrompt('ko') + replyPick (Opus drafts, Haiku pick, 모두의공원 typed
//     comments, park type rates) and postPrompt('ko') (MESSY) with six 모두의공원 posts.
// C = this branch's Threads mode with the default card (recipe).
// Subscription only: API-key variables are removed. No ScrapeCreators calls (every Threads sample is read from the cache).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'OPENROUTER_API_KEY', 'SCRAPECREATORS_API_KEY']) delete process.env[k]

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_휴머나이저레시피_20261208'
const SNAP_A = process.env.SNAP_A || join(W, 'snapshot-A')
const CLIEN = process.env.CLIEN || '/Users/dion/.trina/know-raw/korean-voice-test'
const CLIEN_POSTS = process.env.CLIEN_POSTS || '/Users/dion/.trina/know-raw/post-voice-test/corpus.json'
const { claude, block, rng } = await import(join(REPO, 'skills/community-humanizer/lib/claude.mjs'))
const P = await import(join(REPO, 'skills/community-humanizer/lib/prompts.mjs'))
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const [cmd, ...rest] = process.argv.slice(2)

// --- the four sets: items.mjs ---
const { sets } = await import(join(HERE, 'items.mjs'))

function run(cmdline, input) {
  return new Promise((resolve) => {
    const p = spawn('node', cmdline, { cwd: W, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    const timer = setTimeout(() => p.kill(), 15 * 60_000)
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }) })
  })
}
async function pooled(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x) } catch (e) { console.log(String(e)) } } })) }
const jsonIn = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))

// --- A and C: the CLI itself -------------------------------------------------------------------------------------------
const VOICE = { A: join(SNAP_A, 'skills/community-humanizer/bin/voice.mjs'), C: join(REPO, 'skills/community-humanizer/bin/voice.mjs') }
async function cliReply(arm, it, dir) {
  const f = join(dir, `${it.id}__${arm}.input.json`)
  writeFileSync(f, JSON.stringify({ post: it.post, source_text: it.source_text, comment: it.comment, context: it.context, intent: it.intent }))
  const h = await run([VOICE[arm], 'thread-reply', '--input', f, '--json'])
  if (h.code !== 0) return { text: null, error: h.err.trim().split('\n').pop() }
  const o = jsonIn(h.out)
  return { text: o.drafts?.[0]?.text ?? null, out: o }
}
async function cliPost(arm, it) {
  const h = await run([VOICE[arm], 'post', '--to', 'threads/ko-ai', '--title', it.title, '--notes', it.notes, '--json'])
  if (h.code !== 0) return { text: null, error: h.err.trim().split('\n').pop() }
  const o = jsonIn(h.out)
  const d = o.drafts?.[0]
  return { text: d ? (d.parts ?? [d.text]).join('\n\n') : null, out: o }
}

// --- B: the measured Clien prompts, unchanged ------------------------------------------------------------------------
// 모두의공원 comments from the Clien test's working folder: non-test, non-political threads, labelled (ko.ts pool)
const POL = /국힘|민주당|이재명|잼통|윤석열|윤두창|대통령|정부|탄핵|정치|선거|국회|검찰|조희대|보수|진보|좌파|우파|한동훈|조국|여당|야당|정권|지지율|민생지원금|리박|일베|호남|영남|지역화폐|전국민/
function clienPool() {
  const posts = J(join(CLIEN, 'posts.json')), cands = J(join(CLIEN, 'cands.json')), types = J(join(CLIEN, 'types.json'))
  const testIds = new Set(posts.map((p) => p.id)), pool = []
  for (const f of readdirSync(join(CLIEN, 'raw'))) {
    const [board, id] = f.replace('.json', '').split('-')
    if (board !== 'park') continue
    const title = cands.find((c) => c.board === board && c.id === id)?.title ?? ''
    if (testIds.has(id) || POL.test(title)) continue
    for (const c of J(join(CLIEN, 'raw', f)).comments) if (!c.reply && !c.op && c.body.length >= 2 && c.likes >= 1 && !POL.test(c.body)) pool.push({ thread: id, likes: c.likes, body: c.body, type: types[`${id}:${c.body.slice(0, 40)}`] })
  }
  return pool.filter((c) => c.type)
}
let CP
const parkRates = J(join(REPO, 'communities/clien/park.json')).comments.types
async function bReply(it) {
  CP ??= clienPool()
  const defs = P.types('ko', null)
  const typed = (t) => CP.filter((c) => c.type === t).sort((a, b) => b.likes - a.likes).slice(0, 6).map((c) => c.body.slice(0, 400))
  const r = rng(it.id), kinds = [], left = new Map(Object.entries(parkRates).filter(([t, v]) => defs[t] && v > 0 && typed(t).length >= 2))
  while (kinds.length < 3 && left.size) { let x = r() * [...left.values()].reduce((a, b) => a + b, 0); for (const [t, v] of left) { x -= v; if (x <= 0) { kinds.push(t); left.delete(t); break } } }
  // the Threads post is the 글; the comment being answered goes under it, as the only input change
  const [first, ...more] = it.post.split('\n')
  const p = { boardName: '모두의공원', title: first.trim(), body: `${more.join('\n').trim()}\n\n---\n이 글에 달린 댓글:\n${[...(it.context ?? []), it.comment].join('\n')}` }
  const drafts = await Promise.all(kinds.map((t) => claude('opus', P.replyPrompt('ko', p, t, typed(t), null, block, null))))
  const pick = await claude('haiku', P.replyPick('ko', p, drafts, block))
  const k = Math.min(drafts.length, Math.max(1, parseInt(pick.match(/\d+/)?.[0] ?? '1'))) - 1
  return { text: drafts[k], out: { kinds, drafts, pick: k } }
}
function clienPosts() {
  const titles = new Set()
  return J(CLIEN_POSTS).filter((c) => c.lang === 'ko' && c.group === 'park' && !POL.test(`${c.title}\n${c.body}`) && !titles.has(c.title) && titles.add(c.title)).slice(0, 40).sort((a, b) => (a.title < b.title ? -1 : 1)).slice(0, 6).map((c) => c.body.slice(0, 900))
}
async function bPost(it) {
  const text = await claude('opus', P.postPrompt('ko', '클리앙 모두의공원', it.title, it.notes, clienPosts(), block))
  return { text, out: null }
}

// --- commands --------------------------------------------------------------------------------------------------------
if (cmd === 'notes') {
  const hp = J(join(W, 'data/holdout-posts.json')), out = {}
  await pooled(hp, 3, async (x) => {
    const a = await claude('sonnet', `스레드 글이야.\n\n${x.text}\n\n글쓴이가 이 글을 쓰기 전에 가지고 있었을 메모를 써 줘. 소식을 한 줄로 줄인 "소식 한 줄"과, 원문에서 가져온 사실·숫자·인용을 짧은 줄 2~5개로. 숫자, 제품, 이름 같은 구체적인 사실은 남기고, 글의 문장은 베끼지 마. 글쓴이의 감상이나 해석은 빼. JSON만 답해: {"title": "...", "notes": "- ...\\n- ..."}`)
    out[x.id] = jsonIn(a)
  })
  writeFileSync(join(W, 'data/holdout-notes.json'), JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out, null, 1))
}
if (cmd === 'intents') {
  const hr = J(join(W, 'data/holdout-replies.json')), out = {}
  await pooled(hr, 4, async (x) => {
    const a = await claude('haiku', P.THREAD_INTENT({ comment: x.comment }))
    out[x.id] = P.THREAD_INTENTS.find((k) => new RegExp(`^\\W*${k}\\b`, 'i').test(a)) ?? 'other'
  })
  writeFileSync(join(W, 'data/holdout-intents.json'), JSON.stringify(out, null, 1))
  console.log(out)
}
if (cmd === 'run') {
  const runNo = rest[0], want = rest.slice(1)
  const S = sets(), jobs = []
  for (const [name, items] of Object.entries(S)) {
    if (want.length && !want.includes(name)) continue
    const dir = join(W, 'outputs', name, `run${runNo}`)
    mkdirSync(dir, { recursive: true })
    for (const it of items) for (const arm of ['A', 'B', 'C']) {
      const f = join(dir, `${it.id}__${arm}.json`)
      if (existsSync(f)) continue
      jobs.push(async () => {
        const t0 = Date.now()
        const isPost = name.endsWith('posts')
        const r = arm === 'B' ? await (isPost ? bPost(it) : bReply(it)) : await (isPost ? cliPost(arm, it) : cliReply(arm, it, dir))
        writeFileSync(f, JSON.stringify({ set: name, id: it.id, arm, run: Number(runNo), secs: Math.round((Date.now() - t0) / 1000), ...r }, null, 1))
        console.log(`${name} run${runNo} ${it.id} ${arm} ${Math.round((Date.now() - t0) / 1000)}s ${r.text ? [...r.text].length + 'ch' : `NONE ${r.error ?? ''}`}`)
      })
    }
  }
  console.log(`${jobs.length} jobs`)
  await pooled(jobs, Number(process.env.LANES || 5), (j) => j())
}
