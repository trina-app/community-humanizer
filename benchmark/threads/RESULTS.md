# Threads recipe test results (2026-12-08)

Protocol: [PROTOCOL.md](PROTOCOL.md) (written before the runs; one change during generation, noted there). Judges: Claude Opus and Claude Sonnet, `claude -p` on the subscription; no GPT (the earlier GPT judge was the codex CLI on a ChatGPT login, not a key). Each judge saw all versions of one item at once, in its own order. Scores are 0–100 "a person wrote this", relative within a round.

**Decision rule: FAILED.** C does not beat A on the review replies (Opus −7.0 [−15.9, 0.9], Sonnet +3.9 [−6.0, 14.2]), and C is far below B on posts. The default card stays `relay-eum`; the recipe card is opt-in (`--persona recipe`, or `COMMUNITY_HUMANIZER_PERSONA=recipe`). Nothing was deployed.

## Scores (mean human probability; items averaged over runs first)

| Set | Judge | A (relay-eum) | B (Clien prompt as is) | C (recipe) | R (real) | C − A [95%] | C − B [95%] |
|---|---|---|---|---|---|---|---|
| Review replies, 15 × 2 runs | Opus | 63.5 | 34.7 | 56.5 | – | −7.0 [−15.9, 0.9] | +21.9 [13.2, 30.4] |
| | Sonnet | 54.9 | 43.8 | 58.8 | – | +3.9 [−6.0, 14.2] | +15.0 [2.7, 26.0] |
| Review posts, 6 × 2 runs | Opus | 27.1 | 77.7 | 38.3 | – | +11.3 [0.8, 21.7] | −39.3 [−47.3, −31.9] |
| | Sonnet | 19.8 | 86.3 | 32.0 | – | +12.2 [3.3, 22.5] | −54.3 [−61.5, −46.2] |
| Held-out replies, 10 × 1 run | Opus | 36.5 | 21.5 | 45.6 | 85.3 | +13.3 [3.3, 24.4] | +24.4 [13.9, 35.6] |
| | Sonnet | 42.0 | 32.0 | 49.7 | 78.9 | +9.7 [−7.3, 25.6] | +15.8 [−7.0, 35.8] |
| Held-out posts, 6 × 1 run | Opus | 30.8 | 67.5 | 31.0 | 57.5 | +2.0 [−3.0, 7.0] | −33.0 [−53.0, −13.0] |
| | Sonnet | 26.2 | 70.0 | 38.4 | 44.7 | +13.0 [−4.4, 32.2] | −28.0 [−47.6, −7.6] |

Gap to the real text in the held-out sets: replies A −48.8 / −36.9, C −39.8 / −28.6; posts A −26.7 / −18.5, C −32.0 / −10.8 (Opus / Sonnet). B's posts scored above the real relay posts (+10.0 / +25.3).

Run-to-run variance (mean |run 1 − run 2| for the same item and judge, review sets): replies A 17.0 / 18.9, B 16.4 / 20.9, C 19.0 / 12.5; posts A 4.2 / 8.7, B 8.0 / 3.0, C 12.0 / 15.2. A run's mean moved by up to 20 points (Sonnet, B replies 53.9 → 33.7).

No draft at all (every draft dropped by the checks): C 4 of 58 (a praise comment where every draft said "저도 처음 알았어요"; a held-out comment that asks about the owner's own trade; two posts where every try was refused as the writer's own experience, one of them a false refusal of "챗봇한테 '상담원 연결' 백 번 쳐 본 사람들"). A and B: 0.

## Why B wins on posts
B's posts (median 530 characters) are a person talking: "RSI가 뭔가 했더니 … 얘기더라고요", "저도 남일 같지는 않고", "FDE 실제로 해보신 분 계신가요?". All 18 would be blocked by this mode's own post rules: 11 are over 480 characters and 17 have first-person or witness words. What the judges reward in posts is what a relay account may not say.

## The review's mixed-batch method on the same outputs
The reply review judged 40-odd drafts and 25 real replies in batches of 25; the post review judged 12 of ours and 12 real posts in one prompt.

| | Opus ours | Opus real | Sonnet ours | Sonnet real |
|---|---|---|---|---|
| Replies, A (this run's drafts) | 30.9 | 80.4 | 33.2 | 73.6 |
| Replies, C | 34.2 | 82.8 | 44.5 | 71.8 |
| Posts, A | 17.8 | 67.0 | 9.6 | 60.1 |
| Posts, C | 14.7 | 74.5 | 25.0 | 61.9 |

The same A replies score 31–33 in a mixed batch and 55–64 judged per item. The mixed batch roughly halves our scores; with the real reply in the same frame (held-out sets) the gap is still 29–49 points.

## Features (counts with n; `features.mjs`)

| Posts | Real Korean AI posts, 100+ likes (n=31) | A (n=18) | B (n=18) | C (n=16) |
|---|---|---|---|---|
| Length, median characters | 94 | 111 | 530 | 200 |
| Lines, median | 4 | 8 | 12 | 12 |
| Characters per line | 22.6 | 15.5 | 48.5 | 17.2 |
| Opens with a reaction | 3% | 0% | 17% | 0% |
| ".." anywhere | 35% | 11% | 100% | 6% |
| Block endings | 합쇼 29%, noun 22%, 해요 15%, 음슴 15%, 반말 11%, unfinished 7% | 음슴 71%, noun 16% | 해요 53%, unfinished 15% | 음슴 49%, noun 27%, unfinished 15% |
| Dropped particles per 100 characters | 1.1 | 0.1 | 0.5 | 1.0 |
| Unfinished sentences per 100 characters | 0.1 | 0.1 | 0.5 | 0.1 |

| Replies | Real Threads owner replies (n=115) | A (n=40) | B (n=40) | C (n=38) |
|---|---|---|---|---|
| Length, median characters | 22 | 17 | 62 | 30 |
| ㅋ / ㅎㅎ / ㅠ | 4% / 16% / 16% | 0 / 0 / 0 | 30% / 0 / 0 | 42% / 11% / 0 |
| Emoji / ".." | 5% / 11% | 0 / 0 | 0 / 5% | 0 / 5% |
| Endings | 해요 33%, 반말 22%, noun 21%, 합쇼 15% | 해요 93% | 해요 40%, 음슴 25% | 해요 50%, 음슴 18% |
| Dropped particles per 100 characters | 0.9 | 0.8 | 1.5 | 1.3 |

C gets particles and unfinished sentences right in posts and is the only arm whose reply endings are mixed like real ones. It is still twice real length in posts, never polite in posts (real: 44% 합쇼/해요 endings), and uses ㅋ ten times as often as real replies.

## Files
`gen.mjs`, `items.mjs`, `judge.mjs`, `features.mjs`, `feature-texts.mjs`, PROTOCOL.md. The generated texts, judge prompts and raw answers, scores and the real sides stay in the working folder (`~/Desktop/Trina/검수_휴머나이저레시피_20261208/`), since the real posts and replies are not redistributed. C's samples come from `scripts/threads-recipe-samples.mjs` (81 owner replies after filtering, 12 posts).
