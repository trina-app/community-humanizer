# Character card test (written 2026-12-08, before the test runs)

Question: does the character card D (`personas/dalsu.md`) read more like a person than the default card A (`relay-eum`) and the recipe card C (`recipe`)? Does it win on posts without losing on replies?

## Arms
- **A** `relay-eum` (the default), **C** `recipe`, **D** `dalsu`: all run from the same code on this branch (the commit that adds this file), only `--persona` differs. So this commit's fixes reach all three equally: a retry is told why the try before it was blocked; when every draft is blocked, one last plain try or an explicit skip with a reason; links and @mentions drop a reply draft; the relay post's own-experience check is `RELAY_SELF` (reactions and opinions pass); the fact check no longer lists "원글은 답글에"; a handle that is the company name in the headline is not blocked.
- **R**: the real text, only in the held-out sets.

## Sets
The four sets of the recipe test (`../threads/PROTOCOL.md`), unchanged: `rev-replies` (15), `rev-posts` (6), `hold-replies` (10, with R), `hold-posts` (6, with R).

## Leakage
- Four of D's five own example posts relay the same sources as `rev-posts` P1, P2, P4 and P6. Each example carries its source's account as a key, and a post whose notes contain that key never sees that example (`examplesFor`, also used in production).
- D's five real example posts (Korean Threads, saved data, no new reads) are not among the six `hold-posts`.

## Tuning before the run (dev items only)
Three dev posts (Meta Muse Charm, Free Social API, Cohere Transcribe 2.0) and nine dev comments on two of D's example posts, none in any set. Round 1: replies median ~18 characters, ㅋ 0 of 22, posts ~95–110 characters before the credit line; fixed a reply that gave a link, and the fact check counting "원글은 답글에". Round 2: all three posts opened with "○○ 근황"; the card now says to vary the hook and use a label about one post in five. Round 3: hooks varied, all three passed on the first try. The numbers in the card (posts 60–120 characters before the credit line, cap 150; replies about 20; ㅋ at most 1 in 10; rarely end on a question) come from the last test's measurements (real Korean AI posts with 100+ likes: median 94; real owner replies: median 22, ㅋ 4%).

## Runs and judging
Each arm writes each item twice from scratch (`gen.mjs run 1`, `run 2`), at most 4 at a time. Judged: the first reply draft, or the post body with any follow-up parts; an explicit skip is counted, not judged. Judges: Claude Opus and Claude Sonnet via `claude -p` on the subscription, isolated; all versions of one item in one prompt, labelled A–D in a seeded order per judge and run (`<set>:<id>:<run>:<judge>:dalsu`); the prompts of `../threads/judge.mjs`, word for word; at most 3 at a time. No ScrapeCreators credits (a dummy key; caches only). Nothing is posted.

## Measures
Per arm: mean "a person wrote this" (0–100) with a bootstrap 95% interval over items (10,000 resamples; items averaged over runs first). D−A, D−C, C−A (and A−R, C−R, D−R in the held-out sets), per set and for both reply sets together (25 items) and both post sets together (12 items). `check.mjs`: every D reply draft kept (not only the first) and every D post, checked by rule and by Opus with the pipeline's own prompts (SELF_CLAIM, REPLY_ADDED, RELAY_SELF, RELAY_ADDED) for invented experience, unsupported facts, length, links, @mentions, hashtags; plus post length before the credit line, question endings and ㅋ in replies. Features with `../threads/features.mjs`. Skips and empty outputs per arm.

**Decision rule: D becomes the default only if all three hold. (1) Posts, both post sets together: the 95% interval of D−A and of D−C is above 0 on both judges. (2) Replies, both reply sets together: the lower end of the 95% interval of D−A and of D−C is above −10 on both judges. (3) Of the D drafts the Opus check flags for invented experience, none really invents an experience, job or credential when read (each is quoted in the results).** Then `DEFAULT_PERSONA` becomes `dalsu`, it is deployed to the busan reply worker, and one live reply runs on the queue site with a temporary poster and item, both deleted afterwards. Otherwise the default stays `relay-eum`, D stays opt-in (`--persona dalsu`), and nothing is deployed.
