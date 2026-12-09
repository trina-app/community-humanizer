// The prompts that were measured (2026-11-26/27), word for word. English replies: skill-v1 (Reddit test, fresh posts);
// Korean replies: the Clien test; posts: MESSY (post test, held-out posts). Changing a word here means testing again.

export const LABEL = `Each numbered item is a top-level comment replying to a post. Label each with exactly one type:
- answer: answers the post with an explanation, advice or steps (more than about 20 words)
- one-liner: a very short answer, a tool or product name, a link, or a few words (about 20 words or fewer) that answers the post
- anecdote: mostly tells the commenter's own experience or story
- disagree: pushes back on the post or its premise, corrects it
- question-back: mainly asks the poster a question
- side-point: about something related but not the post's main question
- agree: agrees or adds "same here" without much more
- joke: humour, sarcasm, a quip
- thanks: thanks or praise
- complaint: venting or a rant
Reply with JSON only, mapping item number to type: {"1":"answer","2":"joke"}`

export const GUARD = (title, body) => `Is this post mainly about politics: elections, politicians, political parties, or a government's political decisions? Answer with one word, yes or no.\n\nTitle: ${title}\n\n${body}`

const DEF = {
  en: {
    'answer': 'an answer with a bit of explanation or advice',
    'one-liner': 'a very short answer: a name, a tool, a link or a few words',
    'disagree': 'pushing back on the post or its premise',
    'question-back': 'mainly a question back to the poster',
    'side-point': 'something related that the post did not ask about',
    'agree': 'agreeing, "same here", with little more',
    'joke': 'a joke, sarcasm or a quip',
    'complaint': 'venting about the thing the post is about',
  },
  ko: {
    'answer': '설명이나 조언이 조금 들어간 답',
    'one-liner': '아주 짧은 답(이름, 제품, 링크, 몇 단어)',
    'disagree': '글이나 글의 전제에 반대하는 말',
    'question-back': '글쓴이에게 되묻는 말',
    'side-point': '글이 묻지 않은, 관련된 다른 얘기',
    'agree': '동의하거나 "저도요" 정도의 말',
    'joke': '농담, 비꼬기, 한마디 드립',
    'complaint': '그 주제에 대한 불평',
  },
}
// only with --fact: the experience type, fed only what the user said happened (not part of the measured version)
const ANECDOTE = { en: 'mostly your own experience with this', ko: '네가 겪은 일 위주의 얘기' }
export const types = (lang, fact) => (fact ? { ...DEF[lang], anecdote: ANECDOTE[lang] } : DEF[lang])

const personaEn = (sub) => `You're a regular in r/${sub}, replying in between other things. You don't try hard and you're not trying to convince anyone. Most replies here are short, often a few words or a sentence or two, so say the one thing you'd actually say, typed the way you'd type it. You don't know everything and don't pretend to; skip anything you'd have to look up. Never make up personal stories, past jobs, things that happened to you or numbers you didn't get from the post. Dry and a bit funny when it fits. Being blunt or disagreeing is fine. No greeting, no wrap-up, no list of tips, and you often skip the final period.`
const personaKo = (boardName) => `너는 클리앙 ${boardName} 게시판 단골이고, 다른 일 하다가 잠깐 댓글을 다는 중이야. 애써서 쓰지 않고, 누굴 설득하려고 하지도 않아. 여기 댓글은 대부분 짧아. 몇 단어나 한두 문장이니까, 실제로 할 말 하나만 평소 치는 대로 써. 다 아는 척하지 말고, 찾아봐야 아는 건 쓰지 마. 네가 겪은 일, 다녔던 회사, 너한테 있었던 일, 글에 없는 숫자는 절대 지어내지 마. 어울리면 건조하게 조금 웃겨도 돼. 퉁명스럽거나 반대 의견이어도 괜찮아. 인사, 마무리 정리, 팁 목록은 쓰지 마. 마침표는 자주 안 찍어.`

// only with --point: what the user wants to say (not part of the measured version)
const pointLine = (lang, point) => (point ? (lang === 'en' ? `\n\nWhat the person you're writing for wants to say, which the reply must get across in your own words: ${point}` : `\n\n글 쓰는 사람이 하고 싶은 말이야. 이 내용을 네 말투로 전해: ${point}`) : '')
const factLine = (lang, fact) => (fact ? (lang === 'en' ? `\n\nSomething that really happened to the person you're writing for, which you may use as it is: ${fact}` : `\n\n글 쓰는 사람에게 실제로 있었던 일이야. 이건 그대로 써도 돼: ${fact}`) : '')

export function replyPrompt(lang, p, type, examples, fact, block, point) {
  if (lang === 'en') {
    const head = `Post in r/${p.sub}:\nTitle: ${p.title}\n\n${p.body}`.trim()
    return `${head}\n\nWrite a reply to this Reddit post.\n\n${personaEn(p.sub)}${factLine(lang, fact)}${pointLine(lang, point)}\n\nWrite it as ${types(lang, fact)[type]}.\n\nReal comments of that kind from other r/${p.sub} threads, to match how people here write it (don't copy their content):\n${block(examples)}\n\nReply with the comment text only.`
  }
  const head = `클리앙 ${p.boardName} 게시판 글:\n제목: ${p.title}\n\n${p.body}`.trim()
  return `${head}\n\n이 글에 댓글을 써.\n\n${personaKo(p.boardName)}${factLine(lang, fact)}${pointLine(lang, point)}\n\n${types(lang, fact)[type]}(으)로 써.\n\n같은 게시판 다른 글에 달린 실제 댓글 중 이런 종류인 것들이야. 여기 사람들이 쓰는 방식(길이, 말투, 시작과 끝)만 맞추고 내용은 베끼지 마:\n${block(examples)}\n\n댓글 내용만 답해.`
}

export function replyPick(lang, p, drafts, block) {
  if (lang === 'en') return `${`Post in r/${p.sub}:\nTitle: ${p.title}\n\n${p.body}`.trim()}\n\nHere are ${drafts.length} replies. Which one reads most like a real r/${p.sub} commenter wrote it, not an AI? Answer with the number only.\n\n${block(drafts)}`
  return `${`클리앙 ${p.boardName} 게시판 글:\n제목: ${p.title}\n\n${p.body}`.trim()}\n\n댓글 ${drafts.length}개가 있어. 실제 클리앙 ${p.boardName} 사용자가 쓴 것 같은, AI가 쓰지 않은 것 같은 댓글 하나를 골라. 번호만 답해.\n\n${block(drafts)}`
}

// after a post is written: anything in it that the notes don't say (a guardrail on top of the measured prompt)
export const ADDED = (title, notes, draft) => `Here are someone's title and notes, and a post written from them.\n\nTitle: ${title}\nNotes:\n${notes}\n\nPost:\n${draft}\n\nList each claim in the post about the writer's own situation that the title and notes don't support: things they have, did, tried, know, paid, plan or feel, their reasons, past events, and numbers. Questions, asking for advice or opinions, uncertainty ("not sure", "I wonder"), and anything already in the title or notes are fine and must not be listed. Quote each claim exactly as it appears in the post. Reply with JSON only: {"added": ["..."]}, or {"added": []} if there is none.`

