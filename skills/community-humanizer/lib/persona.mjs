// Persona cards for Threads mode (2026-12-08): personas/<name>.md holds the persona paragraph and voice rules for posts
// and replies; its example posts are real posts and live only on this machine (the `examples` path in the card), made
// with scripts/persona-examples.mjs. Voice only: a card never lets a draft claim to be the reference account.
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'personas')
export const DEFAULT_PERSONA = 'relay-eum'

export function loadPersona(name = DEFAULT_PERSONA) {
  const f = join(DIR, `${name}.md`)
  if (!existsSync(f)) return null
  const src = readFileSync(f, 'utf8')
  const meta = Object.fromEntries([...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]))
  const section = (h) => src.match(new RegExp(`^## ${h}\\n([\\s\\S]*?)(?=\\n## |(?![\\s\\S]))`, 'm'))?.[1].trim() ?? ''
  let examples = []
  const ex = meta.examples?.replace(/^~(?=\/)/, homedir())
  if (ex && existsSync(ex)) try { examples = JSON.parse(readFileSync(ex, 'utf8')).map(String).filter(Boolean) } catch {}
  return { name, persona: section('페르소나'), post: section('글 말투'), reply: section('답글 말투'), never: section('하지 않음'), examples }
}
