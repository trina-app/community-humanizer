// Threads through ScrapeCreators (paid: 1 credit for each call they don't serve from their own cache). The key comes from
// SCRAPECREATORS_API_KEY or ~/.config/trina-ax/accounts/scrapecreators-api-key.txt and is never printed or stored.
// Every call is cached here for a week, keeping only text, counts and post codes. Usernames are never kept: they are
// only compared in memory, to tell the post author's own replies from everyone else's.
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
import { sleep } from './claude.mjs'

const API = 'https://api.scrapecreators.com'
const CACHE = join(homedir(), '.cache', 'community-humanizer', 'threads')
mkdirSync(CACHE, { recursive: true })
const WEEK = 7 * 864e5

// Korean AI creators on Threads, picked by hand (2026-12-08). Their posts are the post samples. Their replies to
// commenters under their own posts are the reply samples: the same seat as an account answering comments on its own post.
export const ACCOUNTS = ['gptaku_ai', 'choigpt_ai', 'ggumsikman', 'lo_sajang_', 'kimppopp_', 'tofukyung']

let spent = 0, left = null // credits charged in this run, credits left on the account
export const credits = () => ({ spent, left })
class OverBudget extends Error {}

function apiKey() {
  const env = process.env.SCRAPECREATORS_API_KEY?.trim()
  if (env) return env
  const f = join(homedir(), '.config', 'trina-ax', 'accounts', 'scrapecreators-api-key.txt')
  if (existsSync(f)) return readFileSync(f, 'utf8').trim()
  throw new Error('스레드 모드는 ScrapeCreators API 키가 있어야 해요. SCRAPECREATORS_API_KEY에 넣어 주세요.')
}

async function get(path, params) {
  const u = new URL(API + path)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  const key = apiKey()
  for (let i = 0; i < 3; i++) {
    let r
    try { r = await fetch(u, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(90_000) }) } catch { await sleep(3000 * (i + 1)); continue }
    const j = await r.json().catch(() => ({}))
    spent += Number(j.credits_charged ?? 0)
    if (j.credits_remaining != null) left = j.credits_remaining
    if (r.ok && j.success !== false) return j
    if (r.status === 401 || r.status === 403) throw new Error('ScrapeCreators가 API 키를 받지 않아요. 키를 확인해 주세요.')
    if (r.status === 402) throw new Error('ScrapeCreators 크레딧이 떨어졌어요.')
    if (r.status < 500 && r.status !== 429) throw new Error(`ScrapeCreators가 요청을 거절했어요(${r.status}).`)
    await sleep(3000 * (i + 1))
  }
  throw new Error('ScrapeCreators가 답하지 않아요. 잠시 뒤에 다시 해 주세요.')
}

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16)
async function cached(name, refresh, fn) {
  const f = join(CACHE, `${name}.json`)
  if (!refresh && existsSync(f) && Date.now() - statSync(f).mtimeMs < WEEK) return JSON.parse(readFileSync(f, 'utf8'))
  const v = await fn()
  writeFileSync(f, JSON.stringify(v))
  return v
}

