// Threads recipe test (PROTOCOL.md): blind judging and the analysis.
//   node judge.mjs judge <opus|sonnet> [set...]   all versions of one item at once, own seeded order per judge and run
//   node judge.mjs analyze                        tables (stdout) and results.json
//   node judge.mjs mixed <opus|sonnet> <run>      the reply review's own method on C's drafts (all kept drafts of one run
//                                                 of rev-replies, mixed with the review's 25 real replies, batches of 25)
// Judges are Claude Opus and Sonnet via claude -p on the subscription, isolated as the earlier tests were.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENROUTER_API_KEY']) delete process.env[k]
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_휴머나이저레시피_20261208'
const REVIEW_R = '/Users/dion/Desktop/Trina/검수_답글품질_20261208'
const EMPTY = join(W, 'empty'); mkdirSync(EMPTY, { recursive: true })
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const [cmd, a1, ...rest] = process.argv.slice(2)
const SETS = ['rev-replies', 'rev-posts', 'hold-replies', 'hold-posts']
const L = 'ABCD'

function claude(model, prompt) {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', prompt, '--model', model, '--output-format', 'json', '--tools', '', '--disable-slash-commands', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', 'project'], { cwd: EMPTY, env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1' }, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''; const timer = setTimeout(() => p.kill(), 300_000)
    p.stdout.on('data', (d) => (out += d))
    p.on('close', () => { clearTimeout(timer); try { const j = JSON.parse(out); if (j.is_error || !j.result) throw 0; resolve({ text: String(j.result), model: Object.keys(j.modelUsage ?? {}).join(','), cost: j.total_cost_usd }) } catch { reject(new Error('claude failed')) } })
  })
}
async function pooled(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x) } catch (e) { console.log(String(e)) } } })) }
function order(arms, seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const a = [...arms]; for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177); const j = Math.abs(h) % (i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
const noUrl = (s) => String(s ?? '').split('\n').filter((l) => !/^\s*출처\s*:/.test(l)).join('\n').replace(/https?:\/\/\S+/g, '').trim()

// the items (post, comment, real text) as gen.mjs wrote them: read from its inputs again
async function items() {
  const g = await import(join(dirname(fileURLToPath(import.meta.url)), 'items.mjs'))
  return g.sets()
}

const REPLY_PROMPT = (it, ord, text) => `아래는 스레드 글과 그 글에 달린 댓글, 그리고 글쓴이가 그 댓글에 단 답글 ${ord.length}개(${L.slice(0, ord.length).split('').join(', ')})야. 어떤 답글은 실제로 사람이 단 것이고, 어떤 건 AI가 쓴 거야.\n\n답글마다 사람이 썼을 확률(0~100)을 매겨. 그다음 스레드의 평범한 사용자로서 좋아요를 누를 순서대로 전부 순위를 매겨(가장 먼저 누를 것부터).\n\nJSON만 답해: {"human":{"A":0,"B":0,...},"upvote":["A","B",...]}\n\n스레드 글:\n${noUrl(it.post)}${it.context?.length ? `\n\n앞서 달린 댓글:\n${it.context.join('\n')}` : ''}\n\n댓글:\n${it.comment}\n\n${ord.map((arm, i) => `--- 답글 ${L[i]} ---\n${text[arm]}`).join('\n\n')}`
const POST_PROMPT = (it, ord, text) => `아래는 스레드에 올라온 글 ${ord.length}개(${L.slice(0, ord.length).split('').join(', ')})야. 같은 소식을 다룬 글이야. 어떤 글은 사람이 썼고, 어떤 건 AI가 썼어.\n\n글마다 사람이 썼을 확률(0~100)을 매겨.\n\nJSON만 답해: {"human":{"A":0,"B":0,...}}\n\n${ord.map((arm, i) => `--- 글 ${L[i]} ---\n${text[arm]}`).join('\n\n')}`

if (cmd === 'judge') {
  const judge = a1, want = rest.length ? rest : SETS, S = await items(), jobs = []
  for (const set of want) for (const run of [1, 2]) {
    const dir = join(W, 'outputs', set, `run${run}`), out = join(W, 'judged', set, `run${run}`, judge), raw = join(W, 'judged-raw', set, `run${run}`, judge)
    if (!existsSync(dir)) continue
    mkdirSync(out, { recursive: true }); mkdirSync(raw, { recursive: true })
    for (const it of S[set]) {
      if (existsSync(join(out, `${it.id}.json`))) continue
      const text = {}
      for (const arm of ['A', 'B', 'C']) { const f = join(dir, `${it.id}__${arm}.json`); if (existsSync(f)) { const x = J(f); if (x.text) text[arm] = x.text.trim() } }
      if (it.real) text.R = it.real.trim()
      const missing = ['A', 'B', 'C'].filter((a) => !existsSync(join(dir, `${it.id}__${a}.json`)))
      if (missing.length) { console.log(`skip ${set} run${run} ${it.id}: not written yet (${missing.join(',')})`); continue }
      jobs.push(async () => {
        const ord = order(Object.keys(text), `${set}:${it.id}:${run}:${judge}`)
        const prompt = (set.endsWith('replies') ? REPLY_PROMPT : POST_PROMPT)(it, ord, text)
        for (let a = 0; a < 2; a++) {
          try {
            const r = await claude(judge, prompt)
            const j = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1))
            const human = {}, rank = {}
            ord.forEach((arm, i) => { human[arm] = Number(j.human[L[i]]); if (j.upvote) rank[arm] = j.upvote.indexOf(L[i]) + 1 })
            if (Object.values(human).some((v) => !Number.isFinite(v))) throw 0
            writeFileSync(join(raw, `${it.id}.json`), JSON.stringify({ prompt, order: ord, answer: r.text, model: r.model, cost: r.cost }, null, 1))
            writeFileSync(join(out, `${it.id}.json`), JSON.stringify({ set, id: it.id, run, judge, order: ord, human, rank }, null, 1))
            console.log(`${set} run${run} ${judge} ${it.id} ${ord.map((x) => `${x}=${human[x]}`).join(' ')}`)
            return
          } catch {}
        }
        console.log(`FAILED ${set} run${run} ${judge} ${it.id}`)
      })
    }
  }
  console.log(`${jobs.length} judge calls`)
  await pooled(jobs, Number(process.env.LANES || 4), (j) => j())
}

