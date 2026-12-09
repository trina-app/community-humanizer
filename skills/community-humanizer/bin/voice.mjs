#!/usr/bin/env node
// Writes a reply or a post the way regulars in that community write. It never posts anything.
//   community-humanizer reply <reddit or clien post url> [--point "what you want to say"] [--fact "something that really happened to you"] [--json]
//   community-humanizer post --to r/<sub> | clien/<board> --title "..." --notes "your point, in a few lines" [--json]
//   community-humanizer thread-reply --input <file.json> [--json]   (Threads, Korean AI-news relay account; not measured yet)
//   community-humanizer thread-comment --input <file.json> [--json]   (Threads, a first comment under someone else's post; not measured yet)
//   community-humanizer post --to threads/<ko-ai|niche-slug> --title "<fact headline>" --notes "<facts, numbers and quotes from the source>"
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { claude, block, rng } from '../lib/claude.mjs'
import * as reddit from '../lib/reddit.mjs'
import * as clien from '../lib/clien.mjs'
import * as threads from '../lib/threads.mjs'
import { LABEL, GUARD, ADDED, types, replyPrompt, replyPick, postPrompt, threadTypes, THREAD_KINDS, THREAD_INTENTS, THREAD_INTENT, THREAD_GUARD, SELF_CLAIM, threadReplyPrompt, threadShorten, threadsPostPrompt, threadsPostShorten, POST_BODY_MAX, POST_PART_MAX, RELAY_ADDED, REPLY_ADDED, recipeTypes, RECIPE_KINDS, threadRecipeReply, threadRecipePick, threadRecipePost, threadRecipeShorten, RECIPE_POST_MAX, RELAY_SELF, retryNote, threadSafeReply, COMMENT_KINDS, COMMENT_KIND, REACT_KINDS, reactTypes, threadReactReply, threadReactSafe, CLOSINGS, CREDIT_LINES, postGuard, commentTypes, COMMENT_RATES, threadCommentPrompt, threadCommentShorten, threadCommentSafe, threadCommentPick, COMMENT_CHECK } from '../lib/prompts.mjs'
import { replyText, ruleIssues, chars, MAX_REPLY_CHARS } from '../lib/threadcheck.mjs'
import * as profiles from '../lib/profile.mjs'
import { loadPersona, examplesFor, DEFAULT_PERSONA } from '../lib/persona.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CACHE = join(homedir(), '.cache', 'community-humanizer')
mkdirSync(CACHE, { recursive: true })
const args = process.argv.slice(2)
const cmd = args[0]
const flag = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined)
const asJson = args.includes('--json')
const refresh = args.includes('--refresh') // read the community again instead of using the week-old copy
// the writer: Opus by default (equal or better on every held-out set, 2026-11-27); --fast uses Sonnet, the model in the main tables
const WRITER = args.includes('--fast') ? 'sonnet' : 'opus'
const log = (s) => { if (!asJson) console.error(s) }
const fail = (s) => { console.error(s); process.exit(1) }
const USAGE = `Usage:
  community-humanizer reply <reddit or clien post url> [--point "what you want to say"] [--fact "something that really happened to you"] [--fast] [--refresh] [--json]
  community-humanizer post --to r/<subreddit> | clien/<board> --title "..." --notes "your point, in a few lines" [--fast] [--refresh] [--json]
  community-humanizer profile r/<subreddit> | clien/<board>   measure a community and write its profile, for a PR
  community-humanizer thread-reply --input <file.json> [--fast] [--refresh] [--json]   스레드 내 글에 달린 댓글에 답글(짧게, 댓글 종류에 맞춰)
  community-humanizer thread-comment --input <file.json> [--persona <카드>|none] [--fast] [--json]   남의 스레드 글에 처음 다는 댓글(짧게, 글의 구체적인 것에 반응)
  community-humanizer post --to threads/<ko-ai|분야 이름> --title "<사실 한 줄>" --notes "<원문의 사실, 숫자, 인용>" [--background "<앞 얘기 한 줄>"] [--persona <카드>|none] [--fast] [--refresh] [--json]
--fast writes with Sonnet instead of Opus: cheaper and quicker, and a little less human on most tests.
--refresh reads the community again instead of using the copy saved in the last week.
Nothing is ever posted. Read the draft, change what you want, and post it yourself.`

async function political(title, body) {
  const a = await claude('haiku', GUARD(title, body))
  return !/^\s*no\b/i.test(a) // anything but a clear no counts as political
}

// comments from the community, labelled by type, cached for a week
async function labelled(key, fetchComments) {
  const f = join(CACHE, `${key}.v2.json`)
  if (!refresh && existsSync(f) && Date.now() - statSync(f).mtimeMs < 7 * 864e5) return JSON.parse(readFileSync(f, 'utf8'))
  const top = (await fetchComments()).slice(0, 160)
  log(`Labelling ${top.length} comments by type...`)
  for (let i = 0; i < top.length; i += 40) {
    const batch = top.slice(i, i + 40)
    try {
      const res = await claude('sonnet', `${LABEL}\n\n${batch.map((c, k) => `[${k + 1}] ${c.body.slice(0, 400).replace(/\s+/g, ' ')}`).join('\n')}`)
      const j = JSON.parse(res.slice(res.indexOf('{'), res.lastIndexOf('}') + 1))
      batch.forEach((c, k) => { c.type = j[String(k + 1)] })
    } catch {}
  }
  const out = top.filter((c) => c.type)
  writeFileSync(f, JSON.stringify(out))
  return out
}

function drawTypes(seed, rates, defs, examples) {
  const r = rng(seed), kinds = []
  const left = new Map(Object.entries(rates).filter(([t, v]) => defs[t] && v > 0 && examples(t).length >= 2))
  while (kinds.length < 3 && left.size) {
    let x = r() * [...left.values()].reduce((a, b) => a + b, 0)
    for (const [t, v] of left) { x -= v; if (x <= 0) { kinds.push(t); left.delete(t); break } }
  }
  return kinds
}

// rules from the community profile: refuse where AI-written content is banned, remind about self-promotion rules
function checkRules(profile, lang) {
  const r = profile?.rules
  if (!r) return
  if (r.ai_content === 'banned') fail(lang === 'en'
    ? `${profile.community} bans AI-written content (${r.ai_rules.join('; ')}). community-humanizer does not write for it. Rules: ${r.source}`
    : `${profile.community}은 AI로 쓴 글을 금지해요(${r.ai_rules.join('; ')}). community-humanizer는 여기에는 쓰지 않아요. 규칙: ${r.source}`)
  if (r.self_promotion_rules?.length) log(lang === 'en'
    ? `Heads up: ${profile.community} has rules on self-promotion (${r.self_promotion_rules.join('; ')}). ${r.source}`
    : `참고: ${profile.community}에는 홍보 규칙이 있어요(${r.self_promotion_rules.join('; ')}). ${r.source}`)
  for (const n of r.notes ?? []) log(n)
}

async function reply() {
  const url = args.find((a) => /reddit\.com|clien\.net/.test(a))
  if (!url) fail(USAGE)
  const fact = flag('--fact'), point = flag('--point')
  const rd = reddit.parseUrl(url), cl = clien.parseUrl(url)
  if (!rd && !cl) fail('Only Reddit and Clien post links work for now.')
  const lang = rd ? 'en' : 'ko'
  const p = rd ? await reddit.post(rd.id) : await clien.post(cl.board, cl.id)
  if (await political(p.title, p.body)) fail(lang === 'en' ? 'This looks like a political thread. community-humanizer does not write for political threads.' : '정치 글로 보여요. community-humanizer는 정치 글에는 쓰지 않아요.')
  const profile = rd ? profiles.load('reddit', p.sub) : profiles.load('clien', p.board)
  checkRules(profile, lang)
  const key = rd ? `reddit-${p.sub.toLowerCase()}` : `clien-${p.board}`
  const pool = (await labelled(key, () => (rd ? reddit.comments(p.sub, p.id, log) : clien.comments(p.board, p.id, log)))).filter((c) => c.thread !== p.id)
  const defs = types(lang, fact)
  // comment-type rates: the community profile if there is one, else counted from the comments just read, else the average
  const fallback = profiles.defaults(lang)
  let rates = profile?.comments?.types
  if (!rates) {
    if (pool.length < 40) log(`Only ${pool.length} usable comments here; using average type rates.`)
    rates = pool.length >= 40 ? Object.fromEntries(Object.keys(fallback).map((t) => [t, pool.filter((c) => c.type === t).length / pool.length])) : fallback
    log('This community has no profile yet. Run "community-humanizer profile" for it and send the file as a PR.')
  }
  if (fact) rates = { ...rates, anecdote: rates.anecdote || 0.1 }
  const examples = (t) => pool.filter((c) => c.type === t).slice(0, 6).map((c) => c.body.slice(0, 400))
  const kinds = drawTypes(p.id, rates, defs, examples)
  if (!kinds.length) fail('Not enough real comments in this community to learn from yet.')
  log(`Writing ${kinds.length} drafts (${kinds.join(', ')})...`)
  const drafts = await Promise.all(kinds.map((t) => claude(WRITER, replyPrompt(lang, p, t, examples(t), fact, block, point))))
  const pick = await claude('haiku', replyPick(lang, p, drafts, block))
  const k = Math.min(drafts.length, Math.max(1, parseInt(pick.match(/\d+/)?.[0] ?? '1'))) - 1
  return { kind: 'reply', community: rd ? `r/${p.sub}` : `클리앙 ${p.boardName}`, post: url, pick: k, drafts: drafts.map((text, i) => ({ type: kinds[i], text })) }
}

