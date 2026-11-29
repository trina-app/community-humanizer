// Link-preview cards for quiz.trina.app (1200×630, one per language): node quiz/scripts/og.mjs → quiz/public/og/<lang>.png
// Same look as the result card (blue band, white cards, red stamp) on a speech-bubble background made with Higgsfield (og-bg.jpg).
// The stamp carries the players' hit rate from D1; update PICKS/RATE when it drifts. \n in title/sub is a line break.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = new URL('../public/og/', import.meta.url).pathname
const TMP = join(tmpdir(), 'quiz-og'); mkdirSync(TMP, { recursive: true }); mkdirSync(OUT, { recursive: true })
const BG = `data:image/jpeg;base64,${readFileSync(new URL('og-bg.jpg', import.meta.url)).toString('base64')}`
const PICKS = 5637, RATE = 56 // answers table, 2026-11-30
// under: the stamp reads "56% on average" (label under the number) instead of "평균 정답률 56%".
// The label says "average" so a shared result ("7/10 right" in the title) isn't read as the sharer's own number.
const L = {
  en: { title: 'Can you spot\nthe AI?', sub: `${PICKS.toLocaleString('en')} picks so far, ${RATE}% right.\nBarely better than a coin flip.`, top: 'on average', under: true, rate: `${RATE}%`, a: 'Person?', b: 'AI?' },
  ko: { title: 'AI가 쓴 댓글,\n찾을 수 있어요?', sub: `지금까지 ${PICKS.toLocaleString('ko')}번 골랐는데 정답률 ${RATE}%.\n동전 던지기보다 아주 조금 나아요.`, top: '평균 정답률', rate: `${RATE}%`, a: '사람?', b: 'AI?' },
  ja: { title: 'AIが書いた返信、\n見抜けますか？', sub: `これまで${PICKS.toLocaleString('ja')}回の回答で正解率${RATE}%。\nコイントスより少しましな程度です。`, top: '平均正解率', rate: `${RATE}%`, a: '人？', b: 'AI？' },
  zh: { title: '你能找出\nAI 写的回复吗？', sub: `已有 ${PICKS} 次作答，正确率 ${RATE}%，\n只比抛硬币好一点。`, top: '平均正确率', rate: `${RATE}%`, a: '真人？', b: 'AI？' },
  es: { title: '¿Encuentras\nla IA?', sub: `${PICKS.toLocaleString('de')} intentos, solo un ${RATE} % de aciertos.\nApenas mejor que lanzar una moneda.`, top: 'de media', under: true, rate: `${RATE} %`, a: '¿Persona?', b: '¿IA?' },
  id: { title: 'Bisa temukan\nbalasan AI?', sub: `Sudah ${PICKS.toLocaleString('id')} jawaban, ${RATE}% benar.\nCuma sedikit lebih baik dari lempar koin.`, top: 'rata-rata', under: true, rate: `${RATE}%`, a: 'Orang?', b: 'AI?' },
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')
// the label sits where the user name would be, so the stamp on the right never covers it
const reply = (cls, tag, lines) => `<div class="reply ${cls}"><div class="who"><i></i><em>${esc(tag)}</em></div>${lines.map((w) => `<u style="width:${w}%"></u>`).join('')}</div>`
for (const [lang, o] of Object.entries(L)) {
  const stamp = o.under ? `<strong>${esc(o.rate)}</strong><b>${esc(o.top)}</b>` : `<b>${esc(o.top)}</b><strong>${esc(o.rate)}</strong>`
  const html = `<!doctype html><html lang="${lang === 'zh' ? 'zh-CN' : lang}"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>*{margin:0;box-sizing:border-box}html,body{width:1200px;height:630px;overflow:hidden;background:#2b44ff url(${BG}) center/cover}
body{--ink:#0e1530;--red:#d7262f;font-family:Pretendard,"Hiragino Sans","PingFang SC",sans-serif;color:#fff;padding:0 72px;display:grid;grid-template-columns:1fr 440px;gap:48px;align-items:center}
.k{font-size:26px;font-weight:700;color:rgba(255,255,255,.7)}
h1{margin-top:22px;font-size:${['en', 'es', 'id'].includes(lang) ? 76 : 66}px;font-weight:800;letter-spacing:-.03em;line-height:1.12;word-break:keep-all}
p{margin-top:26px;font-size:28px;line-height:1.45;font-weight:500;color:rgba(255,255,255,.86);word-break:keep-all}
.pair{position:relative;height:470px}
.reply{position:absolute;left:0;right:0;background:#fff;color:var(--ink);border-radius:16px;padding:24px 26px 26px;box-shadow:0 12px 0 rgba(10,20,80,.35)}
.reply.one{top:28px;transform:rotate(-3deg)}.reply.two{top:238px;transform:rotate(2.5deg)}
.who{display:flex;align-items:center;gap:12px;margin-bottom:18px}.who i{width:36px;height:36px;border-radius:50%;background:#dfe3ff}
.who em{font-style:normal;font-size:26px;font-weight:800;color:#2b44ff}
.reply u{display:block;height:14px;border-radius:7px;background:#e6e8f0}.reply u+u{margin-top:14px}
.stamp{position:absolute;right:-18px;top:150px;display:grid;justify-items:center;padding:14px 30px 12px;border:5px solid var(--red);border-radius:14px;background:rgba(255,255,255,.94);box-shadow:inset 0 0 0 5px #fff,inset 0 0 0 8px var(--red),0 10px 0 rgba(10,20,80,.3);color:var(--red);transform:rotate(-11deg)}
.stamp b{font-size:32px;font-weight:800;white-space:nowrap}.stamp strong{font-size:84px;font-weight:900;line-height:1;letter-spacing:-.03em}</style></head>
<body><div><div class="k">quiz.trina.app</div><h1>${esc(o.title)}</h1><p>${esc(o.sub)}</p></div>
<div class="pair">${reply('one', o.a, [92, 78, 54])}${reply('two', o.b, [86, 64])}<div class="stamp">${stamp}</div></div></body></html>`
  const f = join(TMP, `${lang}.html`); writeFileSync(f, html)
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1200,630', '--virtual-time-budget=4000', `--screenshot=${join(OUT, `${lang}.png`)}`, `file://${f}`], { stdio: 'ignore' })
}
console.log('wrote quiz/public/og/{en,ko,ja,zh,es,id}.png')
