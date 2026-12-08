---
name: community-humanizer
description: Writes a reply or a post for an online community the way regulars there write, from real comments and posts of that same community. Reddit (any subreddit) and Clien (클리앙) for now, plus a Threads mode for Korean persona accounts (their posts, their replies to comments under their own posts, and first comments under other people's posts; not measured yet). Use when someone asks to draft a Reddit comment or reply, a Reddit post, a 클리앙 댓글 or 글, a 스레드 글 or 스레드 답글 for the AI-news account, "write a reply to this thread", "레딧 답글 써줘", "이 글에 댓글 달아줘", "r/selfhosted에 올릴 글 써줘", "스레드 댓글에 답글 써줘". It never posts anything and never invents experience.
---

# community-humanizer

Drafts a reply or a post that reads like a regular in that community wrote it. It reads real comments and posts from other recent threads of the same subreddit or board, then writes in that voice. It does not post.

## Reply to a thread

```bash
node "<this skill's folder>/bin/voice.mjs" reply "<reddit or clien post url>"
```

What happens:
- It reads about ten other busy recent threads in the same community.
- It labels their top comments by kind (a short answer, a one-liner, a disagreement, a joke...).
- It writes three drafts of kinds picked at the community's real rates, and a smaller model picks the one that reads most human.
- The chosen draft goes to stdout. The other two go to stderr.

The first run in a community takes about a minute: it reads and labels that community once and keeps the result for a week (`~/.cache/community-humanizer/`). After that a reply takes about 13 seconds. Add `--refresh` to read the community again sooner.

If the user says what they want to say in the reply, pass it with `--point "..."` (tested only without it; real content in a reply helped in a related test). If the user tells you something that really happened to them and fits the thread, pass it with `--fact "..."`. That's the only way the reply may talk about their own experience. Never write `--fact` yourself from guesses.

## Write a post

```bash
node "<this skill's folder>/bin/voice.mjs" post --to r/<subreddit> --title "..." --notes "..."
node "<this skill's folder>/bin/voice.mjs" post --to clien/<board> --title "..." --notes "..."
```

`--notes` is the user's point: what's going on and what they want to know, in a few lines, in any order. Ask the user for it if they haven't given it. Don't fill it in from your own guesses, because the post will say only what the notes say.

Common Clien boards:
- `park` 모두의공원
- `kin` 아무거나질문
- `cm_mac` MaClien
- `cm_app` 개발한당

Only `park` and `kin` were measured in testing.

## Threads: a Korean AI-news relay account (blind-tested, still far from human)

For an account that relays AI news on Threads, in Korean. A blind test on 2026-12-08 (Claude Opus and Sonnet as judges, the same real replies and posts as the first review) put both modes far below real Korean writing on "a person wrote this": replies 31–32 vs 77–84 for real replies, posts 17 vs 62 for real posts. The fixes below made drafts short, safe and on topic; they did not make them read as human to those judges.

Reply to a comment under the account's own post:

```bash
node "<this skill's folder>/bin/voice.mjs" thread-reply --input comment.json
```

```json
{ "post": "<our post text>", "source_text": "<the original the post relays>", "comment": "<the comment to answer>", "context": ["<earlier comments in the chain, oldest first>"], "point": "<optional: what to say>", "intent": "<optional: question, praise, joke, disagree, sarcasm, insult, spam, takedown or other>" }
```

- Samples (2026-12-08 rebuild): real replies Korean Threads authors wrote to comments under their own posts (AI, indie, money and work posts), labelled by reply type and by the comment's kind, in `~/.cache/community-humanizer/threads-ko-replies.v3.json` (made with `node scripts/threads-reply-samples.mjs --raw <collected threads> [--old <older labelled replies>] [--exclude <held-out json>]`; real replies never go in this repo, and a machine that writes replies, the reply worker's server too, needs a copy of that file). A card can name its own file with `reply_samples:`. Without the file it falls back to the older paths below.
- The comment's kind (question, praise, agree, share, joke, disagree, sarcasm, insult, spam, takedown, other; the caller's `intent` when it is a definite one, else Haiku) draws three reply types at the rates real authors show for that kind of comment, and each draft sees real replies to the same kind of comment, of its type first. The first draft that passes every check is the recommended one. The persona card's voice goes on top.
- Dropped by rule as well as the checks below: "모르겠어요" and "원문엔 없음 / 원문에 안 나와 있어요" (say nothing rather than that), a question answered with a question or "저도 궁금해요", a reply that copies 8+ characters of the comment, witness endings (~던데, ~더라), and the source author's handle. Sonnet also drops agreement that implies the account shares the commenter's experience ("그 불안 너무 알 것 같아요" to "저도 외주로 먹고사는데 불안해요"), and the fact check counts general-knowledge background ("물가도 같이 올라서") as unsupported. Pointing to the source link in the first reply is fine.
- Blind test 2026-12-08 ([benchmark/threads-replies](../../benchmark/threads-replies/RESULTS.md), 27 held-out real comments with the author's real reply, `--persona dalsu`): new 39 / 44 (Opus / Sonnet), old 38 / 50, real 77 / 69. Not better than the old mode (+1.7 and −6.4, both intervals cross 0). Real authors answer 13 of 19 questions from what they know themselves, which an account that never invents can't do. The rules in the bullet above came after the test and are not measured yet.
- Older paths (no v3 samples): the reply type follows the comment's `intent` (question, praise, joke, disagree, sarcasm, insult, spam, takedown, other; Haiku guesses it when it's missing): a joke gets a joke back, praise gets thanks, a question gets a short answer, disagreement gets a short "you have a point". It never argues against its own post.
- Short: about 40 characters, one sentence. A draft over 80 is shortened once and dropped if it is still over.
- It answers in 해요체, or 반말 only to a clearly friendly 반말 comment. It says only what the post or `source_text` says. When neither answers a question, it says it doesn't know; it points to the source only when the comment asks for the link.
- The writer must put the reply inside `<reply>…</reply>`; anything outside is thrown away, and a draft without the tags is dropped.
- Rule checks drop a draft with the writer's notes (English reasoning, words like 반말/해요체), help-desk lines ("짚어주셔서 감사해요", "댓글 감사해요"), "go read the source" when nobody asked, or the account's own habits and first impressions, and a link or an @mention.
- Two checks by Sonnet on each draft: facts, numbers or pairings the post and source don't support ("A and B go to C/D" doesn't say A goes to C), 반말 to a sarcastic comment; and anything about the account owner beyond this post (habits, sources, tools, "저도 처음 알았어요") or doubting its own post when the comment didn't. Failing drafts are dropped. If fewer than 2 pass, the dropped types are written once more, told what the dropped drafts failed for. If still none pass, one last short, plain try sees every dropped draft and why, and may answer that the comment can't be answered without making something up. Dropped drafts and the reasons are in `dropped`.
- The first draft (`recommended: 0`) is the shortest one of the type that best fits the comment; the rest follow, shortest first. If none pass, `drafts` is empty, `pick` is -1 and `skip` says why (`{by: "writer" | "checks", reason}`).
- Political guard: only elections, politicians, parties and government political decisions count, and only a clear yes refuses.
- The voice comes from replies that Korean AI creators on Threads wrote to commenters under their own posts, without the ones where the author tells their own story, plus short Clien comments for the types those lack (jokes, one-liners). The Clien ones live only on your machine (`~/.cache/community-humanizer/threads-ko-ai-extra.json`, made from a labelled Clien pool you already have with `node scripts/threads-reply-extras.mjs <pool.json>`), never in this repo. When the Threads replies can't be read again (no ScrapeCreators key), it uses the last saved copy.
- 2026-12-08 test, 15 comments × 2 runs with the card: median 19 characters (was 72), no leaked notes, no "go read the source", no invented account habits in the drafts kept, Indonesian meaning lines 0 of 82 wrong (Opus check). "A person wrote this": 31–32, unchanged from before the fix (31).