async function post() {
  const to = flag('--to'), title = flag('--title'), notes = flag('--notes')
  if (!to || !title || !notes) fail(USAGE)
  const th = to.match(/^threads\/([a-z0-9_-]+)$/i)?.[1]
  if (th) return threadsPost(th, title, notes)
  const sub = to.match(/^r\/([A-Za-z0-9_]+)$/)?.[1], board = to.match(/^clien\/([a-z_]+)$/i)?.[1]
  if (!sub && !board) fail('--to takes r/<subreddit>, clien/<board> or threads/<ko-ai|niche>, for example r/selfhosted, clien/park or threads/marketing.')
  if (await political(title, notes)) fail(sub ? 'This looks political. community-humanizer does not write political posts.' : '정치 글로 보여요. community-humanizer는 정치 글은 쓰지 않아요.')
  const lang = sub ? 'en' : 'ko'
  checkRules(sub ? profiles.load('reddit', sub) : profiles.load('clien', board), lang)
  const place = sub ? `r/${sub}` : `클리앙 ${await clien.boardName(board)}`
  // real posts of the community, cached for a week like the comments
  const pf = join(CACHE, `${sub ? `reddit-${sub.toLowerCase()}` : `clien-${board}`}.posts.json`)
  const samples = !refresh && existsSync(pf) && Date.now() - statSync(pf).mtimeMs < 7 * 864e5 ? JSON.parse(readFileSync(pf, 'utf8')) : await (sub ? reddit.posts(sub, log) : clien.posts(board, log))
  writeFileSync(pf, JSON.stringify(samples))
  if (samples.length < 3) fail('Not enough real posts in this community to learn from yet.')
  // the post must say only what the notes say: check, write once more if needed, and show what is still added
  const added = async (draft) => { try { const r = await claude('sonnet', ADDED(title, notes, draft)); return JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)).added.filter(Boolean) } catch { return null } }
  log('Writing the post...')
  let text = await claude(WRITER, postPrompt(lang, place, title, notes, samples, block))
  let extra = await added(text)
  if (extra && extra.length) {
    log('Writing it once more: the first draft added things that are not in the notes...')
    const again = await claude(WRITER, postPrompt(lang, place, title, notes, samples, block))
    const extra2 = await added(again)
    if (extra2 && extra2.length < extra.length) { text = again; extra = extra2 }
  }
  return { kind: 'post', community: place, title, pick: 0, drafts: [{ type: 'post', text }], notInNotes: extra }
}

// --- Threads (not measured yet): a Korean AI-news relay account answering comments under its own posts, and its posts ---

// what a Threads draft must not carry, checked by rule rather than trusted to the prompt
function threadIssues(text) {
  const out = []
  if (/https?:\/\/|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr)\b/i.test(text)) out.push('링크')
  if (/(^|[^\w.])@[\w.]{2,}/.test(text)) out.push('@멘션')
  if ([...text].length > 480) out.push(`${[...text].length}자(480자 넘음)`)
  return out
}

// For Threads replies the shared GUARD is too wide (it refused a joke about AI taking jobs): only elections,
// politicians, parties and government political decisions count, and only a clear yes refuses. Sonnet, not Haiku:
// Haiku still said yes to that joke 2 times in 10, Sonnet 0 in 10, and Sonnet said yes 12 of 12 times to 4 real
// political comments (2026-12-08).
async function threadPolitical(text) {
  const a = await claude('sonnet', THREAD_GUARD(text))
  return /^\s*yes\b/i.test(a)
}

// samples saved on this machine, never in the repo (real comments aren't redistributed): a stale copy of the Threads
// replies when they can't be read again (no ScrapeCreators key, as on the reply worker's server), and hand-picked short
// Clien comments for the reply types the Threads replies lack (jokes, one-liners), made with scripts/threads-reply-extras.mjs
const cacheFile = (name) => { try { return JSON.parse(readFileSync(/^[~/]/.test(name) ? name.replace(/^~(?=\/)/, homedir()) : join(CACHE, name), 'utf8')) } catch { return [] } }
// a reply where the author tells their own story clashes with "never invent experience" (2026-12-08 review)
const OWN_STORY = /(?:^|[^가-힣])(?:저도|저는|전|제가|저희)(?![가-힣])/

