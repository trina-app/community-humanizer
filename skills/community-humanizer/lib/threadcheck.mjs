// Rule checks for Threads reply drafts (2026-12-08 review of the @reddit_korea reply drafts). Each one is a failure the
// prompt alone did not prevent and the fact check let through. They run on every draft before the fact check.
// The threads-post-queue reply worker imports replyText and metaIssues from here too.

export const chars = (s) => [...String(s)].length
export const MAX_REPLY_CHARS = 80

// the reply between the last <reply> and </reply>; null when there is none (the draft is then dropped, never guessed)
export function replyText(raw) {
  const m = [...String(raw ?? '').matchAll(/<reply>([\s\S]*?)<\/reply>/gi)]
  const s = m.length ? m[m.length - 1][1].trim() : ''
  return s || null
}

const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// English the writer used to think out loud ("Comment is 반말 and friendly … Agree. Don't invent rent numbers."), and
// Korean words about tone that a reply to a commenter never needs. A word that the post, source or comments use is fine.
const META = /comment is|the comment|\bsafer\b|\bdon'?t\b|\bdo not\b|\bagree\b|\bdisagree\b|\bbanmal\b|\bhaeyo\b|\btone\b|\bintent\b|\brules?\b|\breply\b|\bdraft\b|\bnote\b|반말|해요체|존댓말|음슴체/gi
// four or more English words in a row that the post, source and comments don't have
const ENGLISH_RUN = /[A-Za-z][A-Za-z'’-]*(?:[ ,]+[A-Za-z][A-Za-z'’-]*){3,}/g

export function metaIssues(text, allowed = '') {
  const ok = ` ${words(allowed)} `
  const hangulOk = String(allowed)
  const hits = []
  for (const m of String(text).matchAll(META)) {
    const w = m[0]
    if (/[가-힣]/.test(w) ? !hangulOk.includes(w) : !ok.includes(` ${words(w)} `)) hits.push(w)
  }
  for (const m of String(text).matchAll(ENGLISH_RUN)) if (!ok.includes(` ${words(m[0])} `)) hits.push(m[0])
  return hits.length ? [`메모가 섞임: ${[...new Set(hits)].slice(0, 3).join(', ')}`] : []
}

// stock lines from a help desk, seen again and again in the 2026-12-08 drafts
const STOCK = /짚어\s?주셔서|댓글\s?감사|정리해\s?주셔서\s?감사|좋은\s?질문|저도 그게 (?:제일|가장) 궁금/
// "go read the source" is a dead end when the source doesn't answer either; only fine when the comment asks for it
const SEE_SOURCE = /원문.{0,12}(?:보세요|봐\s?주세요|봐\s?보세요|보시면|보시는|확인해\s?보|참고해|한번)/
const ASKS_SOURCE = /링크|원문|출처|소스|어디서|블스|본문|직접 보/
// the account's own habits, sources and first impressions: it only relays news (backstop for the SELF_CLAIM check)
const SELF = /(?:^|[^가-힣])(?:저도|저는|전|제가|나도|난)\s[^.!?\n]{0,15}(?:처음\s?알았|처음엔|처음에|줄\s?알았|생각났|써\s?봤|써\s?보니|쓰고\s?있|봤어요|봐요|옮겼)|처음\s?알았(?:어요|네요|다)|주로\s?[^.!?\n]{0,12}(?:봐요|보고|봅니다)|바로 옮겼/

const LINK = /https?:\/\/|www\.|\b[\w-]+\.(com|net|org|ai|io|app|dev|co|kr|world|so|me|ly)\b/i
const MENTION = /(^|[^\w.])@[\w.]{2,}/

export function ruleIssues(text, t, allowed) {
  const out = [...metaIssues(text, allowed)]
  if (STOCK.test(text)) out.push('고객센터 말투')
  if (SEE_SOURCE.test(text) && !ASKS_SOURCE.test([t.comment, ...(t.context ?? [])].join('\n'))) out.push('원문을 보라는 말')
  if (SELF.test(text)) out.push('계정 주인의 습관이나 경험')
  if (chars(text) > MAX_REPLY_CHARS) out.push(`${chars(text)}자(${MAX_REPLY_CHARS}자 넘음)`)
  // links and @mentions were only flagged before (the queue app then hides the draft); dropping them gets a rewrite that
  // knows why (2026-12-08 dev run: "pikku.world 들어가면 돼요" to "where can I see it")
  if (LINK.test(text)) out.push('링크')
  if (MENTION.test(text)) out.push('@멘션')
  return out
}
