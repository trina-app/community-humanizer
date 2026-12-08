// Text lists for ../threads/features.mjs: the judged text of A, C and D (both runs, all sets) and the D reply drafts that
// were handed out (all kept drafts). The real sides are the lists the recipe test built (kept in its working folder).
//   node feature-texts.mjs    -> WORK/features/*.json
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_캐릭터카드_20261208'
const OLD = '/Users/dion/Desktop/Trina/검수_휴머나이저레시피_20261208/features'
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const F = join(W, 'features'); mkdirSync(F, { recursive: true })
for (const kind of ['posts', 'replies']) for (const arm of ['A', 'C', 'D']) {
  const xs = [], all = []
  for (const set of [`rev-${kind}`, `hold-${kind}`]) for (const run of [1, 2]) {
    const d = join(W, 'outputs', set, `run${run}`)
    if (!existsSync(d)) continue
    for (const f of readdirSync(d).filter((f) => f.endsWith(`__${arm}.json`))) { const x = J(join(d, f)); if (x.text) xs.push(x.text.trim()); for (const dr of x.out?.drafts ?? []) if (kind === 'replies') all.push(dr.text.trim()) }
  }
  writeFileSync(join(F, `${arm}-${kind}.json`), JSON.stringify(xs, null, 1))
  if (kind === 'replies') writeFileSync(join(F, `${arm}-replies-alldrafts.json`), JSON.stringify(all, null, 1))
  console.log(`${arm}-${kind}: ${xs.length}${kind === 'replies' ? ` (all drafts ${all.length})` : ''}`)
}
for (const f of ['real-posts-100.json', 'real-replies.json']) copyFileSync(join(OLD, f), join(F, f))
