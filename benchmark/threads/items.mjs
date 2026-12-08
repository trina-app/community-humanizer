// The four item sets of the Threads recipe test (PROTOCOL.md), read from the two reviews and the held-out files.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const W = process.env.WORK || '/Users/dion/Desktop/Trina/검수_휴머나이저레시피_20261208'
const REVIEW_R = '/Users/dion/Desktop/Trina/검수_답글품질_20261208'
const REVIEW_P = '/Users/dion/Desktop/Trina/검수_포스팅품질_20261208'
const J = (f) => JSON.parse(readFileSync(f, 'utf8'))
export function sets() {
  const rp = J(join(REVIEW_R, 'posts/posts.json')), cases = J(join(REVIEW_R, 'cases/cases.json'))
  const run1 = Object.fromEntries(readdirSync(join(REVIEW_R, 'after/outputs/run1')).filter((f) => f.endsWith('.json')).map((f) => { const x = J(join(REVIEW_R, 'after/outputs/run1', f)); return [x.case.id, x.analysis] }))
  // the comment text and intent the busan worker's analysis gave (C09 is a screenshot only), as the worker passes them
  const revReplies = cases.map((c) => ({ id: c.id, post: rp[c.post].parts.join('\n\n'), source_text: rp[c.post].source_text, comment: run1[c.id].comment_text || c.comment, context: c.context, intent: run1[c.id].intent }))
  const revPosts = J(join(REVIEW_P, 'testset.json')).map((x) => ({ id: `P${x.id}`, title: x.title, notes: x.notes }))
  const hr = J(join(W, 'data/holdout-replies.json')), hi = existsSync(join(W, 'data/holdout-intents.json')) ? J(join(W, 'data/holdout-intents.json')) : {}
  const holdReplies = hr.map((x) => ({ id: x.id, post: x.post, source_text: '', comment: x.comment, context: [], intent: hi[x.id], real: x.real }))
  const hp = J(join(W, 'data/holdout-posts.json')), hn = existsSync(join(W, 'data/holdout-notes.json')) ? J(join(W, 'data/holdout-notes.json')) : {}
  const holdPosts = hp.map((x) => ({ id: x.id, title: hn[x.id]?.title, notes: hn[x.id]?.notes, real: x.text }))
  return { 'rev-replies': revReplies, 'rev-posts': revPosts, 'hold-replies': holdReplies, 'hold-posts': holdPosts }
}
