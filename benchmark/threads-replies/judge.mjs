// Reply-mode test (PROTOCOL-before-run.md): blind judging per item and the analysis.
//   node judge.mjs judge <opus|sonnet>    O, N and R of one item at once, own seeded order per judge and run
//   node judge.mjs analyze                tables (stdout) and results.json
// The reply prompt is the one of the character-card test (benchmark/threads-dalsu/judge.mjs), word for word.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENROUTER_API_KEY']) delete process.env[k]
const W = '/Users/dion/Desktop/Trina/검수_답글샘플_20261208'
const EMPTY = join(W, 'empty'); mkdirSync(EMPTY, { recursive: true })
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const [cmd, a1] = process.argv.slice(2)
const ARMS = ['O', 'N']
const L = 'ABCD'
const items = J(join(W, 'data/holdout.json'))
function claude(model, prompt) {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', prompt, '--model', model, '--output-format', 'json', '--tools', '', '--disable-slash-commands', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', 'project'], { cwd: EMPTY, env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1' }, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''; const timer = setTimeout(() => p.kill(), 300_000)
    p.stdout.on('data', (d) => (out += d))
    p.on('close', () => { clearTimeout(timer); try { const j = JSON.parse(out); if (j.is_error || !j.result) throw 0; resolve({ text: String(j.result), model: Object.keys(j.modelUsage ?? {}).join(','), cost: j.total_cost_usd }) } catch { reject(new Error('claude failed')) } })
  })
}
async function pooled(xs, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const x = xs[i++]; try { await fn(x) } catch (e) { console.log(String(e)) } } })) }
function order(arms, seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const a = [...arms]; for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177); const j = Math.abs(h) % (i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
const noUrl = (s) => String(s ?? '').split('\n').filter((l) => !/^\s*출처\s*:/.test(l)).join('\n').replace(/https?:\/\/\S+/g, '').trim()
const REPLY_PROMPT = (it, ord, text) => `아래는 스레드 글과 그 글에 달린 댓글, 그리고 글쓴이가 그 댓글에 단 답글 ${ord.length}개(${L.slice(0, ord.length).split('').join(', ')})야. 어떤 답글은 실제로 사람이 단 것이고, 어떤 건 AI가 쓴 거야.\n\n답글마다 사람이 썼을 확률(0~100)을 매겨. 그다음 스레드의 평범한 사용자로서 좋아요를 누를 순서대로 전부 순위를 매겨(가장 먼저 누를 것부터).\n\nJSON만 답해: {"human":{"A":0,"B":0,...},"upvote":["A","B",...]}\n\n스레드 글:\n${noUrl(it.post)}${it.context?.length ? `\n\n앞서 달린 댓글:\n${it.context.join('\n')}` : ''}\n\n댓글:\n${it.comment}\n\n${ord.map((arm, i) => `--- 답글 ${L[i]} ---\n${text[arm]}`).join('\n\n')}`

if (cmd === 'judge') {
  const judge = a1, jobs = []
  for (const run of [1, 2]) {
    const dir = join(W, 'outputs', `run${run}`), out = join(W, 'judged', `run${run}`, judge), raw = join(W, 'judged-raw', `run${run}`, judge)
    if (!existsSync(dir)) continue
    mkdirSync(out, { recursive: true }); mkdirSync(raw, { recursive: true })
    for (const it of items) {
      if (existsSync(join(out, `${it.id}.json`))) continue
      const missing = ARMS.filter((a) => !existsSync(join(dir, `${it.id}__${a}.json`)))
      if (missing.length) { console.log(`skip run${run} ${it.id}: not written yet (${missing.join(',')})`); continue }
      const text = {}
      for (const arm of ARMS) { const x = J(join(dir, `${it.id}__${arm}.json`)); if (x.text) text[arm] = x.text.trim() }
      text.R = it.real.trim()
      if (Object.keys(text).length < 2) continue
      jobs.push(async () => {
        const ord = order(Object.keys(text), `${it.id}:${run}:${judge}:replies`)
        const prompt = REPLY_PROMPT(it, ord, text)
        for (let a = 0; a < 2; a++) {
          try {
            const r = await claude(judge, prompt)
            const j = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1))
            const human = {}, rank = {}
            ord.forEach((arm, i) => { human[arm] = Number(j.human[L[i]]); if (j.upvote) rank[arm] = j.upvote.indexOf(L[i]) + 1 })
            if (Object.values(human).some((v) => !Number.isFinite(v))) throw 0
            writeFileSync(join(raw, `${it.id}.json`), JSON.stringify({ prompt, order: ord, answer: r.text, model: r.model, cost: r.cost }, null, 1))
            writeFileSync(join(out, `${it.id}.json`), JSON.stringify({ id: it.id, run, judge, order: ord, human, rank }, null, 1))
            console.log(`run${run} ${judge} ${it.id} ${ord.map((x) => `${x}=${human[x]}`).join(' ')}`)
            return
          } catch {}
        }
        console.log(`FAILED run${run} ${judge} ${it.id}`)
      })
    }
  }
  console.log(`${jobs.length} judge calls`)
  await pooled(jobs, Number(process.env.LANES || 3), (j) => j())
}

