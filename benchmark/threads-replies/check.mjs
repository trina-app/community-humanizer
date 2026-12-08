// Rule check of every reply draft an arm handed out (default N): Opus re-runs SELF_CLAIM and REPLY_ADDED (the pipeline
// itself uses Sonnet), plus rule counts (link, @mention, "모르겠", "?", ㅋ, length).
//   node check.mjs [arm]   -> check-<arm>.json and a summary
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENROUTER_API_KEY']) delete process.env[k]
const W = '/Users/dion/Desktop/Trina/검수_답글샘플_20261208'
const REPO = '/Users/dion/treesoop/ch-replies'
const { claude } = await import(join(REPO, 'skills/community-humanizer/lib/claude.mjs'))
const P = await import(join(REPO, 'skills/community-humanizer/lib/prompts.mjs'))
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const arm = process.argv[2] || 'N'
const items = Object.fromEntries(J(join(W, 'data/holdout.json')).map((x) => [x.id, x]))
const json = (r) => JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1))
const ask = async (p) => { for (let a = 0; a < 2; a++) { try { return json(await claude('opus', p)) } catch {} } return null }
const jobs = []
for (const run of [1, 2]) {
  const d = join(W, 'outputs', `run${run}`)
  if (!existsSync(d)) continue
  for (const f of readdirSync(d).filter((f) => f.endsWith(`__${arm}.json`))) {
    const x = J(join(d, f))
    for (const [i, dr] of (x.out?.drafts ?? []).entries()) jobs.push({ run, id: x.id, i, text: dr.text })
  }
}
const res = []
let k = 0
await Promise.all(Array.from({ length: Number(process.env.LANES || 3) }, async () => {
  while (k < jobs.length) {
    const j = jobs[k++], it = items[j.id], t = { post: it.post, source_text: '', comment: it.comment, context: [] }
    const [s, a] = await Promise.all([ask(P.SELF_CLAIM(t, j.text)), ask(P.REPLY_ADDED(t, j.text))])
    res.push({ ...j, comment: it.comment, self: s?.self ?? null, undercut: s?.undercut ?? null, added: a?.added ?? null, dontKnow: /모르겠|잘\s?몰라|몰라요/.test(j.text), question: /\?/.test(j.text), kk: /ㅋ/.test(j.text), chars: [...j.text].length })
  }
}))
writeFileSync(join(W, `check-${arm}.json`), JSON.stringify(res, null, 1))
const n = res.length, c = (f) => res.filter(f).length
console.log(`${arm}: ${n} drafts; self ${c((r) => r.self?.length)}, added ${c((r) => r.added?.length)}, undercut ${c((r) => r.undercut)}, 모르겠 ${c((r) => r.dontKnow)}, ? ${c((r) => r.question)}, ㅋ ${c((r) => r.kk)}`)
for (const r of res.filter((r) => r.self?.length || r.added?.length)) console.log(`${r.id} run${r.run} #${r.i} 「${r.text}」 self=${JSON.stringify(r.self)} added=${JSON.stringify(r.added)}`)
