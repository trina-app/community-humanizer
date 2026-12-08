---
name: community-humanizer
description: Writes a reply or a post for an online community the way regulars there write, from real comments and posts of that same community. Reddit (any subreddit) and Clien (클리앙) for now, plus a Threads mode for a Korean AI-news relay account (its posts, and its replies to comments under its own posts; not measured yet). Use when someone asks to draft a Reddit comment or reply, a Reddit post, a 클리앙 댓글 or 글, a 스레드 글 or 스레드 답글 for the AI-news account, "write a reply to this thread", "레딧 답글 써줘", "이 글에 댓글 달아줘", "r/selfhosted에 올릴 글 써줘", "스레드 댓글에 답글 써줘". It never posts anything and never invents experience.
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

## Threads: a Korean AI-news relay account (not measured yet)

For an account that relays AI news on Threads, in Korean. Nothing here has had a blind test.

Reply to a comment under the account's own post:

```bash
node "<this skill's folder>/bin/voice.mjs" thread-reply --input comment.json
```

```json
{ "post": "<our post text>", "source_text": "<the original the post relays>", "comment": "<the comment to answer>", "context": ["<earlier comments in the chain, oldest first>"], "point": "<optional: what to say>", "intent": "<optional: the comment's intent, e.g. sarcasm>" }
```

- The voice comes from replies that Korean AI creators on Threads wrote to commenters under their own posts. If fewer than 5 are available, it uses Clien 모두의공원 comments instead and says so.
- It answers in 해요체, or 반말 only to a clearly friendly 반말 comment. It says only what the post or `source_text` says. If the post doesn't say it, it points to the source at the end of the post. Drafts with a link, an @mention or over 480 characters are flagged.
- Fact check: each draft is checked against the post and `source_text`. A draft that states a fact, number or pairing they don't support is dropped ("A and B go to C/D" doesn't say A goes to C). A 반말 draft is dropped when the comment is sarcastic (from `intent`, or asked of Haiku when `intent` is missing). If every draft is dropped, it writes once more; if that fails too, `drafts` is empty and `pick` is -1. Dropped drafts and the reasons are in `dropped`.

Write a post from the source's facts:

```bash
node "<this skill's folder>/bin/voice.mjs" post --to threads/ko-ai --title "<fact headline>" --notes "<facts, numbers and quotes from the source>"
```

`--notes` holds the source's facts, not a story about the user. The post must not sound like the writer used or saw anything. It is checked against the notes twice: once for claims about the writer, once for any news fact. Anything extra is listed under "메모에 없는 내용". Threads allows 500 characters a post. Over 480 is flagged, so shorten it or split it between paragraphs.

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