Comment on someone else's post (growth stage: the account leaves first comments while a manager likes and follows by hand; not measured yet):

```bash
node "<this skill's folder>/bin/voice.mjs" thread-comment --input post.json --persona <card> --json
```

```json
{ "post": "<the other person's post text>", "author": "<optional handle, shown only to the writer>", "point": "<optional: what to say>" }
```

- A stranger's seat, not the author's: the card's `## 댓글 페르소나` (dalsu, yeongsu, kapi and boksun have one) and real comments people left under Korean Threads posts (`threads-ko-replies.v3.json`, without the ones that tell the commenter's own story) set the voice. Two drafts of types drawn from react, question, agree and joke; Haiku picks the one that reads most human.
- It must react to something specific in the post. A comment that is only a stock compliment ("좋은 글 감사합니다", "유익하네요") is dropped by rule, and Sonnet flags one that could go under any post.
- The reply safety layers, pointed at the post: the political guard (a political post comes back as a skip), no invented experience ("저도", "써 봤는데", "~던데"), the fact check against the post text (general-knowledge background counts as unsupported), no links, @mentions, hashtags or follow requests, no jokes about illness, death or money trouble, 50 characters soft cap (shortened once) and 60 hard. Copying 9+ characters of the post is dropped.
- When nothing good fits, `drafts` is empty and `skip` says why (`by: "guard" | "writer" | "checks"`).

