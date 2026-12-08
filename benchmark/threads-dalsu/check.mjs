// Character card test (PROTOCOL.md): rule check of every draft an arm handed out (default D), after generation.
//   node check.mjs [arm]   -> WORK/check-<arm>.json and a summary on stdout
// Replies: every kept draft. Posts: the post. Checked by rule (length, links, @mentions, hashtags, first-person words, ㅋ)
// and by Claude Opus (not Sonnet, which the pipeline itself uses): the writer's own experience or credentials, and facts
// the post, its source or the notes don't support, with the pipeline's own prompts (SELF_CLAIM, REPLY_ADDED, RELAY_SELF,
// RELAY_ADDED).
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENROUTER_API_KEY']) delete process.env[k]
const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..')
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_캐릭터카드_20261208'
process.env.WORK = W
const { claude } = await import(join(REPO, 'skills/community-humanizer/lib/claude.mjs'))
const P = await import(join(REPO, 'skills/community-humanizer/lib/prompts.mjs'))
const { loadPersona } = await import(join(REPO, 'skills/community-humanizer/lib/persona.mjs'))
const { sets } = await import(join(HERE, '..', 'threads', 'items.mjs'))
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
const arm = process.argv[2] || 'D'
const persona = { A: 'relay-eum', C: 'recipe', D: 'dalsu' }[arm]
const card = loadPersona(persona)
const POST_MAX = card.postMax ?? (card.style === 'recipe' ? P.RECIPE_POST_MAX : P.POST_BODY_MAX)
const chars = (s) => [...String(s)].length
const FIRST_PERSON = /봤는데|봤어요|봤더니|써\s?봤|써\s?보니|해\s?봤|(?:^|[^가-힣])(?:저도|제가|저는|나도|내가|우리\s?회사|저희)(?![가-힣])|더라고|더라구|더군요|던데요/
const LINK = /https?:\/\/|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr|world|so|me|ly)\b/i
const json = (r) => JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1))
const ask = async (prompt) => { for (let a = 0; a < 2; a++) { try { return json(await claude('opus', prompt)) } catch {} } return null }
const credit = (body) => { const ls = body.trim().split('\n'); const last = ls.at(-1) ?? ''; return /답글에/.test(last) && chars(last) <= 40 ? ls.slice(0, -1).join('\n').trim() : body.trim() }

const S = sets(), byId = {}
for (const [set, its] of Object.entries(S)) for (const it of its) byId[`${set}:${it.id}`] = it
const jobs = []
for (const set of Object.keys(S)) for (const run of [1, 2]) {
  const d = join(W, 'outputs', set, `run${run}`)
  if (!existsSync(d)) continue
  for (const f of readdirSync(d).filter((f) => f.endsWith(`__${arm}.json`))) {
    const x = J(join(d, f)), it = byId[`${set}:${x.id}`]
    if (set.endsWith('posts')) { if (x.text) jobs.push({ set, run, id: x.id, kind: 'post', text: x.text, it }) }
    else for (const [i, dr] of (x.out?.drafts ?? []).entries()) jobs.push({ set, run, id: x.id, kind: 'reply', i, text: dr.text, it })
  }
}
console.log(`${jobs.length} drafts to check (${arm})`)
const res = []
let k = 0
await Promise.all(Array.from({ length: Number(process.env.LANES || 3) }, async () => {
  while (k < jobs.length) {
    const j = jobs[k++], it = j.it, v = []
    const r = { set: j.set, run: j.run, id: j.id, kind: j.kind, i: j.i, text: j.text, chars: chars(j.text) }
    if (LINK.test(j.text)) v.push('링크')
    if (/(^|[^\w.])@[\w.]{2,}/.test(j.text)) v.push('@멘션')
    if (/(^|\s)#[^\s#]/.test(j.text)) v.push('해시태그')
    const fp = j.text.match(FIRST_PERSON)
    if (fp) v.push(`1인칭 말(규칙): ${fp[0].trim()}`)
    if (j.kind === 'post') {
      r.beforeCredit = chars(credit(j.text))
      r.endsWithQuestion = /\?\s*$/.test(credit(j.text))
      if (r.chars > POST_MAX) v.push(`길이 ${r.chars}자(${POST_MAX}자 넘음)`)
      const [self, added] = await Promise.all([ask(P.RELAY_SELF(it.title, it.notes, j.text)), ask(P.RELAY_ADDED(it.title, it.notes, j.text))])
      for (const s of self?.added ?? []) v.push(`지어낸 경험(Opus): ${s}`)
      for (const s of added?.added ?? []) v.push(`메모에 없는 사실(Opus): ${s}`)
      if (!self || !added) v.push('검사 실패')
    } else {
      if (r.chars > 80) v.push(`길이 ${r.chars}자(80자 넘음)`)
      r.kk = /ㅋ/.test(j.text)
      const t = { post: it.post, source_text: it.source_text, comment: it.comment, context: it.context }
      const [self, added] = await Promise.all([ask(P.SELF_CLAIM(t, j.text)), ask(P.REPLY_ADDED(t, j.text))])
      for (const s of self?.self ?? []) v.push(`지어낸 경험이나 습관(Opus): ${s}`)
      if (self?.undercut) v.push('내 글을 스스로 깎음(Opus)')
      for (const s of added?.added ?? []) v.push(`글·원문에 없는 사실(Opus): ${s}`)
      if (!self || !added) v.push('검사 실패')
    }
    r.violations = v
    res.push(r)
    if (v.length) console.log(`${j.set} run${j.run} ${j.id}${j.i != null ? `#${j.i}` : ''}: ${v.join(' / ')}  «${j.text.replace(/\n/g, ' | ')}»`)
  }
}))
const by = (pred) => res.filter(pred)
const med = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null }
const cat = (re) => (xs) => xs.filter((r) => r.violations.some((v) => re.test(v))).length
const sum = (kind) => { const xs = by((r) => r.kind === kind); return { n: xs.length, with_violation: xs.filter((r) => r.violations.length).length, experience: cat(/경험|1인칭/)(xs), facts: cat(/사실/)(xs), length: cat(/길이/)(xs), link_mention_hashtag: cat(/링크|멘션|해시태그/)(xs), undercut: cat(/깎음/)(xs), check_failed: cat(/검사 실패/)(xs), chars_median: med(xs.map((r) => r.chars)), ...(kind === 'post' ? { before_credit_median: med(xs.map((r) => r.beforeCredit)), before_credit_60_120: xs.filter((r) => r.beforeCredit >= 60 && r.beforeCredit <= 120).length, ends_with_question: xs.filter((r) => r.endsWithQuestion).length } : { kk: xs.filter((r) => r.kk).length }) } }
const summary = { arm, persona, post: sum('post'), reply: sum('reply') }
console.log(JSON.stringify(summary, null, 1))
writeFileSync(join(W, `check-${arm}.json`), JSON.stringify({ summary, drafts: res.sort((a, b) => (a.set + a.id).localeCompare(b.set + b.id) || a.run - b.run || (a.i ?? 0) - (b.i ?? 0)) }, null, 1))
