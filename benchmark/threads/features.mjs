// Casual-register features of Korean Threads text (PROTOCOL.md, "Features"). Counts with n, per group.
//   node features.mjs <out.json> <name>=<texts.json> [<name>=<texts.json> ...]    (texts.json: a JSON list of strings)
// Rule-counted: opening with a reaction, "..", ";", "ㅠ", "ㅋ", "ㄷㄷ", how each block (text between blank lines) ends
// (해요체, 합쇼체, 음슴체, 반말, noun, unfinished), line length, length. Counted by Sonnet (one call per 20 texts, the
// prompt is below): particles dropped where written Korean would have one, and sentences left unfinished.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const { claude } = await import(join(REPO, 'skills/community-humanizer/lib/claude.mjs'))
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN']) delete process.env[k]

const [outFile, ...pairs] = process.argv.slice(2)
const groups = pairs.map((p) => { const [name, f] = p.split('='); return { name, texts: JSON.parse(readFileSync(f, 'utf8')).map(String).filter((s) => s.trim()) } })

const REACT = /^\s*(와+|우와|헐|미쳤|미친|대박|드디어|ㄷㄷ|ㅋㅋ|ㅎㅎ|ㅠ|ㅜ|아니|오+[\s!.]|진짜|와우|아\s|;)/
const tail = (s) => s.replace(/[\s.!?~…,;:)"'”’\]}\p{Extended_Pictographic}️‍]+$/u, '').replace(/[ㅋㅎㅠㅜㄷ]+$/u, '').replace(/[\s.!?~…,;:)"'”’\]}]+$/u, '')
function endStyle(block) {
  const raw = block.trim()
  if (/(\.\.|…)\s*$/.test(raw)) return 'unfinished'
  const t = tail(raw)
  if (!t) return 'other'
  if (/(니다|니까|습니까|십시오)$/.test(t)) return 'hapsho'
  if (/(요|죠|세요|에요|예요)$/.test(t)) return 'haeyo'
  if (/(는데|은데|ㄴ데|인데|한데|던데|고|서|면|지만|며|거나|려고|면서|는지|을지|ㄹ지|으면|라서|해서|니까는|더니|다가)$/.test(t)) return 'unfinished'
  if (/(음|임|함|됨|남|짐|봄|옴|줌|씀|냄|름|듦|않음|없음|있음|했음|였음|됐음|중|듯|각)$/.test(t)) return 'eumseum'
  if (/(다|어|아|야|지|네|냐|자|래|대|거든|잖아|군|나|니|걸|게|까|라고|다고|냐고|자고|더라|던가|ㄹ걸|겠다)$/.test(t)) return 'banmal'
  if (/[가-힣A-Za-z0-9%]$/.test(t)) return 'noun'
  return 'other'
}
const ANNO = (xs) => `Below are ${xs.length} Korean texts from social media. For each, count two things:\n- dropped: places where a particle (조사: 은/는/이/가/을/를/에/에서/의/로 and the like) that careful written Korean would use is left out, as people do when they type casually (e.g. "AI 쓴 막내 PD" has none dropped; "나 그거 봄", "코딩 할줄 모름", "매출 18억 찍음" each drop one). Don't count headline-style noun lists or set phrases.\n- unfinished: sentences that stop before they finish (trail off, end on a connective or a particle, or leave the point unsaid).\n\n${xs.map((t, i) => `[${i + 1}]\n${t}`).join('\n\n')}\n\nAnswer with JSON only: {"1": {"dropped": 0, "unfinished": 0}, "2": ...}`

const pct = (a, n) => `${Math.round((100 * a) / Math.max(1, n))}% (${a}/${n})`
const med = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0 }
const out = {}
for (const g of groups) {
  const n = g.texts.length
  const blocks = g.texts.flatMap((t) => t.split(/\n\s*\n/).filter((b) => b.trim()))
  const ends = {}
  for (const b of blocks) { const s = endStyle(b); ends[s] = (ends[s] ?? 0) + 1 }
  const lines = g.texts.flatMap((t) => t.split('\n').map((l) => l.trim()).filter(Boolean))
  const anno = []
  for (let i = 0; i < n; i += 20) {
    const xs = g.texts.slice(i, i + 20)
    let j = null
    for (let a = 0; a < 2 && !j; a++) { try { const r = await claude('sonnet', ANNO(xs)); j = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)) } catch {} }
    xs.forEach((_, k) => anno.push(j?.[String(k + 1)] ?? null))
  }
  const ok = anno.filter(Boolean)
  const per100 = (k) => { const c = ok.reduce((s, x) => s + Number(x[k] ?? 0), 0); const ch = g.texts.filter((_, i) => anno[i]).reduce((s, t) => s + [...t].length, 0); return { total: c, texts_with: ok.filter((x) => Number(x[k]) > 0).length, per100chars: Math.round((1000 * c) / Math.max(1, ch)) / 10 } }
  out[g.name] = {
    n,
    chars_median: med(g.texts.map((t) => [...t].length)),
    lines_median: med(g.texts.map((t) => t.split('\n').filter((l) => l.trim()).length)),
    line_chars_mean: Math.round((10 * lines.reduce((s, l) => s + [...l].length, 0)) / Math.max(1, lines.length)) / 10,
    opens_with_reaction: pct(g.texts.filter((t) => REACT.test(t)).length, n),
    dots: pct(g.texts.filter((t) => /\.\.|…/.test(t)).length, n),
    semicolon: pct(g.texts.filter((t) => /;/.test(t)).length, n),
    yu: pct(g.texts.filter((t) => /[ㅠㅜ]/.test(t)).length, n),
    kk: pct(g.texts.filter((t) => /ㅋ/.test(t)).length, n),
    hh: pct(g.texts.filter((t) => /ㅎㅎ|ㅎ$/m.test(t)).length, n),
    dd: pct(g.texts.filter((t) => /ㄷㄷ/.test(t)).length, n),
    emoji: pct(g.texts.filter((t) => /\p{Extended_Pictographic}/u.test(t)).length, n),
    block_ends: Object.fromEntries(Object.entries(ends).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pct(v, blocks.length)])),
    dropped_particles: per100('dropped'),
    unfinished: per100('unfinished'),
    annotated: ok.length,
  }
  console.log(g.name, JSON.stringify(out[g.name]))
}
writeFileSync(outFile, JSON.stringify(out, null, 1))