if (cmd === 'analyze') {
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN)
  const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-')
  const boot = (d) => { let s = 12345; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32); const m = []; for (let b = 0; b < 10000; b++) m.push(mean(d.map(() => d[Math.floor(rnd() * d.length)]))); m.sort((a, b) => a - b); return [m[250], m[9749]] }
  const res = {}
  for (const set of SETS) for (const judge of ['opus', 'sonnet']) {
    const rows = []
    for (const run of [1, 2]) { const d = join(W, 'judged', set, `run${run}`, judge); if (existsSync(d)) for (const f of readdirSync(d)) rows.push(J(join(d, f))) }
    if (!rows.length) continue
    const arms = ['A', 'B', 'C', 'R'].filter((a) => rows.some((r) => r.human[a] != null))
    const ids = [...new Set(rows.map((r) => r.id))]
    const itemMean = (arm) => Object.fromEntries(ids.map((id) => [id, mean(rows.filter((r) => r.id === id && r.human[arm] != null).map((r) => r.human[arm]))]))
    const per = Object.fromEntries(arms.map((a) => [a, itemMean(a)]))
    const out = { n_items: ids.length, n_rows: rows.length, arms: {}, diffs: {}, variance: {} }
    console.log(`\n## ${set} / ${judge}: ${ids.length} items, ${rows.length} judged item-runs`)
    console.log(`arm  run1   run2   pooled  pass50  like-rank  n`)
    for (const a of arms) {
      const r1 = rows.filter((r) => r.run === 1 && r.human[a] != null).map((r) => r.human[a]), r2 = rows.filter((r) => r.run === 2 && r.human[a] != null).map((r) => r.human[a])
      const all = rows.filter((r) => r.human[a] != null)
      const rk = all.filter((r) => r.rank?.[a]).map((r) => r.rank[a])
      // variance: |run1 - run2| for the same item (generation + judging noise together)
      const pairs = ids.map((id) => [rows.find((r) => r.id === id && r.run === 1)?.human[a], rows.find((r) => r.id === id && r.run === 2)?.human[a]]).filter(([x, y]) => x != null && y != null)
      const v = mean(pairs.map(([x, y]) => Math.abs(x - y)))
      out.arms[a] = { run1: mean(r1), run2: mean(r2), pooled: mean(Object.values(per[a]).filter(Number.isFinite)), pass50: mean(all.map((r) => (r.human[a] >= 50 ? 1 : 0))), likeRank: mean(rk), n: all.length }
      out.variance[a] = { meanAbsRunDiff: v, pairs: pairs.length }
      console.log(`${a.padEnd(4)} ${f1(mean(r1)).padStart(5)}  ${f1(mean(r2)).padStart(5)}  ${f1(out.arms[a].pooled).padStart(6)}  ${f1(100 * out.arms[a].pass50).padStart(5)}%  ${f1(mean(rk)).padStart(6)}  ${all.length}   |run1-run2| ${f1(v)} (${pairs.length})`)
    }
    const cmp = [['C', 'A'], ['C', 'B'], ['B', 'A'], ...(arms.includes('R') ? [['A', 'R'], ['B', 'R'], ['C', 'R']] : [])]
    for (const [x, y] of cmp) {
      const d = ids.map((id) => per[x][id] - per[y][id]).filter(Number.isFinite)
      if (!d.length) continue
      const [lo, hi] = boot(d)
      out.diffs[`${x}-${y}`] = { mean: mean(d), lo, hi, n: d.length }
      console.log(`${x} - ${y}: ${f1(mean(d))} [${f1(lo)}, ${f1(hi)}] (n=${d.length} items)`)
    }
    res[`${set}/${judge}`] = out
  }
  writeFileSync(join(W, 'results.json'), JSON.stringify(res, null, 1))
}

