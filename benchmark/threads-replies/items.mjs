// Held-out items (PROTOCOL-before-run.md): every comment under the held-out authors' posts with the author's first reply.
//   node items.mjs   -> data/holdout.json (+ data/holdout-exclude.json for the sample builder)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const W = '/Users/dion/Desktop/Trina/검수_답글샘플_20261208'
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const HOLD = ['DgmRT8aH8xY', 'DgdpBUck8Er', 'DgoS3BWEkc_', 'DgO890HE4lB', 'DgfbEeJE3eT', 'DghQHG9kSTS']
const POL = /국힘|민주당|이재명|잼통|윤석열|대통령|정부|탄핵|정치|선거|국회|검찰|보수|진보|좌파|우파|정권|공산|CBDC/
const raw = join(W, 'raw'), items = []
for (const f of readdirSync(raw).filter((f) => f.startsWith('comment-')).sort()) {
  const c = J(join(raw, f))
  if (!HOLD.includes(c.root) || c.commentByAuthor || !c.text) continue
  const a = c.replies.find((r) => r.role === 'author' && r.text)
  if (!a || POL.test(c.text + a.text)) continue
  const p = J(join(raw, `post-${c.root}.json`))
  items.push({ id: `H${String(items.length + 1).padStart(2, '0')}`, thread: c.root, code: c.code, niche: p.niche, post: p.text, comment: c.text, real: a.text })
}
writeFileSync(join(W, 'data/holdout.json'), JSON.stringify(items, null, 1))
writeFileSync(join(W, 'data/holdout-exclude.json'), JSON.stringify([...HOLD.map((code) => ({ thread: code })), ...items.map((x) => ({ thread: x.thread, real: x.real }))], null, 1))
console.log(items.length, 'items', Object.entries(items.reduce((m, x) => ((m[x.thread] = (m[x.thread] ?? 0) + 1), m), {})))
