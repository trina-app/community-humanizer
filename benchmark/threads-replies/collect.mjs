// Collects real Korean Threads replies through ScrapeCreators (2026-12-08, reply-mode rebuild).
//   node collect.mjs post <handle> <code> <niche>           open a post: its direct comments (commenter replies)
//   node collect.mjs comment <handle> <rootCode> <code>     open a comment under it: the replies under that comment
// Usernames are only compared in memory (root author vs commenter vs others) and never stored; @mentions and links are
// stripped from every stored text. Each call uses cache_max_age=30d (free when ScrapeCreators already has it).
// Stops before calling when fewer than FLOOR credits would be left.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
const W = '/Users/dion/Desktop/Trina/검수_답글샘플_20261208'
const RAW = join(W, 'raw'); mkdirSync(RAW, { recursive: true })
const CACHE = join(homedir(), '.cache', 'community-humanizer', 'threads')
const FLOOR = 16
const key = readFileSync(join(homedir(), '.config/trina-ax/accounts/scrapecreators-api-key.txt'), 'utf8').trim()
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16)
const clean = (t) => String(t ?? '').replace(/https?:\/\/\S+/g, '').replace(/@[\w.]+/g, '').replace(/\b[\w-]+(\.[\w-]+)*\.(com|net|org|ai|io|app|dev|co|kr|me|ly)(\/\S*)?/gi, '').replace(/@(?=\s|$)/gm, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
const ledger = join(W, 'raw', 'credits.log')
const lastLeft = () => { try { const l = readFileSync(ledger, 'utf8').trim().split('\n').pop(); return Number(l.split('\t')[2]) } catch { return null } }

async function get(url) {
  const left = lastLeft()
  if (left != null && left <= FLOOR) throw new Error(`budget floor: ${left} credits left`)
  const u = new URL('https://api.scrapecreators.com/v1/threads/post')
  u.searchParams.set('url', url); u.searchParams.set('cache_max_age', '30d')
  for (let i = 0; i < 3; i++) {
    let r
    try { r = await fetch(u, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(90_000) }) } catch { await new Promise((s) => setTimeout(s, 3000)); continue }
    const j = await r.json().catch(() => ({}))
    appendFileSync(ledger, `${new Date().toISOString()}\t${j.credits_charged ?? '?'}\t${j.credits_remaining ?? left ?? ''}\t${r.status}\t${hash(url)}\n`)
    if (r.ok && j.success !== false) return j
    if (r.status < 500 && r.status !== 429) throw new Error(`refused ${r.status}`)
    await new Promise((s) => setTimeout(s, 3000 * (i + 1)))
  }
  throw new Error('no answer')
}
const item = (c, roles) => ({ code: c.code, text: clean(c.caption?.text), likes: c.like_count ?? 0, more: c.text_post_app_info?.direct_reply_count ?? 0, at: c.taken_at, role: roles(c.user?.username), media: !!(c.image_versions2?.candidates?.length || c.carousel_media?.length || c.video_versions?.length) })

const [cmd, handle, a, b, niche] = process.argv.slice(2)
if (cmd === 'post') {
  const code = a, f = join(RAW, `post-${code}.json`)
  if (existsSync(f)) { console.log('have', code); process.exit(0) }
  const j = await get(`https://www.threads.com/@${handle}/post/${code}`)
  const roles = (u) => (u === handle ? 'author' : 'commenter')
  const out = { kind: 'post', code, acct: hash(handle), niche: b ?? null, text: clean(j.post?.caption?.text), likes: j.post?.like_count ?? 0, replies: j.post?.text_post_app_info?.direct_reply_count ?? 0, at: j.post?.taken_at, cached: !!j.cached, comments: (j.comments ?? []).map((c) => item(c, roles)) }
  writeFileSync(f, JSON.stringify(out, null, 1))
  // the humanizer cache keeps the same shape threads.mjs writes (text + replies with byAuthor)
  writeFileSync(join(CACHE, `post-${hash(code)}.json`), JSON.stringify({ text: out.text, replies: out.comments.map((c) => ({ code: c.code, text: c.text, likes: c.likes, more: c.more, byAuthor: c.role === 'author' })) }))
  console.log(`post ${code}: ${out.comments.length} comments, ${out.comments.filter((c) => c.more > 0).length} with replies, charged ${j.credits_charged}, left ${j.credits_remaining}`)
}
if (cmd === 'comment') {
  const root = a, code = b, f = join(RAW, `comment-${code}.json`)
  if (existsSync(f)) { console.log('have', code); process.exit(0) }
  const j = await get(`https://www.threads.com/@${handle}/post/${code}`)
  const commenter = j.post?.user?.username
  const roles = (u) => (u === handle ? 'author' : u === commenter ? 'commenter' : 'other')
  const out = { kind: 'comment', root, code, acct: hash(handle), text: clean(j.post?.caption?.text), likes: j.post?.like_count ?? 0, commentByAuthor: commenter === handle, replies: (j.comments ?? []).map((c) => item(c, roles)) }
  writeFileSync(f, JSON.stringify(out, null, 1))
  writeFileSync(join(CACHE, `post-${hash(code)}.json`), JSON.stringify({ text: out.text, replies: out.replies.map((c) => ({ code: c.code, text: c.text, likes: c.likes, more: c.more, byAuthor: c.role === 'author' })) }))
  console.log(`comment ${code}: ${out.replies.length} replies (${out.replies.filter((r) => r.role === 'author').length} by author), charged ${j.credits_charged}, left ${j.credits_remaining}`)
}