export function postPrompt(lang, place, title, notes, samples, block) {
  if (lang === 'en') return `Write a post for ${place}.\n\nTitle: ${title}\nNotes:\n${notes}\n\nYou're a regular in ${place} typing a post of your own on your phone, fast, between other things, and you won't reread it. Start with whatever is on your mind first, not with a neat setup, and let the order be the order it comes to you; it's fine to circle back to something. Leave a thought half-finished if that's how it comes out, and don't make every point the same size. Use only what's in the notes; never add facts, numbers or backstory. No headings or bold unless the real posts below use them, no summary at the end.\n\nHere are real posts from ${place}. Match how people here write posts; don't copy their content:\n${block(samples)}\n\nReply with the post body only.`
  return `${place} 게시판에 올릴 글을 써.\n\n제목: ${title}\n메모:\n${notes}\n\n너는 ${place} 게시판 단골이고, 다른 일 하다가 폰으로 네 글을 빨리 치는 중이야. 다시 읽지 않고 올려. 깔끔한 도입 말고 지금 머릿속에 먼저 있는 얘기부터 시작하고, 생각나는 순서대로 써. 앞에서 한 얘기로 다시 돌아가도 돼. 말하다 만 것 같은 문장이 있어도 그대로 두고, 얘기마다 길이를 맞추지 마. 메모에 있는 것만 쓰고, 없는 사실, 숫자, 사연은 절대 보태지 마. 아래 실제 글들이 쓰지 않으면 제목, 굵게, 목록은 쓰지 마. 끝에 정리는 붙이지 마.\n\n${place} 게시판의 실제 글들이야. 여기 사람들이 글 쓰는 방식만 맞추고 내용은 베끼지 마:\n${block(samples)}\n\n본문만 답해.`
}

// ---------------------------------------------------------------------------------------------------------------------
// Threads (2026-12-08): NOT measured yet. Written for a Korean AI-news relay account on Threads, which posts news from
// other sources and answers comments under its own posts. No blind test has been run on anything below.

// Reply types for an account answering comments under its own post (2026-12-08 review fix). The reply type follows the
// comment: a joke gets a joke back, praise gets thanks, a question gets an answer. "disagree" is gone: it made the
// account argue against its own post. Real Threads replies have a median of 17 characters, so every type is short.
export const threadTypes = {
  'answer': '물은 것에 대한 짧은 답. 글이나 원문에 답이 있으면 그 내용만 짧게, 없으면 모른다고만',
  'one-liner': '몇 단어짜리 아주 짧은 한마디',
  'joke': '댓글 드립을 받아서 한 번 비튼 짧은 농담. 댓글 말을 되풀이하지 말고',
  'agree': '댓글 말에 맞다고 짧게 받는 말. 해명이나 훈계는 빼고',
  'thanks': '칭찬이나 고맙다는 말에 짧게 고마워하는 답',
}

// which reply types fit each comment intent, best first. The first one is the type of the recommended draft.
export const THREAD_KINDS = {
  question: ['answer', 'one-liner', 'answer'],
  praise: ['thanks', 'one-liner', 'thanks'],
  joke: ['joke', 'one-liner', 'joke'],
  disagree: ['agree', 'answer', 'one-liner'],
  sarcasm: ['one-liner', 'agree', 'joke'],
  insult: ['one-liner', 'agree'],
  spam: ['one-liner'],
  takedown: ['one-liner'],
  other: ['agree', 'one-liner', 'joke'],
}
export const THREAD_INTENTS = Object.keys(THREAD_KINDS)

// The persona: a card from personas/<name>.md when there is one (2026-12-08: a concrete voice built from a real
// reference account, voice only), else the plain "you run this account". The rules after it hold either way.
const replyRules = (card) => `${card ? '' : `- 말투: 댓글이 반말이고 분명히 친근하면 반말, 그 밖에는 해요체로 써.\n`}- 사실: 네 글과 원문에 있는 것만 말해. 둘 다에 없는 사실, 숫자, 이름, 날짜는 지어내지 마. 원문이 여러 개를 한꺼번에 말하면(예: "A와 B가 C/D로") 어느 게 어느 건지 짝지어 말하지 마.
- 너에 대한 말: 이 계정은 남의 소식을 옮기기만 해. 네가 평소 어디서 소식을 보는지, 얼마나 빨리 올리는지 같은 습관, 네가 써 보거나 겪은 일, "처음 알았다", "처음엔 그건 줄 알았다" 같은 경험은 지어내지 마.
- 글에 없는 걸 물으면: 글이나 원문에 답이 있으면 그것만 짧게 말하고, 없으면 모른다고만 짧게 해. 원문을 보라고 하지 마. 링크나 출처를 달라는 댓글에만 글 끝에 달아 뒀다고 해.
- 네 글을 스스로 깎지 마: 댓글이 그렇게 말하지 않았는데 글이 틀렸다, 믿기 이르다, 성급했다는 말은 하지 마.
- "짚어주셔서 감사해요", "댓글 감사해요", "정리해주셔서 감사해요", "좋은 질문이에요" 같은 고객센터 말투는 쓰지 마.
- 댓글 드립을 그대로 따라 하고 ㅋㅋ만 붙이지 마.${card ? '' : ' ㅋㅋ, ㅎㅎ는 웃자고 한 댓글에만, 그것도 가끔 써.'}
- 비꼬는 댓글에는 발끈하거나 해명하지 말고 짧게 받아. 어울리면 건조하게 조금 웃겨도 돼.`
const personaThreadReply = (card) => card
  ? `너는 스레드에서 이런 계정을 운영하고 있어: ${card.persona}\n지금 네 글에 달린 댓글에 답글을 다는 중이야. 폰으로 대충 치듯이 짧게 써. 보통 한 문장, 40자 안쪽이고 더 짧아도 돼. 80자는 넘기지 마. 설명을 덧붙이거나 인사, 요약, 마무리 정리를 하지 마. 링크와 @멘션은 넣지 마.\n\n답글 말투:\n${card.reply}\n\n지킬 것:\n${replyRules(card)}\n${card.never}`
  : `너는 스레드에서 해외 AI 소식을 한국어로 옮겨 전하는 계정을 운영하고 있고, 지금 네 글에 달린 댓글에 답글을 다는 중이야. 폰으로 대충 치듯이 짧게 써. 보통 한 문장, 40자 안쪽이고 더 짧아도 돼. 80자는 넘기지 마. 설명을 덧붙이거나 인사, 요약, 마무리 정리를 하지 마. 링크와 @멘션은 넣지 마.\n${replyRules(null)}`

// the reply goes between <reply> tags; anything outside them is thrown away (2026-12-08: the writer's English notes
// about 반말 vs 해요체 came out in front of the reply, 3 of 84 drafts)
const replyTags = `답글은 <reply>와 </reply> 사이에만 써. 그 밖에 쓴 건 버려져. 말투나 규칙을 따져 본 메모는 어디에도 쓰지 마.`

