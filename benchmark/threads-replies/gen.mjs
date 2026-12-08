// Reply-mode test (PROTOCOL-before-run.md): writes O (old code snapshot) and N (new branch) replies for each held-out item.
//   node gen.mjs run <run>
// Subscription only: API-key variables removed. No ScrapeCreators credits: the key is a dummy, samples come from the cache.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'OPENROUTER_API_KEY']) delete process.env[k]
process.env.SCRAPECREATORS_API_KEY = 'disabled-for-benchmark'
delete process.env.COMMUNITY_HUMANIZER_PERSONA
const W = '/Users/dion/Desktop/Trina/검수_답글샘플_20261208'
export const ARMS = { O: join(W, 'snapshot-old/skills/community-humanizer/bin/voice.mjs'), N: '/Users/dion/treesoop/ch-replies/skills/community-humanizer/bin/voice.mjs' }
const items = JSON.parse(readFileSync(join(W, process.env.ITEMS || 'data/holdout.json'), 'utf8'))
const [cmd, runNo] = process.argv.slice(2)
const OUT = process.env.OUT || 'outputs'
function run(voice, args) {
  return new Promise((resolve) => {
    const p = spawn('node', [voice, ...args], { cwd: W, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    const timer = setTimeout(() => p.kill(), 15 * 60_000)
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }) })
  })
}
async function pooled(xs, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const x = xs[i++]; try { await fn(x) } catch (e) { console.log(String(e)) } } })) }
const jsonIn = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))
if (cmd === 'run') {
  const dir = join(W, OUT, `run${runNo}`); mkdirSync(dir, { recursive: true })
  const jobs = []
  for (const it of items) for (const arm of Object.keys(ARMS)) {
    const f = join(dir, `${it.id}__${arm}.json`)
    if (existsSync(f)) continue
    jobs.push(async () => {
      const t0 = Date.now(), inp = join(dir, `${it.id}__${arm}.input.json`)
      writeFileSync(inp, JSON.stringify({ post: it.post, source_text: '', comment: it.comment, context: [] }))
      const h = await run(ARMS[arm], ['thread-reply', '--input', inp, '--persona', 'dalsu', '--json'])
      let r
      if (h.code !== 0) r = { text: null, error: h.err.trim().split('\n').pop() }
      else { const o = jsonIn(h.out); r = { text: o.drafts?.[0]?.text ?? null, skip: o.skip ?? null, out: o } }
      writeFileSync(f, JSON.stringify({ id: it.id, arm, run: Number(runNo), secs: Math.round((Date.now() - t0) / 1000), ...r }, null, 1))
      console.log(`run${runNo} ${it.id} ${arm} ${Math.round((Date.now() - t0) / 1000)}s ${r.text ? JSON.stringify(r.text) : `NONE ${r.skip ? `skip: ${r.skip.reason}` : r.error ?? ''}`}`)
    })
  }
  console.log(`${jobs.length} jobs`)
  await pooled(jobs, Number(process.env.LANES || 3), (j) => j())
}