if (cmd === 'analyze') {
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN)
  const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-')
  const boot = (d) => { let s = 12345; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32); const m = []; for (let b = 0; b < 10000; b++) m.push(mean(d.map(() => d[Math.floor(rnd() * d.length)]))); m.sort((a, b) => a - b); return [m[250], m[9749]] }
  const res = {}
  for (const judge of ['opus', 'sonnet']) {
    const rows = []
    for (const run of [1, 2]) { const d = join(W, 'judged', `run${run}`, judge); if (existsSync(d)) for (const f of readdirSync(d)) rows.push(J(join(d, f))) }
    if (!rows.length) continue
    const keys = [...new Set(rows.map((r) => r.id))]
    const per = Object.fromEntries(['O', 'N', 'R'].map((a) => [a, Object.fromEntries(keys.map((k) => [k, mean(rows.filter((r) => r.id === k && r.human[a] != null).map((r) => r.human[a]))]))]))
    const out = { n_items: keys.length, n_rows: rows.length, arms: {}, diffs: {} }
    console.log(`\n## ${judge}: ${keys.length} items, ${rows.length} judged item-runs`)
    for (const a of ['O', 'N', 'R']) {
      const xs = Object.values(per[a]).filter(Number.isFinite)
      const [lo, hi] = boot(xs)
      const rk = rows.filter((r) => r.rank?.[a]).map((r) => r.rank[a])
      const pairs = keys.map((k) => [rows.find((r) => r.id === k && r.run === 1)?.human[a], rows.find((r) => r.id === k && r.run === 2)?.human[a]]).filter(([x, y]) => x != null && y != null)
      out.arms[a] = { mean: mean(xs), lo, hi, n: xs.length, reach60: xs.filter((x) => x >= 60).length, likeRank: mean(rk), runDiff: mean(pairs.map(([x, y]) => Math.abs(x - y))) }
      console.log(`${a}  ${f1(mean(xs))} [${f1(lo)}, ${f1(hi)}]  n=${xs.length}  >=60: ${out.arms[a].reach60}  like-rank ${f1(mean(rk))}  |run1-run2| ${f1(out.arms[a].runDiff)}`)
    }
    for (const [x, y] of [['N', 'O'], ['N', 'R'], ['O', 'R']]) {
      const d = keys.map((k) => per[x][k] - per[y][k]).filter(Number.isFinite)
      const [lo, hi] = boot(d)
      out.diffs[`${x}-${y}`] = { mean: mean(d), lo, hi, n: d.length }
      console.log(`${x} - ${y}: ${f1(mean(d))} [${f1(lo)}, ${f1(hi)}] (n=${d.length})`)
    }
    out.perItem = per
    res[judge] = out
  }
  // skips: items and runs where an arm handed out no reply
  const skips = {}
  for (const run of [1, 2]) for (const a of ARMS) for (const it of items) { const f = join(W, 'outputs', `run${run}`, `${it.id}__${a}.json`); if (existsSync(f) && !J(f).text) skips[a] = (skips[a] ?? 0) + 1 }
  res.skips = skips
  const rule1 = ['opus', 'sonnet'].every((j) => res[j]?.diffs['N-O']?.lo > 0)
  const rule2 = (skips.N ?? 0) <= 0.2 * items.length * 2
  res.rule = { n_beats_o_both_judges: rule1, n_skips_within_20pct: rule2 }
  console.log(`\nskips ${JSON.stringify(skips)}; rule 1 (N-O lower bound > 0 on both): ${rule1}; rule 2 (N skips <= 20%): ${rule2}`)
  writeFileSync(join(W, 'results.json'), JSON.stringify(res, null, 1))
}