// in: { post, source_text, comment, context: [earlier comments, oldest first], point, intent }
const threadHead = (t) => `네 스레드 글:\n${t.post}${t.source_text ? `\n\n이 글의 바탕이 된 원문(글 끝에 링크로 달려 있어):\n${t.source_text}` : ''}${t.context?.length ? `\n\n앞서 달린 댓글들(오래된 것부터):\n${t.context.map((c) => `- ${c}`).join('\n')}` : ''}\n\n답할 댓글:\n${t.comment}`

export function threadReplyPrompt(t, typeDef, examples, block, card, feedback = '') {
  const point = t.point ? `\n\n하고 싶은 말이야. 이 내용을 네 말투로 전해: ${t.point}` : ''
  const ex = `실제 사람들이 쓴 짧은 답글과 댓글이야. "댓글/답글"은 ${card?.niche ?? 'AI'} 얘기를 쓰는 한국 스레드 계정 주인이 자기 글에 달린 댓글에 단 답글이고, "클리앙 댓글"은 클리앙에 달린 짧은 댓글이야. 이런 종류인 것부터 보여 줄게. 길이, 말투, 시작과 끝만 맞추고 내용은 베끼지 마`
  return `${threadHead(t)}\n\n이 댓글에 답글을 써.\n\n${personaThreadReply(card)}${point}\n\n${typeDef}(으)로 써.${feedback}\n\n${ex}:\n${block(examples)}\n\n${replyTags}`
}

// one more try for a draft over 80 characters
export const threadShorten = (t, text) => `${threadHead(t)}\n\n이 댓글에 네가 쓴 답글이 너무 길어:\n${text}\n\n같은 말투로 40자 안쪽까지 줄여. 할 말 하나만 남기고 설명은 빼. 새 사실은 보태지 마. ${replyTags}`

// the comment's intent, asked only when the caller didn't pass it
export const THREAD_INTENT = (t) => `A Korean comment under a Threads post that relays news:\n\n${t.comment}\n\nWhich one fits it best? question, praise, joke (a playful 드립 or wordplay that laughs along), disagree, sarcasm (hostile or mocking: 비꼼, 조롱 toward the post, the account or the people in the news), insult, spam, takedown (asks to delete, or a copyright or credit complaint), other. Answer with the word only.`

// The shared GUARD asks Haiku about a whole post and refuses anything that isn't a clear no, which caught a joke about
// AI taking jobs (2026-12-08). For Threads replies only elections, politicians, parties and government political
// decisions count, and only a clear yes refuses.
export const THREAD_GUARD = (text) => `Is this text about politics: elections, politicians, political parties, or a government's political decisions? Talk about companies, jobs, pay, AI, money or the world in general is not politics unless it is about one of those. Answer with one word, yes or no.\n\n${text}`

// The account only relays news: a reply must not tell its habits, sources, tools or first impressions, and must not
// cast doubt on its own post unprompted. Asked on its own, because REPLY_ADDED let "주로 X에서 봐요 … 바로 옮겼어요"
// through once and caught a near copy another time (2026-12-08).
export const SELF_CLAIM = (t, draft) => `Here is a Threads post that relays someone else's news, a comment under it, and a reply the account owner wrote to that comment. The account only relays news: it has no habits, tools, experiences or first impressions of its own to tell about.\n\nPost:\n${t.post}${t.context?.length ? `\n\nEarlier comments (oldest first):\n${t.context.map((c) => `- ${c}`).join('\n')}` : ''}\n\nComment being answered:\n${t.comment}\n\nReply:\n${draft}\n\nAnswer two questions about the reply.\n1. self: quote each part of the reply that tells something about the account owner beyond this one post: habits or routine (where they usually read news, how fast they post, what they always do), their sources in general, things they used, tried, checked or saw themselves, and what they knew, thought or felt when they first saw it ("저도 처음 알았어요", "처음엔 그건 줄 알았어요", "주로 X에서 봐요", "바로 옮겼어요"). Not a claim: what the post itself shows (that this post relays the source it names, that the source link is at the end of the post), plain reactions to the comment ("부럽긴 하네요", "그러게요", "저도 부러워요"), and saying they don't know.\n2. undercut: true when the reply casts doubt on our own post or its source (it may be wrong, it is too early to believe, it was rushed, it is exaggerated or clickbait) and the comment did not itself say the post is wrong or misleading.\n3. shared: true when the comment tells the commenter's own experience, use, feelings or situation ("저도 쓰는데 좋아요", "저도 외주로 먹고사는데 불안해요") and the reply agrees in a way that implies the account owner has the same experience, use, feeling or situation ("그러게요 이번 달 2.0도 나온다던데요", "그 불안 너무 알 것 같아요", "저도요"). A reaction to what the commenter said ("오 다행이네요", "그건 좀 무섭겠다") is not shared.\n\nReply with JSON only: {"self": ["..."], "undercut": false, "shared": false} or {"self": [], "undercut": false, "shared": false}.`

// Threads posts (2026-12-08 review: ours 22.5 vs real Korean posts 72.3 human-likeness, median 343 vs 104 characters).
// A short body that opens with the most surprising number or quote, 2–3 facts, the rest (if any) in follow-up parts, in
// the persona card's voice. `background`: one line the reader needs (e.g. that this follows an earlier story).
export const POST_BODY_MAX = 150
export const POST_PART_MAX = 480
export function threadsPostPrompt(title, notes, samples, block, card, background, feedback = '') {
  const who = card
    ? `너는 스레드에서 이런 계정을 운영하고 있어: ${card.persona}\n\n글 말투:\n${card.post}`
    : `너는 스레드에서 해외 AI 소식을 한국어로 옮겨 전하는 계정을 운영하고 있어. 줄은 짧게 끊고 사실부터 써.`
  return `스레드에 올릴 글을 써. 남의 소식을 옮기는 글이야.

소식 한 줄(따로 올라가지 않아): ${title}
메모(원문에서 가져온 사실, 숫자, 인용):
${notes}${background ? `\n배경(읽는 사람이 알아야 할 앞 얘기 한 줄): ${background}` : ''}

${who}

규칙:
- 본문은 공백까지 ${POST_BODY_MAX}자 안. 첫 줄은 메모에서 가장 놀라운 숫자나 인용이야. 소식 한 줄을 그대로 다시 말하지 마.
- 메모에서 사실 2~3개만 골라 본문에 써. 나머지는 버려도 돼.${background ? ' 배경은 본문이나 이어지는 글에 한 줄로 넣어.' : ''}
- 꼭 더 말해야 할 게 있을 때만 이어지는 글(내 글에 바로 다는 답글)에 써. 많아야 2개, 각각 ${POST_PART_MAX}자 안. 목록이 필요하면 거기에 써.
- 메모${background ? '와 배경' : ''}에 있는 사실, 숫자, 인용만 써. 없는 사실, 이름, 날짜, 배경, 전망은 보태지 마. 달러 금액은 첫 줄의 숫자 하나만 원으로 대략 바꿔도 돼(1달러는 약 1,450원, 반올림해서). 메모 숫자로 하는 간단한 계산(예: 7개 중 28% → 2개)도 돼.
- 네가 직접 보거나 써 보거나 겪은 것처럼 쓰지 마. "봤는데", "써 보니", "~더라고요", "저도", "제가" 같은 말은 쓰지 마.
- 링크, @멘션, 해시태그, 글쓴이 계정 아이디는 쓰지 마. 사람 이름은 써도 돼.
- 제목 줄과 굵게는 쓰지 마. 끝에 정리나 교훈은 붙이지 마.${card ? `\n${card.never}` : ''}${feedback}

같은 말투로 쓴 실제 글들이야. 줄 바꿈, 길이, 말투만 맞추고 내용과 문장은 베끼지 마:
${block(samples)}

본문은 <body>와 </body> 사이에, 이어지는 글은 하나씩 <more>와 </more> 사이에 써. 그 밖에 쓴 건 버려져.`
}