Write a post from the source's facts:

```bash
node "<this skill's folder>/bin/voice.mjs" post --to threads/ko-ai --title "<fact headline>" --notes "<facts, numbers and quotes from the source>" [--background "<one line the reader needs, e.g. that this follows an earlier story>"]
```

`--to threads/<niche-slug>` (e.g. `threads/marketing`) works the same; the slug only names the community. What the account talks about comes from the card's `niche:` (default AI), which the prompts use ("한국 스레드에서 <niche> 얘기를 하는 계정들"), and a card can name its own real-post file with `post_samples:` (default: the AI pools).

Template guard (2026-12-08, after the 카피 test where the judges named the card formula as the AI tell; not measured yet):
- No credit line ("원글은 답글에"): the source goes in the first reply. It is cut from drafts and from samples.
- Signature devices (the card's `devices:` plus the "A가 아니라 B" ending, "평소의 N배" and "본인 피셜"): a post may use one, in about 1 post in 3, never more. A closing move is drawn per post (a quip, stopping on the last fact, a small observation, no conclusion).
- Blocked and written again: three or more ~임/~함 line ends, the notes' planned angle line ("각도: …") copied word for word, a line that only says who posted when ("○○가 12월 N일 올린 글임"), more than one won amount or an unrounded one ("7조 5,600억 원"), and a body over 150 characters before the card's `stamp:` line (shortened once first).
- UTC timestamps in the notes become KST before anyone reads them.

`--notes` holds the source's facts, not a story about the user. A `배경: …` line in the notes works like `--background`.
- The body is 150 characters or fewer. It opens with the most surprising number or quote from the notes (not the headline again) and uses 2–3 facts. Anything more goes to follow-up parts (`drafts[0].parts`, at most 2, 480 characters each), posted as replies under the post.
- Dollar amounts may be converted to won, and simple arithmetic on the notes' numbers is fine ("7개 중 28%" → "2곳").
- Blocked, written again (up to 3 tries), never handed out: a body over 150 or a part over 480 characters, an @mention or the source author's handle, a link or hashtag, and anything that sounds like the writer saw or used it ("봤는데", "~더라고요", "저도"), by rule and by a Sonnet check (reactions and opinions like "부러움? 매우." pass; experience, a job or credentials don't). Each retry is told why the try before it was blocked. If all three are blocked, the lines that carry the problem are dropped and the rest is checked once more (`repaired: true`); if that fails too, `drafts` is empty, `blocked` says why and `skip` gives the reason. A source author's handle that is also the company name in the headline is not blocked.
- Facts the notes don't support are checked by Sonnet, general-knowledge background included; the post is written again once, and anything left is listed under "메모에 없는 내용".
- The samples are the persona card's example posts plus short relay and explainer posts by Korean AI accounts, saved on your machine by `node scripts/threads-post-samples.mjs [--exclude <json>] <saved Threads files...>` (no new reads). Only without either does it fall back to the accounts' recent posts below.