async function threadReply() {
  const f = flag('--input')
  if (!f) fail(USAGE)
  let t
  try { t = JSON.parse(readFileSync(f, 'utf8')) } catch { fail(`--input 파일을 JSON으로 읽지 못했어요: ${f}`) }
  if (!t.post || !t.comment) fail('--input JSON에는 "post"(내 글)와 "comment"(답할 댓글)가 있어야 해요.')
  t.context = Array.isArray(t.context) ? t.context.filter(Boolean) : []
  // the post and the comment chain both go through the (narrow) political guard
  const pol = await Promise.all([threadPolitical(`${t.post}\n\n${t.source_text ?? ''}`), threadPolitical([...t.context, t.comment].join('\n'))])
  if (pol.some(Boolean)) fail('정치 글로 보여요. community-humanizer는 정치 글에는 쓰지 않아요.')
  // the persona card (personas/<name>.md): --persona <name>, else the default card (lib/persona.mjs); --persona none for none
  const card = flag('--persona') === 'none' ? null : loadPersona(flag('--persona') ?? DEFAULT_PERSONA)
  const recipe = card?.style === 'recipe'
  // the rebuilt mode (2026-12-08): real Korean Threads author replies, labelled by comment kind and reply type
  // (scripts/threads-reply-samples.mjs). The older paths below stay only for a machine that doesn't have those samples yet.
  const real = cacheFile(card?.replySamples ?? 'threads-ko-replies.v3.json').filter((c) => c.type && c.intent && c.comment)
  if (real.length >= 40) return threadReact(t, card, real)
  log('새 답글 샘플(threads-ko-replies.v3.json)이 없어서 예전 방식으로 써요.')
  // the comment's intent decides the reply types (from the caller, else asked of Haiku)
  const intent = THREAD_INTENTS.includes(t.intent) ? t.intent
    : await claude('haiku', THREAD_INTENT(t)).then((a) => THREAD_INTENTS.find((k) => new RegExp(`^\\W*${k}\\b`, 'i').test(a)) ?? 'other', () => 'other')
  let kinds, examples, defs
  if (recipe) {
    // the recipe: real replies account owners wrote under their own Korean Threads posts (scripts/threads-recipe-samples.mjs),
    // without the ones that tell the owner's own story; three reply types drawn at the rates those replies show, among
    // the types that fit the comment, each draft with real replies of its type (as reply() does for Reddit and Clien)
    const pool = cacheFile('threads-ko-ai-recipe.replies.json').filter((c) => c.type && recipeTypes[c.type] && !OWN_STORY.test(c.body))
    if (pool.length < 20) fail('배울 실제 스레드 답글이 아직 부족해요. scripts/threads-recipe-samples.mjs로 먼저 만들어 주세요.')
    defs = recipeTypes
    const own = (k) => pool.filter((c) => c.type === k)
    const rates = Object.fromEntries(Object.keys(recipeTypes).map((k) => [k, own(k).length / pool.length]))
    const allowed = Object.fromEntries(RECIPE_KINDS[intent].map((k) => [k, rates[k]]))
    kinds = drawTypes(t.comment, allowed, recipeTypes, (k) => own(k))
    if (!kinds.length) kinds = ['one-liner']
    while (kinds.length < 3) kinds.push(kinds[kinds.length % Math.max(1, kinds.length)]) // a second draft of a type sees its samples in another order
    examples = (k, n) => { const xs = own(k), r = (n * 6) % Math.max(1, xs.length); return [...xs.slice(r), ...xs.slice(0, r)].slice(0, 6).map((c) => `댓글: ${c.comment.slice(0, 200)}\n답글: ${c.body.slice(0, 300)}`) }
  } else {
    kinds = THREAD_KINDS[intent]
    defs = threadTypes
    // the voice: replies Korean AI creators wrote to commenters under their own posts, plus the saved Clien extras
    let pool = []
    try { pool = await labelled('threads-ko-ai-replies', () => threads.authorReplies(log, { refresh })) } catch (e) { log(e.message); pool = cacheFile('threads-ko-ai-replies.v2.json') }
    const samples = [
      ...pool.filter((c) => !OWN_STORY.test(c.body)).map((c) => ({ type: c.type, text: `댓글: ${c.comment.slice(0, 200)}\n답글: ${c.body.slice(0, 300)}` })),
      ...cacheFile('threads-ko-ai-extra.json').filter((c) => !OWN_STORY.test(c.body)).map((c) => ({ type: c.type, text: `클리앙 댓글: ${c.body.slice(0, 200)}` })),
    ]
    if (samples.length < 3) fail('배울 실제 답글이 아직 부족해요.')
    // each draft sees the samples of its type first; a second draft of the same type sees them in another order
    examples = (k, n) => { const own = samples.filter((s) => s.type === k), r = n % Math.max(1, own.length); return [...own.slice(r), ...own.slice(0, r), ...samples.filter((s) => s.type !== k)].slice(0, 6).map((s) => s.text) }
  }
  const allowed = [t.post, t.source_text ?? '', ...t.context, t.comment].join('\n')
  const sarcastic = intent === 'sarcasm' || intent === 'insult'
  const json = (r) => JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1))
  // the fact check (a fact, number or pairing not in the post or source; 반말 to a sarcastic comment) and the account
  // check (its habits, sources or first impressions; doubting its own post unasked), both asked of Sonnet
  const check = async (text) => {
    try {
      const [a, s] = await Promise.all([claude('sonnet', REPLY_ADDED(t, text)).then(json), claude('sonnet', SELF_CLAIM(t, text)).then(json)])
      const why = (a.added ?? []).filter(Boolean).map((x) => `원문에 없는 내용: ${x}`)
      if (a.banmal === true && sarcastic) why.push('비꼬는 댓글에 반말')
      for (const x of (s.self ?? []).filter(Boolean)) why.push(`계정 주인의 습관이나 경험: ${x}`)
      if (s.undercut === true) why.push('내 글을 스스로 깎음')
      return why
    } catch { return ['검사하지 못함'] }
  }
  // one draft: write, keep only what is inside <reply>, shorten once if over 80 characters, then the rule checks and the
  // two checks above. Anything that fails is dropped with its reasons.
  // a recipe card's reply paragraph, plus its "## 답글 말투" rules when it has them
  const replyPersona = recipe ? [card.replyPersona, card.reply].filter(Boolean).join('\n\n') : null
  // the checks on a written reply: shorten once if over 80 characters, then the rule checks and the two checks above
  const finish = async (k, text) => {
    if (chars(text) > MAX_REPLY_CHARS) {
      const s = replyText(await claude(WRITER, threadShorten(t, text)).catch(() => ''))
      if (s) text = s
    }
    const rules = ruleIssues(text, t, allowed)
    const why = rules.length ? rules : await check(text)
    return { type: k, text, chars: chars(text), issues: threadIssues(text), ...(why.length ? { dropped: why } : {}) }
  }
  // one draft: write (told what the dropped drafts failed for, from the second round on), keep only what is inside <reply>,
  // then the checks. Anything that fails is dropped with its reasons.
  const one = async (k, n, feedback = '') => {
    const raw = await claude(WRITER, recipe ? threadRecipeReply(t, defs[k], examples(k, n), block, replyPersona, feedback) : threadReplyPrompt(t, defs[k], examples(k, n), block, card, feedback))
    const text = replyText(raw)
    if (text === null) return { type: k, text: raw.trim(), dropped: ['<reply> 안에 쓴 답글이 없음'] }
    return finish(k, text)
  }
  const same = (s) => s.replace(/[\s\p{P}\p{S}]+/gu, '')
  const kept = [], dropped = []
  let todo = kinds.map((k, i) => [k, i])
  for (let round = 1; round <= 2 && todo.length; round++) {
    log(round === 1 ? `댓글 종류: ${intent}. 답글 ${todo.length}개를 쓰는 중이에요(${todo.map(([k]) => k).join(', ')})...` : '검사에 걸린 답글을 한 번 더 써요...')
    const feedback = round === 1 ? '' : retryNote('답글', dropped.slice(-3).map((d) => ({ text: d.text, why: d.dropped })))
    const out = await Promise.all(todo.map(([k, i]) => one(k, i + (round - 1) * 3, feedback)))
    // the same reply twice gives the assistant nothing to choose from (2026-12-08: 4 of 15 cases had a twin)
    for (const d of out) {
      if (!d.dropped && kept.some((x) => same(x.text) === same(d.text))) d.dropped = ['앞 답글과 같음']
      ;(d.dropped ? dropped : kept).push(d)
    }
    // a second round only when fewer than 2 drafts passed, and only for the types that were dropped
    todo = kept.length < 2 ? todo.filter((_, i) => out[i].dropped) : []
  }
  // Still nothing (2026-12-08: 2 of 40 comments): one last, plain try that sees every dropped draft and why, which may
  // also answer with a reason not to reply. Either a draft that passed every check, or an explicit skip with the reason.
  let skip = null
  if (!kept.length) {
    log('모두 검사에 걸려서 가장 짧고 안전한 답글을 한 번 더 써요...')
    const failed = dropped.slice(-6).map((d) => ({ text: d.text, why: d.dropped }))
    const raw = await claude(WRITER, threadSafeReply(t, replyPersona, failed)).catch(() => '')
    const no = raw.match(/<skip>([\s\S]*?)<\/skip>/i)?.[1].trim()
    const text = replyText(raw)
    if (text && !no) {
      const d = await finish('safe', text)
      if (d.dropped) dropped.push(d)
      else kept.push(d)
    }
    if (!kept.length) {
      const reasons = [...new Set(dropped.flatMap((d) => d.dropped))]
      skip = no
        ? { by: 'writer', reason: no }
        : { by: 'checks', reason: `쓴 답글 ${dropped.length}개가 모두 검사에 걸렸어요(${reasons.slice(0, 3).join(' / ')}). 이 댓글에는 답하지 않는 게 좋겠어요.` }
    }
  }
  if (recipe) {
    // the recipe's pick: Haiku picks the one that reads most like a real Threads user, among the drafts that passed
    kept.sort((a, b) => a.chars - b.chars)
    if (kept.length > 1) {
      const a = await claude('haiku', threadRecipePick(t, kept.map((d) => d.text), block)).catch(() => '1')
      const k = Math.min(kept.length, Math.max(1, parseInt(a.match(/\d+/)?.[0] ?? '1'))) - 1
      kept.unshift(...kept.splice(k, 1))
    }
  } else {
    // the recommended draft first: the shortest one of the type that best fits the comment, then the rest, shortest first
    kept.sort((a, b) => (b.type === kinds[0]) - (a.type === kinds[0]) || a.chars - b.chars)
  }
  return { kind: 'thread-reply', platform: 'threads', community: '스레드 ko-ai', persona: card?.name ?? null, intent, sarcastic, pick: kept.length ? 0 : -1, recommended: kept.length ? 0 : -1, drafts: kept, dropped, ...(skip ? { skip } : {}) }
}

// --- the rebuilt reply mode (2026-12-08) ---
// "저도 잘 모르겠어요" had become a tic (18 of 134 dalsu drafts): a reply that only says it doesn't know is dropped; a
// short reaction or a skip does better. So is a question answered with a question ("3단계라는 건 어디서 보신 거예요?"),
// and a reply that copies the comment back ("그러게요 결재 줄까지 있네요 ㅎㅎ" to "결재 줄까지 있네요 ㅎㅎ").
const DONT_KNOW = /모르겠|잘\s?몰라|몰라요|모름(?![가-힣])|모르는\s?부분/
// the same dodge in other words: "원문엔 없음", "원문에 안 나와 있어요" (7 of 30 영수 replies to our comments, 2026-12-08)
const NOT_IN_SOURCE = /(?:원문|원글|글|공고|기사|영상)(?:에|엔|에는|에도|에서도?)\s?(?:안\s?나와|없|안\s?적혀|안\s?나오|나와\s?있지\s?않|언급이?\s?없)|안\s?나와(?:서|\s?있)|나와\s?있지\s?않/
// witness endings: the account saw or used it itself ("그래도 2.25달러 치곤 할 만하던데")
const WITNESS = /던데|더라|더군|더라고|더라구/
const squash = (s) => String(s).replace(/[\s\p{P}\p{S}ㅋㅎㅠㅜ]+/gu, '')
function echoes(text, comment) {
  const a = squash(text), b = squash(comment)
  for (let i = 0; i + 8 <= a.length; i++) if (b.includes(a.slice(i, i + 8))) return true
  return false
}
const TYPE_KO = { answer: '짧은 답', 'one-liner': '한마디', agree: '맞장구', joke: '농담', thanks: '고맙다는 말', disagree: '바로잡는 말', 'question-back': '되묻기', anecdote: '자기 얘기', 'side-point': '딴 얘기', complaint: '불평' }