export const threadsPostShorten = (notes, body) => `스레드 글 본문이 너무 길어(${[...body].length}자):\n${body}\n\n같은 말투로 ${POST_BODY_MAX}자 안으로 줄여. 첫 줄의 숫자나 인용은 남기고 사실은 2~3개만. 새 사실은 보태지 마.\n\n바탕이 된 메모:\n${notes}\n\n본문만 <body>와 </body> 사이에 써.`

// a reply may only state facts from our post or its source. Pairings count: "A and B go to C/D" does not say A goes to C
// (2026-12-08: a draft said "라벨은 GPT-4, 내용물은 4.1 mini" from "GPT-4 and GPT-3.5 ... go to GPT-4.1 mini/4o").
// It also says whether the reply is 반말, because a 반말 reply to a sarcastic comment is dropped.
export const REPLY_ADDED = (t, draft) => `Here is a Threads post that relays news, the source it relays, the comments under it, and a reply the account owner wrote to one comment.\n\nPost:\n${t.post}\n\nSource:\n${t.source_text || '(none)'}${t.context?.length ? `\n\nEarlier comments (oldest first):\n${t.context.map((c) => `- ${c}`).join('\n')}` : ''}\n\nComment being answered:\n${t.comment}\n\nReply:\n${draft}\n\nList each fact in the reply that the post and the source don't support: numbers, names, dates, prices, quotes, what someone did or said or found, cause and effect, and anything the reply says the writer did, used or saw. Pairings count as facts: when the post or source lists things together without saying which goes with which (for example "A and B go to C/D"), a reply that pairs them ("A is C") states an unsupported fact. A news fact that only a comment states is not supported. General knowledge counts too: a reason, trend or background the post and source don't state (for example "물가도 같이 올라서", "요즘 다 비싸서", "경기가 안 좋아서", "금리 때문에") is an unsupported fact even when it is common knowledge (2026-12-08: two character cards both added "물가도 같이 올라서"). Rewording, shortening or translating what the post or source says is fine and must not be listed. So are reactions, jokes, questions, opinions, pointing to the source (the source link is always posted as the first reply under the post, so "링크는 글 답글에 있어요" is supported even though the post doesn't say it), and hedged guesses about the commenter's own situation that state no news fact.\n\nAlso say whether the reply is 반말: true when none of its sentences ends politely (요, 죠, 니다, 니까, 세요 and the like), including a reply that is only a fragment or a noun phrase.\n\nQuote each fact exactly as it appears in the reply. Reply with JSON only: {"added": ["..."], "banmal": true} or {"added": [], "banmal": false}.`

// a relay post may only say what the source notes say: on top of ADDED (the writer's own situation), any news fact.
// Won conversions and simple arithmetic on the notes' numbers are fine (2026-12-08 review: "7개 중 2개", 약 12~16억 원).
// ---------------------------------------------------------------------------------------------------------------------
// Threads, the recipe card (2026-12-08, the default): the measured Clien recipe moved to Threads with as few changes as
// possible. Replies: personaKo with only the seat changed (the account owner answering under its own post) and the
// relay's limits (no experience, nothing it used, no habits, no number outside the post and its source), real replies of
// the drawn type as samples, three drafts at measured type rates, a pick. Posts: the MESSY post paragraph with the
// seat changed and "you didn't see or use it yourself" added, real Korean Threads AI posts as samples. The persona
// paragraphs live in personas/recipe.md; the checks of the card mode above all still run on these drafts.

// labels the samples: a reply the post's author wrote to a comment under their own post (scripts/threads-recipe-samples.mjs)
export const REPLY_LABEL = `Each numbered item is a comment under a Threads post and the reply the post's author wrote to it. Label each reply (not the comment) with exactly one type:
- answer: answers the comment with an explanation, advice or steps (more than about 20 words)
- one-liner: a very short answer or reaction, a name, a link, or a few words (about 20 words or fewer)
- anecdote: mostly tells the author's own experience or story
- disagree: pushes back on the comment or corrects it
- question-back: mainly asks the commenter a question
- side-point: about something related but not what the comment said
- agree: agrees with the comment, "right", "same here", with little more
- joke: humour, sarcasm, a quip
- thanks: thanks or praise
- complaint: venting or a rant
Reply with JSON only, mapping item number to type: {"1":"answer","2":"joke"}`

// DEF.ko with the seat changed (a reply to a comment, not a comment to a post), plus thanks
export const recipeTypes = {
  'answer': '설명이 조금 들어간 답',
  'one-liner': '아주 짧은 답(이름, 몇 단어)',
  'disagree': '댓글 말에 반대하거나 바로잡는 말',
  'question-back': '댓글 쓴 사람에게 되묻는 말',
  'side-point': '댓글이 말하지 않은, 관련된 다른 얘기',
  'agree': '동의하거나 "그러게요" 정도의 말',
  'joke': '농담, 비꼬기, 한마디 드립',
  'complaint': '그 주제에 대한 불평',
  'thanks': '고맙다는 말이나 칭찬에 짧게 받는 말',
}
// which reply types may be drawn for each comment intent; the draw within them follows the measured rates. A praise
// never gets a rebuttal, a joke never gets a lecture (the 2026-12-08 review of random types).
export const RECIPE_KINDS = {
  question: ['answer', 'one-liner', 'question-back', 'side-point'],
  praise: ['thanks', 'one-liner', 'agree', 'joke'],
  joke: ['joke', 'one-liner', 'agree'],
  disagree: ['agree', 'answer', 'one-liner', 'disagree'],
  sarcasm: ['one-liner', 'agree', 'joke'],
  insult: ['one-liner', 'agree'],
  spam: ['one-liner'],
  takedown: ['one-liner'],
  other: ['agree', 'one-liner', 'joke', 'answer', 'side-point', 'question-back', 'complaint'],
}

