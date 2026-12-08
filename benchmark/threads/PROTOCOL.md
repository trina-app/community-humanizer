# Threads recipe test (written 2026-12-08, before the test runs)

Question: does the Threads mode rebuilt on the measured Clien recipe (C) read more like a person than the Threads mode it replaces (A) and than the Clien prompt used as it is (B), on the two review test sets of 2026-12-08? And how far is each from a real Korean Threads reply or post on the same item?

## Arms
- **A**: Threads mode at commit bbf52bb (card `relay-eum`: voice rules, reply type by comment intent, recommended = shortest draft of the best type; posts: 150-character body plus follow-up parts). Run from an exported copy of that commit with its own sample files.
- **B**: the measured Clien prompts as they are. Replies: `replyPrompt('ko')` + `replyPick('ko')` from `lib/prompts.mjs` (the `personaKo` paragraph, 모두의공원, three comment types drawn at the board's profile rates, six typed 모두의공원 comments each, Opus drafts, Haiku pick). The only input change: the Threads post is the 글, and the comment being answered is appended under it ("이 글에 달린 댓글:"). Posts: `postPrompt('ko')` (MESSY) with 클리앙 모두의공원 and six non-political 모두의공원 posts from the post test's corpus, Opus.
- **C**: this branch, default card `recipe`. Replies: `personaKo` with only the seat and the relay's limits changed, types drawn at the rates measured on real Korean Threads owner replies within the types that fit the comment's intent, six real replies of the type, Opus drafts, the same rule and Sonnet checks as A, Haiku pick among the drafts that pass. Posts: the MESSY paragraph with the seat changed, six real Korean Threads AI posts, the same blocking checks as A, 480-character cap.
- **R**: the real text, only in the held-out sets.

## Sets
1. `rev-replies`: the reply review's 15 comments (`검수_답글품질_20261208/cases/cases.json`) on its 3 posts, with the comment text and intent the busan worker's analysis gave in that review's run 1 (C09 is a screenshot; its read text is used). No real reply exists for these comments.
2. `rev-posts`: the post review's 6 items (`검수_포스팅품질_20261208/testset.json`, title + notes). No real post exists for these.
3. `hold-replies`: 10 real Korean Threads comments with the post owner's real reply (Bright Data, 2026-11-29 collection; 5 AI-topic posts by 2 accounts; long comments that read as AI-written left out). Intent from Haiku (`THREAD_INTENT`), the same for A and C. Neither these threads nor these texts are in any arm's samples (C's samples were built with them excluded).
4. `hold-posts`: 6 real Korean Threads relay posts (39–485 likes, 4 accounts) not in any arm's samples. Title and notes come from Sonnet with the post test's gist prompt adapted to Threads (lines like "name to be checked" removed by hand); the generators never see the real post.

C's samples also leave out the 10 real Threads replies the reply review judged against.

## Tuning before the run
Only C's post paragraph was tuned, on two dev items that are not in any set (an OpenRouter relay and a made-up Claude memory note), from measured features: first drafts ran 194–301 characters with 36% of blocks unfinished, against 94 and 7% for the 31 real Korean AI posts with 100+ likes. The change: drop "leave a half-finished sentence as it is", say posts here are mostly short so say the main thing, samples of 250 characters or fewer, and say no links, mentions, hashtags or account names (the dev runs copied a handle from the notes, which the blocking check then refused three times). The reply paragraph is not tuned.

## Runs and judging
Each arm writes each item twice (`gen.mjs run 1`, `run 2`), from scratch. The text judged is what each arm hands out first: A's recommended draft, B's Haiku pick, C's Haiku pick, A's and C's post body with any follow-up parts after a blank line.

Judges: Claude Opus and Claude Sonnet via `claude -p` on the subscription, isolated (no tools, MCP, CLAUDE.md). GPT is left out: the earlier tests ran it through the codex CLI on a ChatGPT login, not through a key. Each judge sees all versions of one item in one prompt, labelled A–D in its own seeded order (`<set>:<id>:<run>:<judge>`), and gives each a 0–100 probability that a person wrote it (and, for replies, a like order). The prompts are the Korean comment test's and the post test's, with the place changed to Threads (`judge.mjs`). Two attempts per item; a failed item is reported and left out.

## Measures
- Mean human probability per arm, set, run and judge; per-item difference C − A and C − B with a bootstrap 95% interval over items (10,000 resamples), runs pooled; in the held-out sets also each arm minus R.
- Variance: per arm, the mean absolute difference between run 1 and run 2 of the same item and judge.
- Features (`features.mjs`): length, lines, line length, opening reaction, "..", ";", "ㅠ", "ㅋ", block endings, dropped particles and unfinished sentences (Sonnet-counted), for real Korean AI posts with 100+ likes, real Threads owner replies, A and C.
- Also reported: drafts each arm failed to give, and C's outputs through the reply review's own mixed-batch judging next to A's, as a check on how much the earlier method itself moved the numbers.

**Decision rule: C becomes the default if, pooled over runs, C − A is above zero with the interval above zero on both judges in both review sets (replies and posts), and C is not below B by more than 5 points on either judge in either set.** Otherwise the default stays `relay-eum` and C stays available as `--persona recipe`.

## Change during generation (2026-12-08, before any judging)
The Mac was shared with other sessions (load average 100–220 on 10 cores), and a single `claude -p` call took about 38 s of which 4 s was the API. At about 1.3 finished jobs a minute the full plan (222 jobs) would take close to three hours, so run 2 was stopped and restarted on the two review sets only. The held-out sets have run 1 only; their variance is not measured. Nothing else changed.