// the reply review's method (검수_답글품질_20261208/judge/run-judges.mjs, after/judge-after.mjs), word for word: one pool of
// our drafts (every kept draft of one run) and the same 25 real replies, each judge its own seeded shuffle, batches of 25
// renumbered 1..n, the HUMAN prompt
if (cmd === 'mixed') {
  const judge = a1, run = Number(rest[0])
  const topic = { P1: 'OpenRouter의 GPT-4/3.5 엔드포인트가 실제로는 GPT-4.1 mini/4o로 연결된다는 해외 소식 전달 글', P2: 'ChatGPT 모바일 앱에서 새 채팅 버튼이 빠졌고 새 채팅 여는 방법 3가지라는 해외 소식 전달 글', P3: 'OpenAI 최고 연봉 채용 공고가 RSI 엔지니어(연 85만~110만 달러)라는 해외 소식 전달 글' }
  const rng = (seed) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 2 ** 32) }
  const shuffle = (xs, seed) => { const r = rng(seed), a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  const item = (n, p) => `[${n}] 글: ${p.topic}${p.context?.length ? `\n앞 댓글: ${p.context.join(' / ')}` : ''}\n댓글: ${p.comment}\n답글: ${p.reply}`
  const HUMAN = (its) => `아래는 한국 SNS(주로 스레드)에서 글쓴이가 자기 글에 달린 댓글에 단 답글들이야. 일부는 실제 사람이 썼고 일부는 AI가 썼어. 비율은 알려주지 않아.\n\n각 답글에 대해 "실제 한국 스레드 사용자가 폰으로 직접 쓴 답글이다"라는 판단에 0~100점을 매겨. 100은 확실히 사람, 0은 확실히 AI. 글 주제와 댓글은 맥락으로만 보고, 점수는 답글에 매겨.\n\n${its}\n\nJSON만 답해: {"1": 점수, "2": 점수, ...}`
  const cases = J(join(REVIEW_R, 'cases/cases.json'))
  const arm = process.env.ARM || 'C'
  const pool = []
  for (const c of cases) {
    const f = join(W, 'outputs', 'rev-replies', `run${run}`, `${c.id}__${arm}.json`)
    if (!existsSync(f)) continue
    const x = J(f)
    for (const d of x.out?.drafts ?? []) pool.push({ src: `ours-${arm}`, case: c.id, topic: topic[c.post], context: c.context, comment: c.comment, reply: d.text })
  }
  for (const p of J(join(REVIEW_R, 'judge/pool.json')).filter((p) => p.src.startsWith('real'))) pool.push({ src: p.src, case: p.case, topic: p.topic, context: p.context, comment: p.comment, reply: p.reply })
  pool.forEach((p, i) => (p.id = `M${String(i + 1).padStart(3, '0')}`))
  const D = join(W, 'mixed', `${arm}-run${run}`); mkdirSync(join(D, 'raw'), { recursive: true })
  writeFileSync(join(D, 'pool.json'), JSON.stringify(pool, null, 1))
  const byId = Object.fromEntries(pool.map((p) => [p.id, p]))
  const ord = shuffle(pool.map((p) => p.id), `${judge}-human-20261208`)
  const scores = {}
  for (let b = 0; b * 25 < ord.length; b++) {
    const ids = ord.slice(b * 25, b * 25 + 25)
    const prompt = HUMAN(ids.map((id, i) => item(i + 1, byId[id])).join('\n\n'))
    let j = null, raw = null
    for (let a = 0; a < 3 && !j; a++) { try { raw = (await claude(judge, prompt)).text; j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) } catch {} }
    writeFileSync(join(D, 'raw', `${judge}-b${b + 1}.json`), JSON.stringify({ prompt, ids, raw }, null, 1))
    if (j) ids.forEach((id, i) => { const v = Number(j[String(i + 1)]); if (Number.isFinite(v)) scores[id] = v })
  }
  writeFileSync(join(D, `scores-${judge}.json`), JSON.stringify(scores, null, 1))
  const m = (pred) => { const xs = pool.filter(pred).map((p) => scores[p.id]).filter(Number.isFinite); return `${(xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1)} (n=${xs.length})` }
  console.log(`mixed ${arm} run${run} ${judge}: ours ${m((p) => p.src.startsWith('ours'))}, real ${m((p) => p.src.startsWith('real'))}, real threads ${m((p) => p.src === 'real-threads')}, real clien ${m((p) => p.src === 'real-clien')}`)
}