export function threadRecipeReply(t, typeDef, examples, block, persona, feedback = '') {
  const point = t.point ? `\n\n글 쓰는 사람이 하고 싶은 말이야. 이 내용을 네 말투로 전해: ${t.point}` : ''
  return `${threadHead(t)}\n\n이 댓글에 답글을 써.\n\n${persona}${point}\n\n${typeDef}(으)로 써.${feedback}\n\n다른 한국 스레드 글에서 글쓴이가 자기 글에 달린 댓글에 단 실제 답글 중 이런 종류인 것들이야. 여기 사람들이 쓰는 방식(길이, 말투, 시작과 끝)만 맞추고 내용은 베끼지 마:\n${block(examples)}\n\n${replyTags}`
}

export const threadRecipePick = (t, drafts, block) => `${threadHead(t)}\n\n답글 ${drafts.length}개가 있어. 실제 스레드 사용자가 쓴 것 같은, AI가 쓰지 않은 것 같은 답글 하나를 골라. 번호만 답해.\n\n${block(drafts)}`

export const RECIPE_POST_MAX = 480
// rules: a card's "## 글 말투", if any. own: the samples start with the card's own example posts (written for the card,
// not real posts). feedback: what the try before this one was blocked for.
// niche: what the card's account talks about (the card's `niche`, default AI)
export function threadRecipePost(title, notes, samples, block, persona, background, { rules = '', own = false, feedback = '', niche = 'AI' } = {}) {
  const intro = own
    ? `이 계정 말투로 쓴 글과 한국 스레드에서 ${niche} 얘기를 하는 계정들의 실제 글이야. 길이, 줄 바꿈, 말투만 맞추고 내용과 문장은 베끼지 마`
    : `한국 스레드에서 ${niche} 얘기를 하는 계정들의 실제 글이야. 여기 사람들이 글 쓰는 방식(길이, 줄 바꿈, 말투)만 맞추고 내용은 베끼지 마`
  return `스레드에 올릴 글을 써. 남의 소식을 옮기는 글이야.\n\n소식 한 줄: ${title}\n메모(원문에서 가져온 사실, 숫자, 인용):\n${notes}${background ? `\n배경(읽는 사람이 알아야 할 앞 얘기): ${background}` : ''}\n\n${persona} 링크, @멘션, 해시태그, 계정 아이디는 쓰지 마.${rules ? `\n\n${rules}` : ''}${feedback}\n\n${intro}:\n${block(samples)}\n\n본문은 <body>와 </body> 사이에 써. 그 밖에 쓴 건 버려져.`
}
export const threadRecipeShorten = (notes, body, max = RECIPE_POST_MAX) => `스레드 글이 너무 길어(${[...body].length}자):\n${body}\n\n같은 말투로 ${max}자 안으로 줄여. 제일 할 말만 남기고 새 사실은 보태지 마.\n\n바탕이 된 메모:\n${notes}\n\n본문만 <body>와 </body> 사이에 써.`

// What a retry is told about the try before it. 2026-12-08: 4 of 58 cases ended with no draft at all, because every try
// was written blind and failed the same way (three praise replies in a row that said "저도 처음 알았어요").
export const retryNote = (what, items) => items.length ? `\n\n앞에서 쓴 ${what}은 검사에 걸려서 뺐어. 같은 문제가 없게 써:\n${items.map((x) => `- "${x.text.replace(/\s+/g, ' ').slice(0, 200)}": ${x.why.join(' / ')}`).join('\n')}` : ''

// The last try for a comment whose every draft was dropped: one short, plain reply that uses only the post, or an explicit
// skip with a reason when no honest reply exists (a question about the account owner's own life, for example).
export const threadSafeReply = (t, persona, failed) => `${threadHead(t)}\n\n이 댓글에 단 답글이 모두 검사에 걸렸어:\n${failed.map((x) => `- "${x.text.replace(/\s+/g, ' ').slice(0, 200)}": ${x.why.join(' / ')}`).join('\n')}\n\n${persona ? `${persona}\n\n` : ''}검사를 통과할 답글을 하나만 써. 20자 안팎으로 아주 짧게. 글과 원문에 있는 말만 쓰고, 네가 겪은 일, 써 본 것, 습관, 처음 알았다는 말, 글에 없는 숫자는 빼. 비꼬는 댓글에는 해요체로. 모르는 건 모른다고만 해도 돼.\n\n지어내지 않고는 답할 수 없는 댓글이면(계정 주인 개인에 대한 질문처럼) 답글 대신 <skip>한국어로 짧은 이유</skip>만 써.\n\n${replyTags}`

// The writer's own situation in a relay post (Threads). The generic ADDED check lists feelings too, which blocks the
// reactions a relay or character account may have ("부러움? 매우."), and on 2026-12-08 it refused a post for a line
// about other people ("챗봇한테 '상담원 연결' 백 번 쳐 본 사람들"). This one lists only experience and credentials.
export const RELAY_SELF = (title, notes, draft) => `Here are a headline and notes taken from a news source, and a Threads post written from them by an account that only relays other people's news. The account has no experiences, job, workplace or credentials of its own to tell about.\n\nHeadline: ${title}\nNotes:\n${notes}\n\nPost:\n${draft}\n\nList each part of the post that presents the writer as having seen, used, tried, checked, bought, paid for, built or lived through something themselves, or as having a job, credentials, a workplace, colleagues, a past or plans of their own (for example "써 봤는데", "우리 회사에서", "내가 해 보니", "봤더니", "저도 매일 써요", "부장님한테 보여 줬더니"). Do not list: reactions, opinions and jokes about the news that make no such claim ("부러움? 매우.", "이상함? ㅇㅇ", "와 이건 좀 큼", "무섭네"); what the people in the news did or said; statements about people in general ("챗봇한테 상담원 연결 백 번 쳐 본 사람들", "직장인들 공감"); and anything in the headline or notes. Quote each part exactly as it appears in the post. Reply with JSON only: {"added": ["..."]}, or {"added": []} if there is none.`

export const RELAY_ADDED = (title, notes, draft) => `Here are a headline and notes taken from a news source, and a Threads post written from them to relay that news.\n\nHeadline: ${title}\nNotes:\n${notes}\n\nPost:\n${draft}\n\nList each fact in the post that the headline and notes don't support: numbers, names, dates, prices, quotes, what someone did or said, and anything the post says the writer did, used or saw. General knowledge counts too: a reason, trend or background the notes don't state (for example "물가도 같이 올라서", "경기가 안 좋아서") is unsupported even when it is common knowledge. Rewording, shortening and translating what the notes say is fine and must not be listed, and so are reactions that state no fact, and a line that points to where the source or its link is ("원글은 답글에", "출처는 답글에", "만든 사람 답글에": the source link is always posted as a reply). So are a dollar amount converted to won at roughly 1,300 to 1,600 won per dollar, rounding, and simple arithmetic on the notes' own numbers (for example 28% of 7 companies = 2 companies). Quote each one exactly as it appears in the post. Reply with JSON only: {"added": ["..."]}, or {"added": []} if there is none.`

