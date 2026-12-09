// Persona cards for Threads mode (2026-12-08): personas/<name>.md holds the persona paragraph and voice rules for posts
// and replies; its example posts are real posts and live only on this machine (the `examples` path in the card), made
// with scripts/persona-examples.mjs. Voice only: a card never lets a draft claim to be the reference account.
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'personas')
// The card used when --persona isn't given: COMMUNITY_HUMANIZER_PERSONA (so a server, like the reply worker, can switch
// cards without a code change), else relay-eum. The recipe card (the measured Clien persona moved to Threads) did not
// pass its pre-registered rule on 2026-12-08 (benchmark/threads/RESULTS.md), so it is opt-in: --persona recipe. Nor did
// the dalsu character card (benchmark/threads-dalsu/RESULTS.md: posts clearly better on Opus, not clearly on Sonnet;
// replies no better), so it is opt-in too: --persona dalsu.
// Two kinds of card:
//   style: recipe  "## 답글 페르소나" and "## 글 페르소나" paragraphs, used on the recipe path (real Threads samples, types
//                  at measured rates, a pick); optional "## 답글 말투" / "## 글 말투" rules go right after them. Its example
//                  posts ("## 예시 글" in the card, then the `examples` file) go first among the post samples
//   style: card    (default) "## 페르소나" + "## 글 말투" / "## 답글 말투" / "## 하지 않음" voice rules (relay-eum)
// A card for a reference account (its voice only, never its name, job or experiences) can be either; write it as a
// recipe card to keep the measured path.
// Front matter a card may also have:
//   character: the character's name, written only here; "{이름}" in the card's text becomes it (so a rename is one line)
//   post_max:  a cap on the post body in characters (default: the mode's own cap)
//   niche:     what the account and its sample accounts talk about, in Korean (default AI): "마케팅", "해외 창업·인디해커",
//              "경제·돈 이야기". The prompts say "한국 스레드에서 <niche> 얘기를 하는 계정들"
//   post_samples, reply_samples: the card's own real-sample files (a name in ~/.cache/community-humanizer, or a ~/ or
//              absolute path). Without them a card uses the AI pools (threads-ko-ai-recipe.posts.json or
//              threads-ko-ai-relay.posts.json for posts, threads-ko-replies.v3.json for replies)
//   stamp:     the start of the card's fixed last line (e.g. 영수증), which the 150-character body cap leaves out
//   devices:   the card's signature lines, split by " | " (e.g. 본인 피셜 | (실화임) | 작은 글씨 읽어 봄). A post may use
//              at most one, in about 1 post in 3 (bin/voice.mjs, the 2026-12-08 카피 test: the same devices in every post
//              were what the judges called the AI tell); in that post one is asked for and checked for
//   device_match: how to spot a device that isn't a fixed phrase, as "name => regex" pairs split by " || " (e.g.
//              ▫️ 목록 => ^\s*▫[^\n]*\n\s*▫ || 국밥으로 치면 => 국밥). A device without one is found by its words, spaces and
//              punctuation aside. 2026-12-09 dry run: a ▫️ list was used and counted as no device
export const DEFAULT_PERSONA = process.env.COMMUNITY_HUMANIZER_PERSONA?.trim() || 'relay-eum'

// "## 예시 글": example posts written for the card (ours, so they may live in the repo), split by "<!-- key -->" lines.
// The key is the source the example relays (an account id); a post from the same source never sees that example, so a
// new post on that story can't copy it, and a test on that story isn't fed its own answer.
function ownExamples(text) {
  const out = []
  let key = null, lines = []
  const flush = () => { const t = lines.join('\n').trim(); if (t) out.push({ key, text: t }); lines = [] }
  for (const l of text.split('\n')) {
    const m = l.match(/^<!--\s*(.*?)\s*-->\s*$/)
    if (m) { flush(); key = m[1] || null } else lines.push(l)
  }
  flush()
  return out
}

export function loadPersona(name = DEFAULT_PERSONA) {
  const f = join(DIR, `${name}.md`)
  if (!existsSync(f)) return null
  let src = readFileSync(f, 'utf8')
  const meta = Object.fromEntries([...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]))
  if (meta.character) src = src.replaceAll('{이름}', meta.character)
  const section = (h) => src.match(new RegExp(`^## ${h}\\n([\\s\\S]*?)(?=\\n## |(?![\\s\\S]))`, 'm'))?.[1].trim() ?? ''
  // examples: the card's own (with the source key), then the real posts saved on this machine (strings, or {key, text})
  const examples = ownExamples(section('예시 글'))
  const ex = meta.examples?.replace(/^~(?=\/)/, homedir())
  if (ex && existsSync(ex)) try { for (const x of JSON.parse(readFileSync(ex, 'utf8'))) { const text = String(x?.text ?? x).trim(); if (text) examples.push({ key: x?.key ?? null, text }) } } catch {}
  const postMax = Number(meta.post_max) > 0 ? Number(meta.post_max) : null
  const devices = (meta.devices ?? '').split(/\s+\|\s+/).map((x) => x.trim()).filter(Boolean)
  const deviceMatch = {}
  for (const pair of (meta.device_match ?? '').split(/\s+\|\|\s+/)) {
    const i = pair.indexOf('=>')
    if (i > 0) try { deviceMatch[pair.slice(0, i).trim()] = new RegExp(pair.slice(i + 2).trim(), 'm') } catch {}
  }
  // style "recipe": a persona paragraph for replies and one for posts (the recipe prompts in prompts.mjs), plus any rules
  return { name, style: meta.style ?? 'card', character: meta.character ?? null, postMax, niche: meta.niche || 'AI', stamp: meta.stamp || null, postSamples: meta.post_samples || null, replySamples: meta.reply_samples || null, devices, deviceMatch, persona: section('페르소나'), post: section('글 말투'), reply: section('답글 말투'), never: section('하지 않음'), replyPersona: section('답글 페르소나'), postPersona: section('글 페르소나'), examples }
}

// the example posts a post on this story may see: none from the same source (its key in the title or notes)
export function examplesFor(card, title, notes) {
  const hay = `${title}\n${notes}`.toLowerCase()
  return (card?.examples ?? []).filter((x) => !x.key || !hay.includes(x.key.toLowerCase())).map((x) => x.text)
}