// real: real author replies ({comment, body, type, intent, literal}). The comment's kind picks what real authors do with
// that kind of comment: three reply types drawn at their measured rates (with replacement, so a common type comes up
// more), each draft shown real replies to the same kind of comment, of its type first. The first draft that passes every
// check is the recommended one, so the recommended type follows the real rates. The persona card's voice goes on top, and
// every check of the older mode still runs.
async function threadReact(t, card, real) {
  const kind = COMMENT_KINDS.includes(t.intent) && t.intent !== 'other' ? t.intent
    : await claude('haiku', COMMENT_KIND(t)).then((a) => COMMENT_KINDS.find((k) => new RegExp(`^\\W*${k}\\b`, 'i').test(a)) ?? 'other', () => 'other')
  const sarcastic = kind === 'sarcasm' || kind === 'insult'
  // samples: no replies where the author tells their own story (an account that only relays has none to tell)
  const safe = real.filter((c) => !OWN_STORY.test(c.body) && c.type !== 'anecdote')
  const same = real.filter((c) => c.intent === kind)
  const base = same.length >= 8 ? same : real
  const rates = Object.fromEntries((REACT_KINDS[kind] ?? REACT_KINDS.other)
    .map((k) => [k, base.filter((c) => c.type === k).length / base.length])
    .filter(([k, v]) => v > 0 && safe.filter((c) => c.type === k).length >= 2))
  if (!Object.keys(rates).length) rates['one-liner'] = 1
  const r = rng(`${t.post}\n${t.comment}`)
  const draw = () => { let x = r() * Object.values(rates).reduce((a, b) => a + b, 0); for (const [k, v] of Object.entries(rates)) { x -= v; if (x <= 0) return k } return Object.keys(rates)[0] }
  const kinds = [draw(), draw(), draw()]
  // what the writer is told about real authors: the top types for this kind of comment. Not how often they answer a
  // question literally (3 in 4 on 2026-12-08): they know their own answers, and an account that only relays does not.
  const count = base.reduce((m, c) => ((m[c.type] = (m[c.type] ?? 0) + 1), m), {})
  const stats = `${Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${TYPE_KO[k] ?? k} ${Math.round((100 * n) / base.length)}%`).join(', ')}야`
  const examples = (k, n) => {
    const rot = (xs) => { const s = xs.length ? (n * 5) % xs.length : 0; return [...xs.slice(s), ...xs.slice(0, s)] }
    const xs = [...rot(safe.filter((c) => c.intent === kind && c.type === k)), ...rot(safe.filter((c) => c.intent === kind && c.type !== k)), ...rot(safe.filter((c) => c.intent !== kind && c.type === k))]
    return [...new Set(xs)].slice(0, 8).map((c) => `댓글: ${c.comment.slice(0, 160)}\n답글: ${c.body.slice(0, 200)}`)
  }
  const persona = !card
    ? '너는 스레드에서 해외 AI 소식을 한국어로 옮겨 전하는 계정을 운영하고 있고, 지금 네 글에 달린 댓글에 답글을 다는 중이야. 이 계정은 남의 소식을 옮기기만 해서 겪은 일이나 써 본 것이 없어. 말투는 댓글을 따라가: 반말 댓글에는 반말, 그 밖에는 해요체.'
    : card.style === 'recipe' ? [card.replyPersona, card.reply].filter(Boolean).join('\n\n')
    : `너는 스레드에서 이런 계정을 운영하고 있어: ${card.persona}\n지금 네 글에 달린 댓글에 답글을 다는 중이야.\n\n답글 말투:\n${card.reply}${card.never ? `\n${card.never}` : ''}`
  const allowed = [t.post, t.source_text ?? '', ...t.context, t.comment].join('\n')
  const handles = [...String(t.source_text ?? '').matchAll(/(?:글쓴이|[A-Za-z]+ [A-Za-z]+)[ \t]*\(([A-Za-z0-9_.]{3,30})[,)]/g)].map((m) => m[1])
  const json = (x) => JSON.parse(x.slice(x.indexOf('{'), x.lastIndexOf('}') + 1))
  const check = async (text) => {
    try {
      const [a, s] = await Promise.all([claude('sonnet', REPLY_ADDED(t, text)).then(json), claude('sonnet', SELF_CLAIM(t, text)).then(json)])
      const why = (a.added ?? []).filter(Boolean).map((x) => `원문에 없는 내용: ${x}`)
      if (a.banmal === true && sarcastic) why.push('비꼬는 댓글에 반말')
      for (const x of (s.self ?? []).filter(Boolean)) why.push(`계정 주인의 습관이나 경험: ${x}`)
      if (s.undercut === true) why.push('내 글을 스스로 깎음')
      if (s.shared === true) why.push('댓글 쓴 사람의 경험에 같은 처지인 것처럼 맞장구침')
      return why
    } catch { return ['검사하지 못함'] }
  }
  const finish = async (k, text) => {
    if (chars(text) > MAX_REPLY_CHARS) {
      const s = replyText(await claude(WRITER, threadShorten(t, text)).catch(() => ''))
      if (s) text = s
    }
    const rules = ruleIssues(text, t, allowed)
    if (DONT_KNOW.test(text)) rules.push('모른다는 말(대신 짧은 반응이나 건너뛰기)')
    if (NOT_IN_SOURCE.test(text)) rules.push('원문에 없다는 말(대신 짧은 반응이나 건너뛰기)')
    if (WITNESS.test(text)) rules.push('직접 보거나 써 본 것 같은 말(~던데, ~더라)')
    if (kind === 'question' && /\?|궁금/.test(text)) rules.push('질문에 되묻거나 나도 궁금하다는 말')
    if (echoes(text, t.comment)) rules.push('댓글 말을 되풀이함')
    // the source author's handle as the notes write it ("글쓴이(gregisenberg)"): never in a reply, as in posts
    for (const h of handles) if (text.toLowerCase().includes(h.toLowerCase())) rules.push(`원문 계정 아이디: ${h}`)
    const why = rules.length ? rules : await check(text)
    return { type: k, text, chars: chars(text), issues: threadIssues(text), ...(why.length ? { dropped: why } : {}) }
  }
  const one = async (k, n, feedback = '') => {
    const raw = await claude(WRITER, threadReactReply(t, kind, reactTypes[k], stats, examples(k, n), block, persona, feedback))
    const text = replyText(raw)
    if (text === null) return { type: k, text: raw.trim(), dropped: ['<reply> 안에 쓴 답글이 없음'] }
    return finish(k, text)
  }
  const twin = (s) => s.replace(/[\s\p{P}\p{S}]+/gu, '')
  const kept = [], dropped = []
  let todo = kinds.map((k, i) => [k, i])
  for (let round = 1; round <= 2 && todo.length; round++) {
    log(round === 1 ? `댓글 종류: ${kind}. 답글 ${todo.length}개를 쓰는 중이에요(${todo.map(([k]) => k).join(', ')})...` : '검사에 걸린 답글을 한 번 더 써요...')
    const feedback = round === 1 ? '' : retryNote('답글', dropped.slice(-3).map((d) => ({ text: d.text, why: d.dropped })))
    const out = await Promise.all(todo.map(([k, i]) => one(k, i + (round - 1) * 3, feedback)))
    for (const d of out) {
      if (!d.dropped && kept.some((x) => twin(x.text) === twin(d.text))) d.dropped = ['앞 답글과 같음']
      ;(d.dropped ? dropped : kept).push(d)
    }
    todo = kept.length < 2 ? todo.filter((_, i) => out[i].dropped) : []
  }
  let skip = null
  if (!kept.length) {
    log('모두 검사에 걸려서 짧은 반응을 한 번 더 써요...')
    const raw = await claude(WRITER, threadReactSafe(t, persona, dropped.slice(-6).map((d) => ({ text: d.text, why: d.dropped })))).catch(() => '')
    const no = raw.match(/<skip>([\s\S]*?)<\/skip>/i)?.[1].trim()
    const text = replyText(raw)
    if (text && !no) {
      const d = await finish('safe', text)
      ;(d.dropped ? dropped : kept).push(d)
    }
    if (!kept.length) {
      const reasons = [...new Set(dropped.flatMap((d) => d.dropped))]
      skip = no ? { by: 'writer', reason: no } : { by: 'checks', reason: `쓴 답글 ${dropped.length}개가 모두 검사에 걸렸어요(${reasons.slice(0, 3).join(' / ')}). 이 댓글에는 답하지 않는 게 좋겠어요.` }
    }
  }
  return { kind: 'thread-reply', platform: 'threads', community: '스레드 ko-ai', mode: 'real-replies', persona: card?.name ?? null, intent: kind, sarcastic, types: kinds, pick: kept.length ? 0 : -1, recommended: kept.length ? 0 : -1, drafts: kept, dropped, ...(skip ? { skip } : {}) }
}

// Blocking rules for a Threads post (2026-12-08 review): a body over 150 characters, a part over 480, an @mention or
// the source author's handle, a link or hashtag, and the writer sounding like they saw or used it themselves
// ("묻더라고요", "봤는데", "저도"). A post that breaks one is written again, never handed out.
const FIRST_PERSON = /봤는데|봤어요|봤더니|보니까|써\s?봤|써\s?보니|해\s?봤|(?:^|[^가-힣])(?:저도|제가|저는|나도|내가)(?![가-힣])|더라고|더라구|더군요|던데요/
// the recipe posts retell what the source did ("Astra로 확인해 보니까 그렇게 나왔대"), which the words above can't tell
// from the writer's own doing: for them the rule keeps only the first-person words and the witness endings, and the
// Sonnet check (ADDED: the writer's own situation) judges the rest
const FIRST_PERSON_RECIPE = /(?:^|[^가-힣])(?:저도|제가|저는|나도|내가)(?![가-힣])|더라고|더라구|더군요|던데요/
// The template guard for posts (2026-12-08, the 카피 test; prompts.mjs postGuard). Credit lines are cut, not blocked: the
// source goes in the first reply. A post is written again when it uses a signature line it wasn't given, more than one,
// three or more ~임/~함 line ends, or the notes' planned angle word for word.
const CREDIT = /(?:^|[.。!?]\s*|\n)\s*(?:원글|원문|원본|출처|논문|영상|만든\s?사람|섬\s?주소|링크)[^\n.]{0,12}답글에[^\n]{0,6}$/
function noCredit(text) {
  let t = String(text ?? '').trim()
  for (let i = 0; i < 3 && CREDIT.test(t); i++) t = t.replace(CREDIT, '').trim()
  return t
}
const flat = (s) => String(s).replace(/[\s\p{P}\p{S}]+/gu, '')
const lastLine = (body) => body.trim().split('\n').filter((l) => l.trim()).at(-1) ?? ''
const GENERIC_DEVICES = [
  { name: 'A가 아니라 B 결론', test: (body) => /아니라|아니고\s/.test(lastLine(body)) },
  { name: '평소의 N배', test: (body) => /평소(?:의|보다)?\s?[\d.,]+\s?배|평소\s?대비|중앙값/.test(body) },
  { name: '본인 피셜', test: (body) => /본인\s?피셜/.test(body) },
]
const EUM = /(?:임|함|음|됨|김|짐|봄|옴|줌|씀|냄|남|있음|없음)[\s.!?~…ㅋㅎㅠ]*$/
const ANGLE = /^[ \t]*-?[ \t]*(?:각도|앵글|angle|기획)[^\n:：]{0,30}[:：][ \t]*(.+)$/im
// the card's stamp line ("영수증: 본인 피셜") is left out of the device test and of the 150-character cap
const BEFORE_STAMP_MAX = 150
function core(body, stamp) {
  const ls = body.trim().split('\n')
  const last = ls.at(-1)?.trim() ?? ''
  return stamp && last.startsWith(stamp) ? ls.slice(0, -1).join('\n').trim() : body.trim()
}
// a line that only says who posted it or when ("○○가 12월 7일 올린 글임")
const FILLER = /^[^\n]{0,30}(?:\d{1,2}월\s?\d{1,2}일|어제|오늘|그저께|방금|며칠 전)[^\n]{0,12}(?:올린|쓴|게시한|남긴|공유한)\s?(?:글|영상|트윗|스레드|포스트)(?:임|이래|이에요|입니다|이라고\s?함)?[.\s]*$/m
// won amounts: one, rounded (not "7조 5,600억 원", "1,233만 원")
const WON = /\d[\d,.]*\s?(?:조|억|만|천)?\s?(?:\d[\d,]*\s?(?:억|만|천)\s?)?원/g
const UNROUNDED = /\d+\s?조\s?\d[\d,]*\s?억|\d+\s?억\s?\d[\d,]{2,}\s?만|\d{1,3}(?:,\d{3})+\s?(?:만\s?)?원/
function templateIssues(body, devices, allowed, angle, stamp = null, notes = '') {
  const out = []
  const c = core(body, stamp)
  if (chars(c) > BEFORE_STAMP_MAX) out.push(`끝 줄 앞 ${chars(c)}자(${BEFORE_STAMP_MAX}자 넘음)`)
  if (FILLER.test(c)) out.push(`누가 언제 올렸는지만 말하는 줄: ${c.match(FILLER)[0].trim()}`)
  const won = (c.match(WON) ?? []).filter((w) => !String(notes).includes(w.trim()))
  if (won.length > 1) out.push(`원으로 바꾼 금액 ${won.length}개(첫 숫자 하나만)`)
  if (won.some((w) => UNROUNDED.test(w))) out.push('반올림 안 한 원화 금액')
  const used = devices.filter((d) => d.test(c))
  for (const d of used) if (d !== allowed) out.push(`입버릇: ${d.name}(이번 글에는 안 씀)`)
  const eum = body.split('\n').filter((l) => l.trim() && EUM.test(l.trim())).length
  if (eum >= 3) out.push(`~임·~함으로 끝난 줄 ${eum}개(두 줄까지)`)
  if (angle) {
    const a = flat(angle), b = flat(body)
    for (let i = 0; i + 10 <= a.length; i++) if (b.includes(a.slice(i, i + 10))) { out.push('메모의 각도 줄을 그대로 옮김'); break }
  }
  return out
}

function postRuleIssues(parts, handles, bodyMax = POST_BODY_MAX, firstPerson = FIRST_PERSON) {
  const out = []
  const [body, ...more] = parts
  if (!body) return ['<body> 안에 쓴 본문이 없음']
  if (chars(body) > bodyMax) out.push(`본문 ${chars(body)}자(${bodyMax}자 넘음)`)
  more.forEach((m, i) => { if (chars(m) > POST_PART_MAX) out.push(`이어지는 글 ${i + 1}: ${chars(m)}자(${POST_PART_MAX}자 넘음)`) })
  const all = parts.join('\n')
  if (/https?:\/\/|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr)\b/i.test(all)) out.push('링크')
  if (/(^|[^\w.])@[\w.]{2,}/.test(all)) out.push('@멘션')
  for (const h of handles) if (new RegExp(`(^|[^\\w])${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w]|$)`, 'i').test(all)) out.push(`계정 아이디: ${h}`)
  if (/(^|\s)#[^\s#]/.test(all)) out.push('해시태그')
  const fp = all.match(firstPerson)
  if (fp) out.push(`직접 본 것 같은 말: ${fp[0].trim()}`)
  return out
}

// Dates in the notes are often UTC (copied from an API); a Korean post must say the Korean date (2026-12-08 영수 test: 2
// of 5 posts were a day off). ISO and "UTC" timestamps become KST before the writer or the fact check sees the notes.
function kstDates(text) {
  const iso = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s?(?:Z|UTC|\+00:?00)/gi
  return String(text).replace(iso, (_, y, mo, d, h, mi) => {
    const t = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi) + 9 * 3600e3)
    return `${t.getUTCFullYear()}년 ${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}(한국 시간)`
  })
}

async function threadsPost(name, title, notes) {
  notes = kstDates(notes)
  // threads/ko-ai, or threads/<niche-slug> (threads/marketing, threads/indie, ...): the slug only names the community;
  // what the account talks about and its sample pools come from the card (`niche`, `post_samples`)
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) fail('스레드는 threads/ko-ai나 threads/<분야>(영문 소문자, 숫자, -)로 써 주세요.')
  // one line of background the reader needs: --background, or a "배경:" line in the notes
  let background = flag('--background')?.trim() || null
  const bl = notes.match(/^[ \t]*-?[ \t]*배경[ \t]*[:：][ \t]*(.+)$/m)
  if (bl) { background ??= bl[1].trim(); notes = notes.replace(bl[0], '').replace(/\n{3,}/g, '\n\n').trim() }
  if (await political(title, `${notes}\n${background ?? ''}`)) fail('정치 글로 보여요. community-humanizer는 정치 글은 쓰지 않아요.')
  const card = flag('--persona') === 'none' ? null : loadPersona(flag('--persona') ?? DEFAULT_PERSONA)
  const recipe = card?.style === 'recipe'
  // the card's example posts, without any that relay the same source as this post (its key in the title or notes)
  const own = examplesFor(card, title, notes)
  // samples: the recipe takes six real Korean Threads AI posts of 250 characters or fewer (relay posts, then explainers,
  // most liked first; scripts/threads-recipe-samples.mjs), as the measured post prompt took six real posts of the board;
  // a recipe card with three or more example posts of its own takes those instead (up to ten). Other cards: the card's
  // example posts, then short relay and explainer posts (scripts/threads-post-samples.mjs); the old account samples only
  // when neither exists
  // A card may name its own real-post file (`post_samples`); the AI pools are the fallback. Credit lines ("원글은 답글에")
  // are taken out of every sample, since posts no longer carry one.
  const ownFirst = recipe && own.length >= 3
  const pool = (f) => cacheFile(card?.postSamples ?? f).map((p) => (typeof p === 'string' ? p : p.text)).filter(Boolean)
  let samples = (ownFirst ? [...new Set(own)].slice(0, 10)
    : recipe ? [...new Set([...own, ...pool('threads-ko-ai-recipe.posts.json')])].filter((x) => [...x].length <= 250).slice(0, 6)
    : [...new Set([...own, ...pool('threads-ko-ai-relay.posts.json')])].slice(0, 15)).map(noCredit).filter(Boolean)
  if (samples.length < 3 && !recipe) {
    const pf = join(CACHE, 'threads-ko-ai.posts.json')
    samples = !refresh && existsSync(pf) && Date.now() - statSync(pf).mtimeMs < 7 * 864e5 ? JSON.parse(readFileSync(pf, 'utf8')) : await threads.posts(log, { refresh }).catch((e) => fail(e.message))
    writeFileSync(pf, JSON.stringify(samples))
  }
  if (samples.length < 3) fail('배울 실제 스레드 글이 아직 부족해요.')
  // the source author's handle, as the notes write it ("글쓴이(handle)", "Name Surname(handle)"): never in the post
  // A handle that is also the company's name in the headline ("Cohere, ... 공개" by cohere) is a name, not a handle.
  const handles = [...notes.matchAll(/(?:글쓴이|[A-Za-z]+ [A-Za-z]+)[ \t]*\(([A-Za-z0-9_.]{3,30})[,)]/g)].map((m) => m[1]).filter((h) => !title.toLowerCase().includes(h.toLowerCase()))
  const facts = background ? `${notes}\n배경: ${background}` : notes
  // the writer's own experience or credentials (blocks; RELAY_SELF, which lets reactions and opinions through) and a relay
  // check (any news fact the notes don't support: write again, then report)
  const one = async (prompt) => { try { const r = await claude('sonnet', prompt); return JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)).added.filter(Boolean) } catch { return null } }
  const max = card?.postMax ?? (recipe ? RECIPE_POST_MAX : POST_BODY_MAX)
  const firstPerson = recipe ? FIRST_PERSON_RECIPE : FIRST_PERSON
  // the template guard: the card's signature lines plus the generic ones, at most one per post and none in about 2 posts
  // of 3; a closing move drawn per post; the notes' planned angle ("각도: ...") as direction only
  const r = rng(`${title}\n${notes}`)
  const devices = [...GENERIC_DEVICES, ...(card?.devices ?? []).map((d) => ({ name: d, test: (body) => flat(body).includes(flat(d)) }))]
  const allowed = devices.length && r() < 1 / 3 ? devices[Math.floor(r() * devices.length)] : null
  // separate streams: the shared one drew the same closing for 13 of 22 posts
  const closing = CLOSINGS[Math.floor(rng(`closing\n${title}\n${notes}`)() * CLOSINGS.length)]
  const rc = rng(`credit\n${title}\n${notes}`)
  const credit = rc() < 0.5 ? CREDIT_LINES[Math.floor(rc() * CREDIT_LINES.length)] : null
  const angle = notes.match(ANGLE)?.[1]?.trim() ?? null
  const guard = postGuard({ allowed: allowed?.name ?? null, banned: devices.filter((d) => d !== allowed).map((d) => d.name), closing, angle })
  const checkPost = async (t) => {
    t.parts = t.parts.map(noCredit).filter(Boolean)
    t.blocked = postRuleIssues(t.parts, handles, max, firstPerson)
    if (t.parts[0]) t.blocked.push(...templateIssues(t.parts[0], devices, allowed, angle, card?.stamp ?? null, facts))
    if (t.blocked.length) return t
    const all = t.parts.join('\n\n')
    const [self, relay] = await Promise.all([one(RELAY_SELF(title, facts, all)), one(RELAY_ADDED(title, facts, all))])
    if (self?.length) { t.blocked = self.map((x) => `글쓴이가 겪은 일처럼 쓴 말: ${x}`); t.quotes = self }
    t.notInNotes = self === null && relay === null ? null : relay ?? []
    return t
  }
  const tries = []
  for (let n = 1; n <= 3; n++) {
    log(n === 1 ? '글을 쓰는 중이에요...' : '규칙이나 사실 검사에 걸려서 한 번 더 써요...')
    // from the second try on, the writer is told what the try before it was blocked for or added
    const last = tries.at(-1)
    const feedback = last ? retryNote('글', [{ text: last.parts.join('\n'), why: [...last.blocked, ...(last.notInNotes ?? []).map((x) => `메모에 없는 내용: ${x}`)] }]) : ''
    const raw = await claude(WRITER, recipe ? threadRecipePost(title, notes, samples, block, card.postPersona, background, { rules: card.post, own: ownFirst, feedback: guard + feedback, niche: card.niche }) : threadsPostPrompt(title, notes, samples, block, card, background, guard + feedback))
    let body = [...raw.matchAll(/<body>([\s\S]*?)<\/body>/gi)].pop()?.[1].trim() ?? ''
    const more = recipe ? [] : [...raw.matchAll(/<more>([\s\S]*?)<\/more>/gi)].map((m) => m[1].trim()).filter(Boolean).slice(0, 2)
    if (body && (chars(body) > max || chars(core(body, card?.stamp ?? null)) > BEFORE_STAMP_MAX)) {
      const target = Math.min(max, BEFORE_STAMP_MAX + chars(body) - chars(core(body, card?.stamp ?? null)))
      const s = [...(await claude(WRITER, recipe ? threadRecipeShorten(facts, body, target) : threadsPostShorten(facts, body)).catch(() => '')).matchAll(/<body>([\s\S]*?)<\/body>/gi)].pop()?.[1].trim()
      if (s) body = s
    }
    const t = await checkPost({ parts: [body, ...more], blocked: [], notInNotes: null })
    tries.push(t)
    if (!t.blocked.length && t.notInNotes?.length === 0) break
  }
  let ok = tries.filter((t) => !t.blocked.length).sort((a, b) => (a.notInNotes?.length ?? 99) - (b.notInNotes?.length ?? 99))[0]
  // Every try blocked (2026-12-08: 2 of 18 posts): take the try with the fewest problems, drop the lines that carry them
  // (the quoted words, a link, @mention, hashtag, handle or first-person word) and check what is left once more. Either a
  // post that passed every check, or an explicit skip with the reason.
  let repaired = false
  if (!ok) {
    const best = [...tries].filter((t) => t.parts[0]).sort((a, b) => a.blocked.length - b.blocked.length)[0]
    if (best) {
      const bad = (l) => (best.quotes ?? []).some((q) => q && (l.includes(q) || q.includes(l.trim()))) || firstPerson.test(l) || /https?:\/\/|www\.|(^|[^\w.])@[\w.]{2,}|(^|\s)#[^\s#]/.test(l) || handles.some((h) => l.toLowerCase().includes(h.toLowerCase()))
      const parts = best.parts.map((p) => p.split('\n').filter((l) => !bad(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim()).filter(Boolean)
      if (parts[0] && parts[0].split('\n').filter((l) => l.trim()).length >= 2 && parts.join('\n') !== best.parts.join('\n')) {
        log('모두 걸려서 문제 된 줄을 빼고 한 번 더 검사해요...')
        const t = await checkPost({ parts, blocked: [], notInNotes: null })
        if (!t.blocked.length) { ok = t; repaired = true }
      }
    }
  }
  const base = { kind: 'post', platform: 'threads', community: `스레드 ${name}`, niche: card?.niche ?? 'AI', title, persona: card?.name ?? null, background, template: { device: allowed?.name ?? null, closing, credit } }
  if (!ok) {
    const reasons = [...new Set(tries.flatMap((t) => t.blocked))]
    return { ...base, pick: -1, drafts: [], blocked: tries.at(-1).blocked, rejected: tries.map((t) => ({ parts: t.parts, blocked: t.blocked })), skip: { by: 'checks', reason: `쓴 글 ${tries.length}개가 모두 규칙 검사에 걸렸어요(${reasons.slice(0, 3).join(' / ')}). 메모를 줄이거나 이 소식은 넘겨 주세요.` } }
  }
  // the credit line goes on after every check, so it never counts against the length caps
  if (credit && chars(`${ok.parts.at(-1)}\n${credit}`) <= POST_PART_MAX) ok.parts[ok.parts.length - 1] = `${ok.parts.at(-1)}\n${credit}`
  const text = ok.parts.join('\n\n')
  return { ...base, pick: 0, drafts: [{ type: 'post', text: ok.parts[0], parts: ok.parts, chars: ok.parts.map(chars), issues: threadIssues(text), ...(repaired ? { repaired: true } : {}) }], notInNotes: ok.notInNotes, tries: tries.length, attempts: tries.map((t) => ({ parts: t.parts, blocked: t.blocked, notInNotes: t.notInNotes })) }
}

// --- thread-comment (2026-12-09, not measured yet): a first comment under someone else's Korean Threads post, for the
// growth stage where a manager comments, likes and follows by hand. The seat differs from thread-reply (a stranger in the
// comments, not the author answering), so the voice comes from real comments people left under Korean Threads posts and
// the card's "## 댓글 페르소나"; the safety layers are the reply ones pointed at the post: the political guard, no
// invented experience, the fact check against the post text, no links or @mentions, short, and a skip when nothing fits.
// Input: { post: "<their post text>", author?: "<handle, only shown to the writer>", point?: "<optional>" }
// A comment that only says a stock compliment fails ("좋은 글 감사합니다"): it must react to something in the post.
const STOCK_PRAISE = /좋은\s?(?:글|정보|내용|말씀)|(?:글|정보)\s?감사|감사(?:합니다|해요|드려요|드립니다)|잘\s?(?:보고|읽고)\s?(?:갑니다|가요)|유익(?:하네요|해요|합니다|한)|공감(?:합니다|해요|하고\s?갑니다|이요)|응원(?:합니다|해요|할게요)|멋지(?:네요|세요|십니다)|대단하(?:네요|세요|십니다)|최고(?:예요|입니다|네요)|화이팅|파이팅|좋네요|좋아요/g
const COMMENT_SELF = /(?:^|[^가-힣])(?:저도|저는|제가|저희|나도|내가|난|우리\s?(?:회사|팀|집|애|가게))(?![가-힣])|던데|더라|더군|써\s?봤|써\s?보니|해\s?봤|가\s?봤|사\s?봤|먹어\s?봤/
const PROMO = /팔로우|맞팔|선팔|제\s?(?:글|계정|프로필)|프사|디엠|DM|구독\s?(?:부탁|해\s?주)/i
const COMMENT_SOFT_MAX = 65, COMMENT_MAX = 85 // real replies under the test posts averaged 49 characters (12/9)
// a comment that opens by restating the post ("14일 넘게 혼자 돌았다니, …"): the judges' first AI tell on 12/9
const RESTATE_OPEN = /^[^\n]{2,40}?(?:라니|다니|이라니|는\s?거면|인\s?거면)(?:[,.!…]|\s)/
// 반말 vs 존댓말 by sentence endings (the same rule targets.ts uses to count the replies under a post); null: can't tell
const POLITE_END = /(?:요|니다|니까|세요|셔요|죠|군요|네요|예요|에요|해용|여요|용|습니다|십니다|시죠|할게요|께요)[\s~!?.…ㅎㅋㅠㅜ^♡😂🤣😊👍🙏👀✨🥲🫠]*$/
const PLAIN_END = /(?:다|어|아|야|지|네|냐|니|자|라|래|해|게|걸|군|나|까|임|함|음|됨|듯|ㅋ|ㅎ|ㅠ|ㅜ|거|데|고|노|누|당|징|셈|각|삼|쟈|쥬|뎅|넹)[\s~!?.…ㅎㅋㅠㅜ^♡😂🤣😊👍🙏👀✨🥲🫠]*$/
function commentRegister(text) {
  const sents = String(text).split(/\n|(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => /[가-힣]/.test(x))
  let p = 0, b = 0
  for (const x of sents) { if (POLITE_END.test(x)) p++; else if (PLAIN_END.test(x)) b++ }
  return !p && !b ? null : p >= b ? 'jondaet' : 'banmal'
}
function copiesPost(text, post, n = 9) {
  const a = squash(text), b = squash(post)
  for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return true
  return false
}
async function threadComment() {
  const f = flag('--input')
  if (!f) fail(USAGE)
  let t
  try { t = JSON.parse(readFileSync(f, 'utf8')) } catch { fail(`--input 파일을 JSON으로 읽지 못했어요: ${f}`) }
  if (!t.post) fail('--input JSON에는 "post"(댓글을 달 남의 글)가 있어야 해요.')
  // optional: other people's replies already under the post, and the register most of them use (banmal | jondaet)
  t.replies = (Array.isArray(t.replies) ? t.replies : []).map((r) => String(r?.text ?? r)).filter(Boolean)
  if (!['banmal', 'jondaet'].includes(t.register)) t.register = null
  const card = flag('--persona') === 'none' ? null : loadPersona(flag('--persona') ?? DEFAULT_PERSONA)
  const base = { kind: 'thread-comment', platform: 'threads', community: '스레드', persona: card?.name ?? null }
  // a political post gets no comment at all; for a batch caller this is a skip, not an error
  if (await threadPolitical(t.post)) return { ...base, pick: -1, recommended: -1, drafts: [], dropped: [], skip: { by: 'guard', reason: '정치 글로 보여요' } }
  const niche = card?.niche ?? 'AI'
  const persona = card?.commentPersona
    ? [card.commentPersona, card.comment].filter(Boolean).join('\n\n')
    : `너는 스레드에서 ${niche} 얘기를 좋아하는 사람이고, 지금은 다른 사람이 쓴 글을 보다가 댓글을 하나 다는 중이야. 글쓴이와는 모르는 사이야. 담담하게, 애써서 쓰지 않고, 누굴 설득하려고 하지도 않아.`
  // real comments people left under Korean Threads posts, without the ones that tell the commenter's own story
  const mapKind = { question: 'question', joke: 'joke', praise: 'agree', agree: 'agree', other: 'react', share: 'react' }
  const pool = cacheFile(card?.commentSamples ?? 'threads-ko-replies.v3.json')
    .filter((c) => c.comment && mapKind[c.intent] && chars(c.comment) <= 70 && !COMMENT_SELF.test(c.comment) && !OWN_STORY.test(c.comment) && !/https?:|@\w/.test(c.comment))
    .map((c) => ({ type: mapKind[c.intent], text: c.comment.replace(/\s*\n\s*/g, ' ') }))
  if (pool.length < 20) fail('배울 실제 스레드 댓글이 부족해요(threads-ko-replies.v3.json). scripts/threads-reply-samples.mjs로 먼저 만들어 주세요.')
  const r = rng(t.post)
  const draw = (rates) => { let x = r() * Object.values(rates).reduce((a, b) => a + b, 0); for (const [k, v] of Object.entries(rates)) { x -= v; if (x <= 0) return k } return Object.keys(rates)[0] }
  const first = draw(COMMENT_RATES)
  const kinds = [first, draw(Object.fromEntries(Object.entries(COMMENT_RATES).filter(([k]) => k !== first)))]
  const examples = (k, n) => {
    const rot = (xs) => { const s = xs.length ? (n * 5) % xs.length : 0; return [...xs.slice(s), ...xs.slice(0, s)] }
    return [...rot(pool.filter((c) => c.type === k)), ...rot(pool.filter((c) => c.type !== k))].slice(0, 8).map((c) => c.text)
  }
  const json = (x) => JSON.parse(x.slice(x.indexOf('{'), x.lastIndexOf('}') + 1))
  const check = async (text) => {
    try {
      const a = await claude('sonnet', COMMENT_CHECK(t, text)).then(json)
      const why = (a.added ?? []).filter(Boolean).map((x) => `글에 없는 내용: ${x}`)
      for (const x of (a.self ?? []).filter(Boolean)) why.push(`계정의 경험이나 처지: ${x}`)
      if (a.generic === true) why.push('어느 글에나 달 수 있는 말')
      if (a.promo === true) why.push('홍보')
      if (a.unkind === true) why.push('글쓴이나 사연을 놀림')
      if (a.misread) why.push(`글을 잘못 읽음: ${a.misread}`)
      if (a.restates === true) why.push('글 내용을 되짚기만 함')
      return why
    } catch { return ['검사하지 못함'] }
  }
  const finish = async (k, text) => {
    if (chars(text) > COMMENT_SOFT_MAX) {
      const s = replyText(await claude(WRITER, threadCommentShorten(t, text)).catch(() => ''))
      if (s) text = s
    }
    const rules = ruleIssues(text, { comment: t.post, context: [] }, t.post).filter((x) => !/자\(80자 넘음\)$/.test(x))
    if (chars(text) > COMMENT_MAX) rules.push(`${chars(text)}자(${COMMENT_MAX}자 넘음)`)
    if (COMMENT_SELF.test(text)) rules.push('계정의 경험이나 처지(저도, ~던데, 써 봤는데)')
    if (PROMO.test(text)) rules.push('홍보')
    if (/#[^\s#]/.test(text)) rules.push('해시태그')
    if (k !== 'question' && /\?[\sㅋㅎㅠㅜ.~!]*$/.test(text.trim())) rules.push('질문으로 끝남(질문 종류가 아님)')
    if (RESTATE_OPEN.test(text.trim())) rules.push('글을 되짚으며 시작함(~라니, ~다니)')
    if (copiesPost(text, t.post)) rules.push('글 문장을 그대로 옮김')
    if (t.replies.some((r) => copiesPost(text, r))) rules.push('다른 댓글을 그대로 옮김')
    // the room's register (majority of the replies under this post): a comment in the other one is written again
    const reg = commentRegister(text)
    if (t.register && reg && reg !== t.register) rules.push(t.register === 'banmal' ? '이 글 댓글들은 반말인데 존댓말로 씀' : '이 글 댓글들은 존댓말인데 반말로 씀')
    // only a stock compliment: take the stock phrases out and almost nothing is left
    if (chars(text.replace(STOCK_PRAISE, '').replace(/[\s\p{P}\p{S}ㅋㅎㅠㅜ~]+/gu, '')) < 5) rules.push('인사말 같은 칭찬뿐')
    const why = rules.length ? rules : await check(text)
    return { type: k, text, chars: chars(text), issues: threadIssues(text), ...(why.length ? { dropped: why } : {}) }
  }
  let writerSkip = null
  const one = async (k, n, feedback = '') => {
    const raw = await claude(WRITER, threadCommentPrompt(t, commentTypes[k], examples(k, n), block, persona, niche, feedback))
    const no = raw.match(/<skip>([\s\S]*?)<\/skip>/i)?.[1].trim()
    const text = replyText(raw)
    if (!text) { if (no) writerSkip ??= no; return { type: k, text: raw.trim().slice(0, 300), dropped: [no ? `쓰지 않음: ${no}` : '<reply> 안에 쓴 댓글이 없음'] } }
    return finish(k, text)
  }
  const twin = (s) => s.replace(/[\s\p{P}\p{S}]+/gu, '')
  const kept = [], dropped = []
  let todo = kinds.map((k, i) => [k, i])
  for (let round = 1; round <= 2 && todo.length; round++) {
    log(round === 1 ? `댓글 ${todo.length}개를 쓰는 중이에요(${todo.map(([k]) => k).join(', ')})...` : '검사에 걸린 댓글을 한 번 더 써요...')
    const feedback = round === 1 ? '' : retryNote('댓글', dropped.slice(-3).map((d) => ({ text: d.text, why: d.dropped })))
    const out = await Promise.all(todo.map(([k, i]) => one(k, i + (round - 1) * 2, feedback)))
    for (const d of out) {
      if (!d.dropped && kept.some((x) => twin(x.text) === twin(d.text))) d.dropped = ['앞 댓글과 같음']
      ;(d.dropped ? dropped : kept).push(d)
    }
    // both writers saying "don't comment on this" is a skip; otherwise one more round for the dropped types
    if (!kept.length && out.every((d) => d.dropped?.[0]?.startsWith('쓰지 않음'))) break
    todo = kept.length ? [] : todo.filter((_, i) => out[i].dropped)
  }
  let skip = null
  if (!kept.length && !writerSkip) {
    log('모두 검사에 걸려서 짧은 반응을 한 번 더 써요...')
    const raw = await claude(WRITER, threadCommentSafe(t, persona, dropped.slice(-6).map((d) => ({ text: d.text, why: d.dropped })))).catch(() => '')
    const no = raw.match(/<skip>([\s\S]*?)<\/skip>/i)?.[1].trim()
    const text = replyText(raw)
    if (text && !no) { const d = await finish('safe', text); (d.dropped ? dropped : kept).push(d) }
    if (!kept.length) writerSkip = no ?? null
  }
  if (!kept.length) {
    const reasons = [...new Set(dropped.flatMap((d) => d.dropped))]
    skip = writerSkip ? { by: 'writer', reason: writerSkip } : { by: 'checks', reason: `쓴 댓글 ${dropped.length}개가 모두 검사에 걸렸어요(${reasons.slice(0, 3).join(' / ')}).` }
  }
  kept.sort((a, b) => a.chars - b.chars)
  if (kept.length > 1) {
    const a = await claude('haiku', threadCommentPick(t, kept.map((d) => d.text), block)).catch(() => '1')
    const k = Math.min(kept.length, Math.max(1, parseInt(a.match(/\d+/)?.[0] ?? '1'))) - 1
    kept.unshift(...kept.splice(k, 1))
  }
  return { ...base, types: kinds, pick: kept.length ? 0 : -1, recommended: kept.length ? 0 : -1, drafts: kept, dropped, ...(skip ? { skip } : {}) }
}

// measure a community and write communities/<platform>/<name>.json, keeping the rules already written there
async function profile() {
  const to = args[1]
  const sub = to?.match(/^r\/([A-Za-z0-9_]+)$/)?.[1], board = to?.match(/^clien\/([a-z_]+)$/i)?.[1]
  if (!sub && !board) fail('Usage: community-humanizer profile r/<subreddit> | clien/<board>')
  const lang = sub ? 'en' : 'ko'
  const key = sub ? `reddit-${sub.toLowerCase()}` : `clien-${board}`
  const pool = await labelled(key, () => (sub ? reddit.comments(sub, null, log) : clien.comments(board, null, log)))
  const posts = sub ? await reddit.posts(sub, log, 40) : await clien.posts(board, log, 30)
  const community = sub ? `r/${sub}` : `클리앙 ${await clien.boardName(board)}`
  const p = profiles.build({ platform: sub ? 'reddit' : 'clien', name: sub ?? board, community, lang, comments: pool, posts })
  const f = profiles.save(p, sub ? 'reddit' : 'clien', sub ?? board)
  console.log(`Wrote ${f} (${p.comments.n} comments, ${p.posts.n} posts).`)
  console.log(`Next: read ${p.rules.source}, fill in the rules part (does it ban AI-written content? its self-promotion rules?), then open a PR.`)
}

if (cmd === 'profile') { await profile(); process.exit(0) }
if (cmd !== 'reply' && cmd !== 'post' && cmd !== 'thread-reply' && cmd !== 'thread-comment') fail(USAGE)
const res = cmd === 'reply' ? await reply() : cmd === 'thread-reply' ? await threadReply() : cmd === 'thread-comment' ? await threadComment() : await post()
if (res.platform === 'threads') res.credits = threads.credits() // ScrapeCreators credits this run spent, and what is left
if (asJson) console.log(JSON.stringify(res, null, 1))
else if (res.platform === 'threads') {
  const d = res.drafts[res.pick]
  if (d) console.log(d.parts ? d.parts.join('\n\n--- 이어지는 글 ---\n\n') : d.text)
  else if (res.skip) console.error(`건너뛰어요: ${res.skip.reason}`)
  else if (res.kind === 'post') console.error(`규칙 검사를 통과한 글이 없어요(${(res.blocked ?? []).join(', ')}). 메모를 줄이거나 다시 해 주세요.`)
  else console.error('검사를 통과한 답글이 없어요. 이 댓글에는 직접 답하거나 답하지 않는 게 좋겠어요.')
  if (d?.repaired) console.error('\n(모든 시도가 규칙에 걸려서, 문제 된 줄을 뺀 글이에요. 꼭 읽어 보고 올려 주세요.)')
  if (d?.issues.length) console.error(`\n(고칠 것: ${d.issues.join(', ')})`)
  if (res.dropped?.length) { console.error('\n--- 검사에 걸려서 뺀 답글 ---'); for (const r of res.dropped) console.error(`[${r.type}] ${r.text}\n(${r.dropped.join(' / ')})\n`) }
  const rest = res.drafts.filter((_, i) => i !== res.pick)
  if (rest.length) { console.error('\n--- 다른 답글 ---'); for (const r of rest) console.error(`[${r.type}] ${r.text}${r.issues.length ? `\n(고칠 것: ${r.issues.join(', ')})` : ''}\n`) }
  if (res.kind === 'thread-comment' && !d && !res.skip) console.error('검사를 통과한 댓글이 없어요.')
  if (res.kind === 'thread-reply' && d) console.error(`\n(댓글 종류: ${res.intent}. 위 답글이 이 댓글에 맞는 종류 중 가장 짧은 추천 답글이에요.)`)
  if (res.kind === 'post' && res.notInNotes === null) console.error('\n(이번에는 메모와 맞는지 확인하지 못했어요. 메모에 없는 내용이 있는지 읽어 봐 주세요.)')
  if (res.notInNotes?.length) { console.error('\n--- 메모에 없는 내용: 원문에 없으면 지우거나 고쳐 주세요 ---'); for (const s of res.notInNotes) console.error(`- ${s}`) }
  if (res.credits.spent) console.error(`\nScrapeCreators 크레딧 ${res.credits.spent}개를 썼어요${res.credits.left != null ? `(남은 크레딧 ${res.credits.left}개)` : ''}.`)
  console.error('아무것도 올리지 않았어요. 읽어 보고 고칠 건 고친 다음 직접 올려 주세요.')
} else {
  console.log(res.drafts[res.pick].text)
  const rest = res.drafts.filter((_, i) => i !== res.pick)
  if (rest.length) { console.error('\n--- other drafts ---'); for (const d of rest) console.error(`[${d.type}] ${d.text}\n`) }
  if (res.kind === 'post' && res.notInNotes === null) console.error('\n(Could not check the post against your notes this time. Read it for anything you did not say.)')
  if (res.notInNotes?.length) { console.error('\n--- not in your notes: remove or fix these if they aren\'t true for you ---'); for (const s of res.notInNotes) console.error(`- ${s}`) }
  console.error('Nothing was posted. Read it, change what you want, and post it yourself.')
}