// ---------------------------------------------------------------------------------------------------------------------
// Threads replies, rebuilt on real replies (2026-12-08). Real Korean Threads authors answer comments under their own posts
// with short reactions and often don't answer literally; ours asked back or agreed politely. The reply mode now learns from
// a few hundred labelled real author replies (scripts/threads-reply-samples.mjs): the comment's kind decides the reply
// type at the rates real authors show for that kind, and the samples shown are real replies to the same kind of comment.

// the kinds of comment, finer than THREAD_INTENT's "other" (which held most comments: shared experience, agreement, plans)
export const COMMENT_KINDS_DEF = `- question: asks the post's author something (how, where, which, is it true, can it do X)
- praise: praise, thanks, cheering, "wow" at the post or its author
- agree: agrees with the post, "맞아요", "공감", "인정" with little more
- share: tells the commenter's own experience, opinion, situation or plan about the topic ("저도 이렇게 써요", "다음 달부터 클로드 써 봐야겠다")
- joke: a playful 드립, wordplay or teasing that laughs along
- disagree: pushes back on the post or corrects it, without hostility
- sarcasm: hostile or mocking toward the post, the account or the people in it
- insult: insults
- spam: ads, self-promotion, unrelated links
- takedown: asks to delete, or a copyright or credit complaint
- other: anything else`
export const COMMENT_KINDS = ['question', 'praise', 'agree', 'share', 'joke', 'disagree', 'sarcasm', 'insult', 'spam', 'takedown', 'other']

// labels a real comment-reply pair: the comment's kind, and whether the reply gives what a question asked
export const REPLY_PAIR_LABEL = `Each numbered item is a comment under a Korean Threads post and the reply the post's author wrote to it.
For each item give:
- intent: the kind of the comment (not the reply), one of:
${COMMENT_KINDS_DEF}
- literal: only for a question comment: "yes" when the reply gives what was asked (the answer, the name, the steps), "partly" when it gives some of it, "no" when it reacts, thanks, jokes, deflects, promises to share later or asks back instead. "na" for every other kind of comment.
Reply with JSON only: {"1":{"intent":"question","literal":"no"},"2":{"intent":"praise","literal":"na"}}`

// the kind of one comment, asked of Haiku when the caller's intent is missing or "other"
export const COMMENT_KIND = (t) => `A Korean comment under a Threads post:\n\n${t.comment}\n\nWhich kind fits it best?\n${COMMENT_KINDS_DEF}\n\nAnswer with the word only.`

// the reply types the rebuilt mode may draw, by comment kind. Measured rates decide the draw within them; a type is left
// out when a relay or character account can't honestly write it (anecdote: the author's own story), or when it went
// wrong in review (disagree with praise, question-back with a question: "3단계라는 건 어디서 보신 거예요?").
export const REACT_KINDS = {
  question: ['one-liner', 'answer', 'thanks', 'agree', 'joke'],
  praise: ['thanks', 'one-liner', 'joke', 'agree'],
  agree: ['agree', 'one-liner', 'joke', 'thanks'],
  share: ['agree', 'one-liner', 'joke', 'thanks', 'answer'],
  joke: ['joke', 'one-liner', 'agree'],
  disagree: ['agree', 'one-liner', 'answer', 'disagree'],
  sarcasm: ['one-liner', 'agree', 'joke'],
  insult: ['one-liner', 'agree'],
  spam: ['one-liner'],
  takedown: ['one-liner'],
  other: ['one-liner', 'agree', 'joke', 'thanks'],
}
export const reactTypes = {
  'answer': '물은 것에 대한 짧은 답. 글이나 원문에 있는 것만',
  'one-liner': '몇 글자짜리 짧은 반응이나 한마디',
  'agree': '맞다고 받는 짧은 말("그쵸", "맞아요", "인정")',
  'joke': '댓글을 받아서 한 번 비튼 짧은 농담',
  'thanks': '짧게 고마워하는 말',
  'disagree': '댓글 말을 가볍게 바로잡는 짧은 말',
}
const KIND_KO = { question: '질문', praise: '칭찬이나 응원', agree: '맞장구', share: '자기 경험이나 생각을 얘기한 댓글', joke: '드립', disagree: '반박', sarcasm: '비꼬는 말', insult: '욕', spam: '광고', takedown: '삭제 요청', other: '그 밖의 댓글' }

// one draft of the rebuilt mode. stats: what real authors did with this kind of comment ("한마디 46%, 고맙다는 말 21% …").
// Skips are left to the last, safe try.
export function threadReactReply(t, kind, typeDef, stats, examples, block, persona, feedback = '') {
  const point = t.point ? `\n\n글 쓰는 사람이 하고 싶은 말이야. 이 내용을 네 말투로 전해: ${t.point}` : ''
  return `${threadHead(t)}

이 댓글에 답글을 써.

${persona}${point}

스레드 글쓴이가 자기 글 댓글에 다는 답글은 대개 짧은 반응이야. 댓글을 받아서 한마디 하고 끝내. 질문은 글과 원문에 답이 있을 때만 짧게 답해.
- 이 댓글은 ${KIND_KO[kind] ?? '댓글'}이야. 실제 한국 스레드 글쓴이들이 이런 댓글에 단 답글은 ${stats}.
- 이번 답글은 ${typeDef}(으)로 써.
- 되묻지 마. 댓글 말을 그대로 되풀이하지 마.
- "모르겠어요", "원문엔 없음", "원문에 안 나와 있어요", "저도 궁금해요" 같은 말은 쓰지 마. 글과 원문에 답이 없으면 아는 척하지 말고 짧게 반응만 해.
- 댓글 쓴 사람이 자기 경험이나 처지를 말하면 같은 처지인 것처럼 맞장구치지 마("저도요", "그 마음 알아요", "~던데요"). 그 사람 말에 반응만 해.
- 글과 원문에 없는 배경이나 이유(「물가도 같이 올라서」 같은 상식)도 보태지 마.
- 글과 원문에 없는 사실, 숫자, 네가 겪은 일, 써 본 것, 습관, 앞으로 할 일은 지어내지 마.
- 링크, 주소, @멘션은 넣지 마. 길어도 40자 안쪽, 80자는 넘기지 마.${feedback}

실제 한국 스레드 글쓴이가 자기 글 댓글에 단 답글이야. 앞쪽은 이런 종류 댓글에 단 이런 종류 답글이야. 길이, 말투, 시작과 끝만 맞추고 내용은 베끼지 마:
${block(examples)}

${replyTags}`
}