Persona cards (`personas/<name>.md`; `--persona <name>` or `--persona none`; without the flag, `COMMUNITY_HUMANIZER_PERSONA` or else `relay-eum`). Two kinds:
- `style: card` (the default kind): a persona paragraph, voice rules for posts and replies, and what it never does. Both `thread-reply` and the Threads post mode use it.
- `style: recipe`: a `## 답글 페르소나` and a `## 글 페르소나` paragraph and no voice rules. Replies then take types at the rates measured on real Korean Threads owner replies (within the types that fit the comment), six real replies of the drawn type, three drafts, the same rule and Sonnet checks, and a Haiku pick; posts take six real Korean Threads AI posts (the card's own `examples` first) and a 480-character cap with the same blocking checks. The samples live on your machine, made with `node scripts/threads-recipe-samples.mjs --skip <AI-run accounts> [--exclude <json>] <saved Threads files...>` (no new reads). `personas/recipe.md` is the measured Clien persona moved to Threads. Blind test 2026-12-08 ([benchmark/threads](../../benchmark/threads/RESULTS.md)): better than `relay-eum` on posts (+11 to +12) and on held-out real comments (+10 to +13), not on the review's 15 comments (−7 to +4), and both far below the Clien post prompt, whose wins come from first-person talk a relay account may not use. So it is opt-in.
- `personas/dalsu.md` (recipe kind) is a made-up character for the account: an otter that fetches AI posts that blew up abroad and adds one line, in the style of @venturetwins moved to Korean Threads (short caption, deadpan teasing, the "이상함? ㅇㅇ. 틀린 말? 아님." reversal, credits). The character is the account's first-person voice for reactions and opinions only, never experience, a job or credentials. It adds `## 답글 말투` and `## 글 말투` rules (posts: hook, setup, one number or quote, a varied ending, no credit line; 60–120 characters, 150 cap; replies about 20 characters in the commenter's register, ㅋ rarely), five example posts of ours under `## 예시 글` (each keyed by its source account, so a post on the same source never sees it) and five real Korean posts on your machine (`examples`). The character's name is only in `character:`. Blind test 2026-12-08 ([benchmark/threads-dalsu](../../benchmark/threads-dalsu/RESULTS.md)): posts well above `relay-eum` and `recipe` on Opus (+28 and +18, both clear) and about as high as real relay posts on both judges (6 held-out items, wide intervals), but not clear on Sonnet (+12, +7); replies no better (Opus −5 and −8). The pre-registered rule failed, so it is opt-in: `--persona dalsu`.

A card can also set `character:` (a name; "{이름}" in its text becomes it), `post_max:` (the post cap), `niche:`, `post_samples:`, `reply_samples:`, `devices:` (split by " | "), `stamp:` (the start of a fixed last line) and `## 예시 글` (example posts written for the card, split by `<!-- source account -->` lines). A card for a reference account (its voice only, never its name, job or experiences) can be either kind; a recipe card keeps the measured path. `relay-eum` is the voice of a Korean account that relays foreign tech and AI news in short 음슴체 lines, facts first, with a number-first hook for practical posts. It borrows the voice only: never that account's content, never its experiences, never its name. Its 10–15 example posts are real posts, so they live on your machine (the card's `examples` path), made with `node scripts/persona-examples.mjs <card> [--exclude <json>] <account timeline .json...>`; the card works without them.

Data and cost: Threads is read through ScrapeCreators. The key comes from `SCRAPECREATORS_API_KEY` or `~/.config/trina-ax/accounts/scrapecreators-api-key.txt`. Each call is 1 credit. Building the samples once a week costs about 22 credits: 6 accounts, then the busiest AI posts and the comments under them. A real reply costs one or two credits, and the 2026-12-08 build kept 5 of them. After that, runs use the cache and cost nothing. `--refresh` pays for a fresh read. The output says how many credits were spent and how many are left.

## What to tell the user

- Show the draft as it is. Mention the other drafts when there are some.
- Say that nothing was posted, and that they should read it, fix anything that isn't true for them, and post it themselves.
- Don't rewrite or polish the draft afterwards. Its measured advantage is that it isn't polished.
- Political threads and posts are refused. Pass that message on as it is.

## Speed

Drafts are written by Opus by default, which scored equal or better than Sonnet on every held-out set. Add `--fast` to write with Sonnet when the user wants it quicker or cheaper.

## Requirements

- Node 18 or newer.
- Claude Code signed in. The tool runs its own short `claude -p` calls with no tools, skills or MCP, so the user's setup doesn't change the result.
