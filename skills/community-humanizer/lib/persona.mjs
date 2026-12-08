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
// pass its pre-registered rule on 2026-12-08 (benchmark/threads/RESULTS.md), so it is opt-in: --persona recipe.
// Two kinds of card:
//   style: recipe  "## 답글 페르소나" and "## 글 페르소나" paragraphs, used on the recipe path (real Threads samples, types
//                  at measured rates, a pick); its `examples` posts, if any, go first among the post samples
//   style: card    (default) "## 페르소나" + "## 글 말투" / "## 답글 말투" / "## 하지 않음" voice rules (relay-eum)
// A card for a reference account (its voice only, never its name, job or experiences) can be either; write it as a
// recipe card to keep the measured path.
export const DEFAULT_PERSONA = process.env.COMMUNITY_HUMANIZER_PERSONA?.trim() || 'relay-eum'

export function loadPersona(name = DEFAULT_PERSONA) {
  const f = join(DIR, `${name}.md`)
  if (!existsSync(f)) return null
  const src = readFileSync(f, 'utf8')
  const meta = Object.fromEntries([...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]))
  const section = (h) => src.match(new RegExp(`^## ${h}\\n([\\s\\S]*?)(?=\\n## |(?![\\s\\S]))`, 'm'))?.[1].trim() ?? ''
  let examples = []
  const ex = meta.examples?.replace(/^~(?=\/)/, homedir())
  if (ex && existsSync(ex)) try { examples = JSON.parse(readFileSync(ex, 'utf8')).map(String).filter(Boolean) } catch {}
  // style "recipe": a persona paragraph for replies and one for posts, no voice rules (the recipe prompts in prompts.mjs)
  return { name, style: meta.style ?? 'card', persona: section('페르소나'), post: section('글 말투'), reply: section('답글 말투'), never: section('하지 않음'), replyPersona: section('답글 페르소나'), postPersona: section('글 페르소나'), examples }
}