// links and @mentions out of the samples: our posts and replies carry neither
const clean = (t) => String(t ?? '').replace(/https?:\/\/\S+/g, '').replace(/@[\w.]+/g, '').replace(/\b[\w-]+(\.[\w-]+)*\.(com|net|org|ai|io|app|dev|co|kr|me|ly)(\/\S*)?/gi, '').replace(/@(?=\s|$)/gm, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
const recent = (p) => Date.now() / 1000 - p.at < 30 * 86400
// posts about AI: the samples are for an AI-news account, and these accounts also post about other things
const AI = /AI|에이아이|인공지능|LLM|GPT|챗지피티|클로드|Claude|클코|코덱스|Codex|제미나이|Gemini|그록|Grok|딥시크|오픈AI|OpenAI|앤트로픽|Anthropic|에이전트|모델|바이브코딩|프롬프트/i

// an account's recent posts (Threads shows the last 15 or so), its own only: no replies, no reposts
async function userPosts(handle, refresh) {
  return cached(`posts-${hash(handle)}`, refresh, async () => {
    const j = await get('/v1/threads/user/posts', { handle })
    return (j.posts ?? [])
      .filter((p) => !p.text_post_app_info?.is_reply && !p.text_post_app_info?.share_info?.reposted_post)
      .map((p) => ({ code: p.code, text: clean(p.caption?.text), likes: p.like_count ?? 0, replies: p.text_post_app_info?.direct_reply_count ?? 0, at: p.taken_at }))
  })
}

// a post and its direct replies. The handle in the URL is not checked by ScrapeCreators (only the code is), so a reply is
// opened under the root author's handle and no commenter's username is needed. They serve repeats within 7 days for free.
async function thread(author, code, refresh) {
  return cached(`post-${hash(code)}`, refresh, async () => {
    const j = await get('/v1/threads/post', { url: `https://www.threads.com/@${author}/post/${code}`, cache_max_age: '7d' })
    return {
      text: clean(j.post?.caption?.text),
      replies: (j.comments ?? []).map((c) => ({ code: c.code, text: clean(c.caption?.text), likes: c.like_count ?? 0, more: c.text_post_app_info?.direct_reply_count ?? 0, byAuthor: c.user?.username === author })),
    }
  })
}

// replies the post's author wrote to commenters under their own posts: [{ thread, comment, body, likes }]
// It opens the AI posts with the most replies (one per account), then, taking turns between them, each comment that has a reply
// under it. Every call may cost a credit, so a build makes at most `calls` calls (the account calls included). Cached calls
// are free but still count, so a rebuild from the cache walks the same posts and stops at the same place.
export async function authorReplies(log, { calls = 22, refresh = false } = {}) {
  log('스레드 계정들이 자기 글 댓글에 단 답글을 읽는 중이에요...')
  let n = 0
  const step = (fn) => { if (n++ >= calls) throw new OverBudget(); return fn() }
  const out = []
  try {
    const lists = []
    for (const h of ACCOUNTS) lists.push({ h, posts: (await step(() => userPosts(h, refresh))).filter((p) => recent(p) && p.replies >= 3 && AI.test(p.text)).sort((a, b) => b.replies - a.replies) })
    // the busiest AI post of each account, as many accounts as leave about 3 comments each to open
    const open = lists.filter((l) => l.posts.length).sort((a, b) => b.posts[0].replies - a.posts[0].replies).slice(0, Math.max(1, Math.floor((calls - n) / 4)))
    const opened = []
    for (const { h, posts } of open) {
      const t = await step(() => thread(h, posts[0].code, refresh))
      opened.push({ h, code: posts[0].code, todo: t.replies.filter((r) => !r.byAuthor && r.more > 0 && r.text).sort((a, b) => b.likes - a.likes) })
    }
    for (let i = 0; opened.some((o) => o.todo.length > i); i++) {
      for (const o of opened) {
        const c = o.todo[i]
        if (!c) continue
        const t = await step(() => thread(o.h, c.code, refresh))
        for (const r of t.replies) if (r.byAuthor && r.text) out.push({ thread: o.code, comment: c.text, body: r.text, likes: r.likes })
      }
    }
  } catch (e) {
    if (!(e instanceof OverBudget)) throw e
  }
  log(`스레드 답글 ${out.length}개를 모았어요.`)
  return out.sort((a, b) => b.likes - a.likes)
}

// the accounts' own posts that did better than their usual (above their own median likes), at most 2 per account
export async function posts(log, { n = 8, refresh = false } = {}) {
  log('스레드 계정들의 최근 글을 읽는 중이에요...')
  const picks = []
  for (const h of ACCOUNTS) {
    const ps = (await userPosts(h, refresh)).filter(recent)
    const med = [...ps.map((p) => p.likes)].sort((a, b) => a - b)[Math.floor(ps.length / 2)] ?? 0
    picks.push(...ps.filter((p) => p.likes > med && p.text.length >= 40).sort((a, b) => AI.test(b.text) - AI.test(a.text) || b.likes - a.likes).slice(0, 2).map((p) => ({ text: p.text, ai: AI.test(p.text), lift: p.likes / Math.max(1, med) })))
  }
  const use = picks.filter((p) => p.ai).length >= 5 ? picks.filter((p) => p.ai) : picks
  return use.sort((a, b) => b.ai - a.ai || b.lift - a.lift).slice(0, n).map((p) => clean(p.text).slice(0, 900))
}
