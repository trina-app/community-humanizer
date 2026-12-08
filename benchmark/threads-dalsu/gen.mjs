// Character card test (PROTOCOL.md): writes A, C and D for every item of the four sets, from this branch's CLI.
//   node gen.mjs run <run> [set...]   sets: rev-replies rev-posts hold-replies hold-posts
// A = card relay-eum (the default), C = card recipe, D = card dalsu: the same code, only --persona differs.
// Subscription only: API-key variables are removed. No ScrapeCreators credits: the key is replaced by a dummy (a refused
// call costs nothing) and every Threads sample comes from the cache.
import { writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'OPENROUTER_API_KEY']) delete process.env[k]
process.env.SCRAPECREATORS_API_KEY = 'disabled-for-benchmark'
delete process.env.COMMUNITY_HUMANIZER_PERSONA

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_캐릭터카드_20261208'
process.env.WORK = W
const VOICE = join(REPO, 'skills/community-humanizer/bin/voice.mjs')
export const ARMS = { A: 'relay-eum', C: 'recipe', D: 'dalsu' }
const { sets } = await import(join(HERE, '..', 'threads', 'items.mjs'))
const [cmd, ...rest] = process.argv.slice(2)

function run(args) {
  return new Promise((resolve) => {
    const p = spawn('node', [VOICE, ...args], { cwd: W, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    const timer = setTimeout(() => p.kill(), 15 * 60_000)
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }) })
  })
}
async function pooled(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x) } catch (e) { console.log(String(e)) } } })) }
const jsonIn = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))

// the text judged is what the arm hands out first: the first reply draft, or the post body with any follow-up parts.
// An explicit skip is kept as the arm's answer for that item (judged as missing, counted separately).
async function reply(arm, it, dir) {
  const f = join(dir, `${it.id}__${arm}.input.json`)
  writeFileSync(f, JSON.stringify({ post: it.post, source_text: it.source_text, comment: it.comment, context: it.context, intent: it.intent }))
  const h = await run(['thread-reply', '--input', f, '--persona', ARMS[arm], '--json'])
  if (h.code !== 0) return { text: null, error: h.err.trim().split('\n').pop() }
  const o = jsonIn(h.out)
  return { text: o.drafts?.[0]?.text ?? null, skip: o.skip ?? null, out: o }
}
async function post(arm, it) {
  const h = await run(['post', '--to', 'threads/ko-ai', '--title', it.title, '--notes', it.notes, '--persona', ARMS[arm], '--json'])
  if (h.code !== 0) return { text: null, error: h.err.trim().split('\n').pop() }
  const o = jsonIn(h.out)
  const d = o.drafts?.[0]
  return { text: d ? (d.parts ?? [d.text]).join('\n\n') : null, skip: o.skip ?? null, out: o }
}

if (cmd === 'run') {
  const runNo = rest[0], want = rest.slice(1)
  const S = sets(), jobs = []
  for (const [name, items] of Object.entries(S)) {
    if (want.length && !want.includes(name)) continue
    const dir = join(W, 'outputs', name, `run${runNo}`)
    mkdirSync(dir, { recursive: true })
    for (const it of items) for (const arm of Object.keys(ARMS)) {
      const f = join(dir, `${it.id}__${arm}.json`)
      if (existsSync(f)) continue
      jobs.push(async () => {
        const t0 = Date.now()
        const r = name.endsWith('posts') ? await post(arm, it) : await reply(arm, it, dir)
        writeFileSync(f, JSON.stringify({ set: name, id: it.id, arm, persona: ARMS[arm], run: Number(runNo), secs: Math.round((Date.now() - t0) / 1000), ...r }, null, 1))
        console.log(`${name} run${runNo} ${it.id} ${arm} ${Math.round((Date.now() - t0) / 1000)}s ${r.text ? [...r.text].length + 'ch' : `NONE ${r.skip ? `skip: ${r.skip.reason}` : r.error ?? ''}`}`)
      })
    }
  }
  console.log(`${jobs.length} jobs`)
  await pooled(jobs, Number(process.env.LANES || 4), (j) => j())
}
