// Text lists for features.mjs, from the saved outputs (both runs) and the real sides. Real texts stay in WORK, never here.
//   node feature-texts.mjs    -> WORK/features/{A,B,C}-{posts,replies}.json, real-replies.json
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_휴머나이저레시피_20261208'
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const F = join(W, 'features'); mkdirSync(F, { recursive: true })
for (const kind of ['posts', 'replies']) for (const arm of ['A', 'B', 'C']) {
  const xs = []
  for (const set of [`rev-${kind}`, `hold-${kind}`]) for (const run of [1, 2]) {
    const d = join(W, 'outputs', set, `run${run}`)
    if (!existsSync(d)) continue
    for (const f of readdirSync(d).filter((f) => f.endsWith(`__${arm}.json`))) { const t = J(join(d, f)).text; if (t) xs.push(t.trim()) }
  }
  writeFileSync(join(F, `${arm}-${kind}.json`), JSON.stringify(xs, null, 1))
  console.log(`${arm}-${kind}: ${xs.length}`)
}
// real Threads owner replies: the sample pool C was built from, the held-out real replies and the review's real Threads replies
const real = [...J(join(W, 'data/threads-ko-ai-recipe.replies.json')).map((r) => r.body), ...J(join(W, 'data/holdout-replies.json')).map((r) => r.real), ...J('/Users/dion/Desktop/Trina/검수_답글품질_20261208/judge/pool.json').filter((p) => p.src === 'real-threads').map((p) => p.reply)]
writeFileSync(join(F, 'real-replies.json'), JSON.stringify([...new Set(real.map((s) => s.trim()))], null, 1))
console.log(`real-replies: ${new Set(real).size}`)