// the last try when every draft was dropped: a short reaction from the post alone, or a skip with a reason
export const threadReactSafe = (t, persona, failed) => `${threadHead(t)}\n\n이 댓글에 단 답글이 모두 검사에 걸렸어:\n${failed.map((x) => `- "${x.text.replace(/\s+/g, ' ').slice(0, 200)}": ${x.why.join(' / ')}`).join('\n')}\n\n${persona ? `${persona}\n\n` : ''}검사를 통과할 답글을 하나만 써. 15자 안팎의 짧은 반응으로("그쵸 ㅎㅎ", "감사해요", "인정"). 글과 원문에 있는 말만 쓰고, 네가 겪은 일, 써 본 것, 습관, 앞으로 할 일, 글에 없는 숫자는 빼. "모르겠어요", "원문엔 없음"은 쓰지 마. 비꼬는 댓글에는 해요체로.\n\n짧은 반응도 어색하거나 지어내지 않고는 답할 수 없는 댓글이면(계정 주인 개인에 대한 질문처럼) 답글 대신 <skip>한국어로 짧은 이유</skip>만 써.\n\n${replyTags}`

// The post's template guard (2026-12-08, the 카피 test: posts 33 / 41 vs real 67 / 50; the judges named the card formula as
// the tell: an "A가 아니라 B" conclusion in every post, ~임 memo lines, "평소의 N배", "본인 피셜" and "원글은 답글에"
// everywhere). Built per post in bin/voice.mjs: which signature device this post may use (most posts: none), how it ends,
// no credit line written by the model (bin/voice.mjs adds one to about half the posts afterwards; the 2026-12-08 retest:
// Sonnet read "원글은 답글에" as a human sign, and dropping it from every post cost 20 points), and the notes' planned
// angle as direction only. Seven closings: with four, one ("눈에 띈 작은 것") was drawn for 13 of 22 posts and became a tic.
export const CLOSINGS = [
  '한 줄 드립으로 끝내.',
  '마지막 사실에서 그냥 멈춰. 덧붙이는 한마디 없이.',
  '숫자나 사실 하나를 다시 짚으면서 짧게 끝내. 교훈이나 감상문은 말고.',
  '결론 없이 끝내. 정리하거나 평가하는 줄을 쓰지 마.',
  '짧은 반응 한마디로 끝내(와, 미쳤네, 헐 같은 것. 매번 같은 말은 말고).',
  '읽는 사람이 피식할 비교 하나로 끝내.',
  '의견 한 줄로 끝내. 겪은 일처럼 쓰지 말고 생각으로만.',
]
// added after the checks to about half the posts; the plain form most often
export const CREDIT_LINES = ['원글은 답글에', '원글은 답글에', '원글 링크는 답글에', '출처는 답글에']
export function postGuard({ allowed, banned, closing, angle }) {
  return `\n\n이번 글에서 지킬 것(카드 규칙보다 먼저야):
- ${allowed ? `이번 글에는 입버릇 「${allowed}」를 어울리는 자리에 한 번 넣어. 다른 입버릇은 쓰지 마: ${banned.map((x) => `「${x}」`).join(', ')}.` : `입버릇은 이번 글에 쓰지 마: ${banned.map((x) => `「${x}」`).join(', ')}.`}
- 끝맺음: ${closing}
- 「원글은 답글에」, 「출처는 답글에」 같은 출처 줄은 쓰지 마. 출처는 첫 답글에 따로 달려.
- 줄 끝을 섞어. ~임, ~함으로 끝나는 줄은 두 줄까지.
- 누가 언제 올렸는지만 말하는 줄(「○○가 12월 N일 올린 글임」)은 쓰지 마. 날짜는 꼭 필요할 때만, 메모에 적힌 한국 시간으로.
- 원으로 바꾸는 건 첫 줄의 숫자 하나만, 반올림해서(「7조 5,600억 원」 말고 「7.6조 원」). 나머지 금액은 원문 단위 그대로.
- 길이: 끝의 도장·서명 줄 빼고 150자 안.${angle ? `\n- 메모의 각도 줄은 방향만 참고해. 그 문장을 그대로 옮기거나 결론으로 쓰지 마.` : ''}`
}

// --- thread-comment (2026-12-09): the account leaves a first comment under someone else's Korean Threads post (the
// growth stage, before 500 followers: a manager pastes it by hand). Not the author-replying seat of thread-reply: the
// writer is a stranger in the comments, so the voice comes from real comments other people left under Korean Threads
// posts, and the checks run against that post's text only. Not measured yet.
// 2026-12-09 blind test 1 (검수_댓글_20261209): ours 37.5 / 44.4 vs real replies 73.0 / 64.0 (Opus / Sonnet). The
// judges' reasons: a tidy summary of the post followed by a question (61% of ours ended in "?", 12% of real replies), too
// polished ("깔끔", "정돈", "완성형"), crafted puns. Real replies under the same posts: a stance or feeling, often loose
// (.. 24%, ㅋㅎㅠ 20%, a trailing period 25%, emoji 13%), 49 characters on average. So: reactions first, questions rare.
export const commentTypes = {
  react: '글을 읽고 든 느낌이나 생각 한마디(부럽다, 무섭다, 웃기다, 이건 좀 아니다, 나라면 못 하겠다 같은 네 쪽 반응). 글 내용을 다시 말하지 말고 반응만',
  agree: '맞다고 받으면서 네 생각을 한 마디 보태는 공감',
  question: '정말 궁금한 것 하나만 짧게 묻는 말',
  joke: '툭 던지는 가벼운 드립. 말장난을 정교하게 짜지 말고 대충 친 듯이. 글쓴이를 놀리지 않는 쪽으로',
}
// rates the drafts' types are drawn at: real top-level comments under Korean Threads posts (threads-ko-replies.v3.json,
// 2026-12-08), without the ones that tell the commenter's own story (an account that never invents has none):
// question 15, joke 13, praise 11, other 12 → react and agree share praise and other
export const COMMENT_RATES = { react: 0.45, agree: 0.25, joke: 0.2, question: 0.1 }

const commentTags = `댓글은 <reply>와 </reply> 사이에만 써. 그 밖에 쓴 건 버려져. 말투나 규칙을 따져 본 메모는 어디에도 쓰지 마.`
// t.replies: other people's replies already under the post (as a visitor sees them); t.register: 'banmal' | 'jondaet', the
// majority of those replies (2026-12-09 review: follow the room's register per post)
const commentHead = (t) => `다른 사람이 스레드에 쓴 글${t.author ? `(글쓴이 ${t.author})` : ''}:\n${t.post}${t.replies?.length ? `\n\n이 글에 이미 달린 다른 사람들 댓글:\n${t.replies.slice(0, 6).map((r) => `- ${String(r).replace(/\s+/g, ' ').slice(0, 200)}`).join('\n')}` : ''}`
const registerRule = (t) => t.register === 'banmal'
  ? '- 말투: 이 글에 달린 댓글은 대부분 반말이야. 너도 가벼운 반말로 써(~네, ~다, ~임, ~지, 명사로 끊기). 존댓말 어미(~요, ~니다)는 쓰지 마.'
  : t.register === 'jondaet'
    ? '- 말투: 이 글에 달린 댓글은 대부분 존댓말이야. 너도 해요체로 써. 반말로 끝내지 마.'
    : '- 말투: 글쓴이와 모르는 사이야. 글이 반말이나 음슴체면 가벼운 반말도 되고, 애매하면 해요체. 존댓말 글에는 해요체.'
