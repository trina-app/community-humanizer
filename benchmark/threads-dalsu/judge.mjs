// Character card test (PROTOCOL.md): blind judging per item and the analysis.
//   node judge.mjs judge <opus|sonnet> [set...]   all versions of one item at once, own seeded order per judge and run
//   node judge.mjs analyze                        tables (stdout) and results.json
// Judges are Claude Opus and Sonnet via claude -p on the subscription, isolated (no tools, MCP, CLAUDE.md). The prompts
// are the ones of benchmark/threads/judge.mjs, word for word.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENROUTER_API_KEY']) delete process.env[k]
const HERE = dirname(fileURLToPath(import.meta.url))
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_캐릭터카드_20261208'
process.env.WORK = W
const EMPTY = join(W, 'empty'); mkdirSync(EMPTY, { recursive: true })
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const [cmd, a1, ...rest] = process.argv.slice(2)
const SETS = ['rev-replies', 'rev-posts', 'hold-replies', 'hold-posts']
const ARMS = ['A', 'C', 'D']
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
const items = async () => (await import(join(HERE, '..', 'threads', 'items.mjs'))).sets()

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
      const missing = ARMS.filter((a) => !existsSync(join(dir, `${it.id}__${a}.json`)))
      if (missing.length) { console.log(`skip ${set} run${run} ${it.id}: not written yet (${missing.join(',')})`); continue }
      const text = {}
      for (const arm of ARMS) { const x = J(join(dir, `${it.id}__${arm}.json`)); if (x.text) text[arm] = x.text.trim() }
      if (it.real) text.R = it.real.trim()
      if (Object.keys(text).length < 2) continue
      jobs.push(async () => {
        const ord = order(Object.keys(text), `${set}:${it.id}:${run}:${judge}:dalsu`)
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
  await pooled(jobs, Number(process.env.LANES || 3), (j) => j())
}

if (cmd === 'analyze') {
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN)
  const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-')
  // bootstrap over items (10,000 resamples), percentile 95% interval
  const boot = (d) => { let s = 12345; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32); const m = []; for (let b = 0; b < 10000; b++) m.push(mean(d.map(() => d[Math.floor(rnd() * d.length)]))); m.sort((a, b) => a - b); return [m[250], m[9749]] }
  const rowsOf = (sets, judge) => { const rows = []; for (const set of sets) for (const run of [1, 2]) { const d = join(W, 'judged', set, `run${run}`, judge); if (existsSync(d)) for (const f of readdirSync(d)) rows.push({ ...J(join(d, f)), key: `${set}:${f.replace('.json', '')}` }) } return rows }
  // per item, the mean over runs (an item whose arm gave nothing in a run is averaged over the runs it has)
  const block = (name, sets, judge) => {
    const rows = rowsOf(sets, judge)
    if (!rows.length) return null
    const arms = ['A', 'C', 'D', 'R'].filter((a) => rows.some((r) => r.human[a] != null))
    const keys = [...new Set(rows.map((r) => r.key))]
    const per = Object.fromEntries(arms.map((a) => [a, Object.fromEntries(keys.map((k) => [k, mean(rows.filter((r) => r.key === k && r.human[a] != null).map((r) => r.human[a]))]))]))
    const out = { n_items: keys.length, n_rows: rows.length, arms: {}, diffs: {}, variance: {} }
    console.log(`\n## ${name} / ${judge}: ${keys.length} items, ${rows.length} judged item-runs`)
    for (const a of arms) {
      const xs = Object.values(per[a]).filter(Number.isFinite)
      const [lo, hi] = boot(xs)
      const r1 = rows.filter((r) => r.run === 1 && r.human[a] != null).map((r) => r.human[a]), r2 = rows.filter((r) => r.run === 2 && r.human[a] != null).map((r) => r.human[a])
      const pairs = keys.map((k) => [rows.find((r) => r.key === k && r.run === 1)?.human[a], rows.find((r) => r.key === k && r.run === 2)?.human[a]]).filter(([x, y]) => x != null && y != null)
      const rk = rows.filter((r) => r.rank?.[a]).map((r) => r.rank[a])
      out.arms[a] = { mean: mean(xs), lo, hi, n: xs.length, run1: mean(r1), run2: mean(r2), likeRank: mean(rk) }
      out.variance[a] = { meanAbsRunDiff: mean(pairs.map(([x, y]) => Math.abs(x - y))), pairs: pairs.length }
      console.log(`${a}  ${f1(mean(xs))} [${f1(lo)}, ${f1(hi)}]  n=${xs.length}  run1 ${f1(mean(r1))} run2 ${f1(mean(r2))}  like-rank ${f1(mean(rk))}  |run1-run2| ${f1(out.variance[a].meanAbsRunDiff)}`)
    }
    for (const [x, y] of [['D', 'A'], ['D', 'C'], ['C', 'A'], ...(arms.includes('R') ? [['A', 'R'], ['C', 'R'], ['D', 'R']] : [])]) {
      const d = keys.map((k) => per[x][k] - per[y][k]).filter(Number.isFinite)
      if (!d.length) continue
      const [lo, hi] = boot(d)
      out.diffs[`${x}-${y}`] = { mean: mean(d), lo, hi, n: d.length }
      console.log(`${x} - ${y}: ${f1(mean(d))} [${f1(lo)}, ${f1(hi)}] (n=${d.length} items)`)
    }
    return out
  }
  const res = {}
  for (const judge of ['opus', 'sonnet']) {
    for (const set of SETS) { const b = block(set, [set], judge); if (b) res[`${set}/${judge}`] = b }
    for (const [name, sets] of [['all-replies', ['rev-replies', 'hold-replies']], ['all-posts', ['rev-posts', 'hold-posts']]]) { const b = block(name, sets, judge); if (b) res[`${name}/${judge}`] = b }
  }
  // the pre-registered rule (PROTOCOL.md)
  const g = (k, d) => res[k]?.diffs[d]
  const posts = ['opus', 'sonnet'].every((j) => ['D-A', 'D-C'].every((d) => g(`all-posts/${j}`, d)?.lo > 0))
  const replies = ['opus', 'sonnet'].every((j) => ['D-A', 'D-C'].every((d) => g(`all-replies/${j}`, d)?.lo > -10))
  res.rule = { posts_beat: posts, replies_not_worse: replies }
  console.log(`\nRule: posts D beats A and C on both judges (lower bound > 0): ${posts}; replies D not worse than A and C (lower bound > -10): ${replies}`)
  writeFileSync(join(W, 'results.json'), JSON.stringify(res, null, 1))
}