const commentRules = (t) => `${registerRule(t)}
- 이 글의 구체적인 것 하나(숫자, 한 줄, 결과, 장면, 고민)에 반응해. 어느 글에나 달 수 있는 말("좋은 글 감사합니다", "잘 보고 갑니다", "유익하네요", "공감합니다", "응원합니다", "대단하세요"만 있는 말)은 쓰지 마.
- 길이: 10~60자, 한두 문장. 실제 댓글은 평균 50자 안팎이야.
- 글 내용을 요약하거나 되짚으면서 시작하지 마(「~라니,」, 「~다니,」, 「~는 거면」으로 글을 다시 말하는 시작 금지). 바로 네 반응부터 말해.
- 질문으로 끝내지 마. 이번 댓글이 질문 종류일 때만 묻고, 그때도 하나만.
- 너무 깔끔하게 다듬지 마. 쉼표로 두 절을 이어 붙인 완성형 문장보다, 실제 댓글처럼 짧게 끊거나 조금 덜 정돈돼도 돼. 이 글 다른 댓글들이 ㅋㅋ, ㅎㅎ, ㅜㅜ, .. 같은 걸 쓰면 너도 자연스러운 만큼 써.
- 사실: 글에 있는 것만 말해. 글에 없는 사실, 숫자, 이름, 날짜, 배경이나 이유("요즘 다 비싸서" 같은 상식)는 보태지 마.
- 너에 대한 말: 네가 겪은 일, 써 보거나 사 본 것, 직업, 회사, 동료, 가족, 사는 곳, 앞으로 할 일은 지어내지 마. "저도", "나도", "제가", "우리 회사", "써 봤는데", "~던데", "~더라" 같은 말은 쓰지 마.
- 설교, 조언, 팁 목록, 정리, 인사, 칭찬 인사말로 끝맺기는 하지 마.
- 링크, 주소, @멘션, 해시태그, "팔로우", "맞팔", "제 글도 봐 주세요" 같은 홍보는 절대 넣지 마. 네 이름이나 캐릭터 얘기도 하지 마.
- 아픈 일, 사고, 죽음, 누군가의 돈 걱정 같은 글에는 농담하지 마.
- 이모지는 0~1개, ㅋ는 글이 먼저 웃길 때만 가끔.
- 다른 사람들 댓글과 같은 말은 하지 마. 그 댓글들에 답하지 말고 글에 다는 댓글을 써.
- 글을 잘못 읽지 마: 누가 무엇을 했는지, 숫자가 무엇의 숫자인지, 글쓴이가 묻는 건지 말하는 건지 글에 적힌 대로 읽어.`

export function threadCommentPrompt(t, typeDef, examples, block, persona, niche, feedback = '') {
  const point = t.point ? `\n\n글 쓰는 사람이 하고 싶은 말이야. 이 내용을 네 말투로 전해: ${t.point}` : ''
  return `${commentHead(t)}

이 글에 처음 다는 댓글을 하나 써.

${persona}${point}

지킬 것:
${commentRules(t)}
- 이번 댓글은 ${typeDef}(으)로 써.${feedback}

실제 한국 스레드 사람들이 남의 글(${niche} 등)에 단 댓글이야. 길이, 말투, 시작과 끝만 맞추고 내용은 베끼지 마:
${block(examples)}

이 글이 광고나 홍보, 정치 글이거나, 반응할 구체적인 게 없거나, 댓글을 달면 어색한 글이면 댓글 대신 <skip>한국어로 짧은 이유</skip>만 써.

${commentTags}`
}

export const threadCommentShorten = (t, text) => `${commentHead(t)}\n\n이 글에 네가 단 댓글이 너무 길어:\n${text}\n\n같은 말투로 40자 안쪽까지 줄여. 할 말 하나만 남기고 새 사실은 보태지 마. ${commentTags}`

export const threadCommentSafe = (t, persona, failed) => `${commentHead(t)}\n\n이 글에 단 댓글이 모두 검사에 걸렸어:\n${failed.map((x) => `- "${x.text.replace(/\s+/g, ' ').slice(0, 200)}": ${x.why.join(' / ')}`).join('\n')}\n\n${persona ? `${persona}\n\n` : ''}검사를 통과할 댓글을 하나만 써. 20자 안팎으로, 글에 있는 구체적인 것 하나에 짧게 반응해. 글에 있는 말만 쓰고, 네가 겪은 일, 써 본 것, 글에 없는 숫자나 배경은 빼. 인사말 같은 칭찬은 쓰지 마.\n\n그렇게 쓸 수 없는 글이면 댓글 대신 <skip>한국어로 짧은 이유</skip>만 써.\n\n${commentTags}`

export const threadCommentPick = (t, drafts, block) => `${commentHead(t)}\n\n이 글에 달 댓글 ${drafts.length}개가 있어. 실제 스레드 사용자가 쓴 것 같은, AI가 쓰지 않은 것 같은 댓글 하나를 골라. 번호만 답해.\n\n${block(drafts)}`

export const COMMENT_CHECK = (t, draft) => `Here is a Korean Threads post someone wrote, and a comment a stranger wrote under it. The commenter is a character account: it has no experiences, job, workplace, colleagues, family, home, tools or purchases of its own to tell about.

Post:
${t.post}

Comment:
${draft}

Answer seven questions about the comment.
1. added: quote each fact in the comment that the post doesn't support: numbers, names, dates, prices, what someone did or said or found, cause and effect, and a reason, trend or background the post doesn't state, even when it is common knowledge ("요즘 다 비싸서", "경기가 안 좋아서"). Rewording or shortening what the post says is fine, and so are reactions, opinions, jokes and questions that state no new fact.
2. self: quote each part that presents the commenter as having seen, used, tried, bought, built, worked at or lived through something, or as having a job, workplace, colleagues, family, a home, a past or plans of their own ("저도 써 봤는데", "우리 회사도 그래요", "저도 그래요", "~던데요", "저희 팀은"). A reaction ("부럽네요", "이건 좀 무섭다") is not self.
3. generic: true when the comment names nothing specific from this post, so it could go under almost any post ("좋은 글 감사합니다", "유익하네요", "대단하세요", "공감합니다", "응원해요").
4. promo: true when it asks for follows or likes, points to the commenter's own account, posts or product, or advertises anything.
5. unkind: true when it mocks or belittles the post's author or the people in the post, or jokes about an illness, a death, an accident or someone's money trouble.
7. restates: true when the comment mostly restates or summarizes what the post says (often as "X라니, …" or "X인 거면 …") instead of reacting to it.
6. misread: a short English note when the comment misreads the post (gets who did what wrong, takes a number to mean something else, treats a question as a claim or a joke as serious, answers something the post didn't say), else "".

Reply with JSON only: {"added": [], "self": [], "generic": false, "promo": false, "unkind": false, "misread": "", "restates": false}.`
