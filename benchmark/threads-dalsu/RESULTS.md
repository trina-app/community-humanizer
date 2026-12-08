# Character card test results (2026-12-08)

Protocol: [PROTOCOL.md](PROTOCOL.md), written before the runs; code at the commit that added it. Judges: Claude Opus and Claude Sonnet, `claude -p` on the subscription, all versions of one item at once in a seeded order. Scores are 0–100 "a person wrote this"; items are averaged over the two runs first; intervals are item bootstrap 95%.

**Decision rule: FAILED.** (1) Posts: D beats A and C on Opus, not on Sonnet (D−A +12.3 [−4.6, 26.8], D−C +6.6 [−7.8, 20.3]). (2) Replies: within the −10 margin on Sonnet, not on Opus (D−A −4.7 [−11.7, 2.6], D−C −8.4 [−14.4, −2.6]). (3) Passed: no D draft invents an experience, job or credential when read. The default stays `relay-eum`; `dalsu` is opt-in (`--persona dalsu`). Nothing was deployed.

## Scores (mean [95%])

| Set | Judge | A relay-eum | C recipe | D dalsu | R real | D − A | D − C |
|---|---|---|---|---|---|---|---|
| Posts, both sets (12 items × 2 runs) | Opus | 35.8 [29.0, 42.8] | 45.8 [35.9, 55.9] | 64.0 [55.1, 71.8] | 57.1 [37.8, 77.2] | +28.2 [17.3, 39.6] | +18.2 [7.6, 27.4] |
| | Sonnet | 41.0 [35.0, 47.7] | 46.7 [37.6, 56.3] | 53.3 [41.5, 63.9] | 51.7 [35.0, 69.6] | +12.3 [−4.6, 26.8] | +6.6 [−7.8, 20.3] |
| Review posts (6) | Opus | 36.8 | 45.0 | 72.6 | – | +35.8 [24.3, 48.4] | +27.6 [17.3, 37.3] |
| | Sonnet | 39.6 | 48.0 | 57.5 | – | +17.9 [0.8, 32.9] | +9.5 [−10.5, 27.9] |
| Held-out posts (6) | Opus | 34.8 | 46.5 | 55.3 | 57.1 | +20.5 [5.0, 36.8] | +8.8 [−6.6, 19.3] |
| | Sonnet | 42.5 | 45.4 | 49.1 | 51.7 | +6.6 [−21.1, 30.2] | +3.7 [−15.1, 21.9] |
| Replies, both sets (25 items × 2 runs) | Opus | 46.6 [40.7, 52.5] | 50.3 [44.8, 55.7] | 41.9 [37.2, 46.6] | 83.8 [81.7, 86.2] | −4.7 [−11.7, 2.6] | −8.4 [−14.4, −2.6] |
| | Sonnet | 45.6 [39.7, 51.7] | 49.7 [44.4, 55.0] | 48.8 [44.4, 53.4] | 79.2 [71.6, 85.7] | +3.2 [−5.3, 11.8] | −0.9 [−7.1, 5.1] |
| Review replies (15) | Opus | 53.3 | 58.1 | 48.5 | – | −4.8 [−13.8, 4.8] | −9.6 [−17.5, −1.7] |
| | Sonnet | 48.0 | 57.6 | 51.6 | – | +3.7 [−6.1, 14.6] | −6.0 [−14.2, 2.9] |
| Held-out replies (10) | Opus | 36.6 | 38.6 | 32.1 | 83.8 | −4.5 [−15.8, 6.5] | −6.5 [−15.6, 1.6] |
| | Sonnet | 42.1 | 37.8 | 44.5 | 79.2 | +2.4 [−12.8, 16.2] | +6.8 [0.6, 12.4] |

Held-out posts, D minus the real post: −1.8 [−32.8, 30.2] (Opus), −2.6 [−37.6, 28.8] (Sonnet); A: −22.3 and −9.2. Replies stay 35–52 points under real replies for every card.

## Empty outputs and skips (74 per card)
A 0, C 1, D 0 (the recipe test: C 4 of 58). The one is an explicit skip from the new last try, with its reason (a comment asking how the owner built their own thing). Posts: A 24 of 24 on the first try; C and D 19 on the first, 5 on the second; none blocked three times, none repaired.

## Rule check of every D draft (`check.mjs`: 134 reply drafts kept, 24 posts; rules plus Opus)
- Length: 0 over the caps. Replies median 21 characters (real 22). Posts median 132, 124 before the credit line (aim 60–120; 12 of 24 inside); 1 of 24 ends on a question.
- Links, @mentions, hashtags: 0.
- ㅋ: 5 of the 50 judged replies (10%), 10 of 134 kept (7%); C 53%. ㅎㅎ 28% (real 16%).
- Invented experience: Opus flagged 6, all on held-out comments under first-person posts ("building an AI office"); read one by one, none invents an experience, job or credential: they repeat or joke about what the post says ("아직 만드는 중이라 설명할 게 별로 없어요", "귀여운 직원들이 일은 안 해요"). Two are borderline: "아직 인테리어 중이라 견학은 좀 이따 받을게요" (stretches "만드는 중") and "저 나무 앞이면 저도 핸들 넘길 것 같아요" (a hypothetical). 18 replies use "저도", nearly all "저도 잘 모르겠어요" (allowed: saying they don't know).
- Unsupported facts: 4. Two are real (an outside fact, "물가도 같이 올라서", in both runs of one comment); one repeats the comment's words; one is a twist on "3 ways" in a post.

## Best and worst D (mean of both judges)
Best: a held-out post on California's right to a human agent ("이 법에서 제일 열일하는 단어는 '노력'임", 80/85, the real post 35/30); the OpenAI pay post ("직함은 소박, 연봉은 특이점급", 85/75); the Neuralink post ("생각으로 움직이는데 생각은 안 함", 75/80). Worst: a held-out post that turned an emotional first-person original into a dry relay (25/8, the real post 85/85), and two flat 해요체 replies that echo or question the comment (12/30, 30/12).

## Features (`../threads/features.mjs`)
Posts: real (100+ likes, n=31) 94 characters / 4 lines; A 103 / 8; C 222 / 12; D 132 / 6. Replies: real (n=115) 22 characters, ㅋ 4%, endings 해요 33% 반말 22% noun 21% 합쇼 15%; A 18, ㅋ 0, 해요 96%; C 28, ㅋ 53%, 해요 55%; D 22, ㅋ 10%, 해요 80%.

## Reading
The character card is the first post voice that both judges scored about as high as real Korean relay posts (6 held-out items, intervals ±30), and Opus puts it well above both other cards; Sonnet agrees in direction but not beyond noise at 12 items. On replies it gains nothing: calibrated ㅋ and length did not move the judges, and Opus still prefers C, whose ㅋ rate is thirteen times the real one. A split default (D for posts, another card for replies) is the obvious next test; it was not pre-registered here, so it is not concluded from these numbers.

Generated texts, judge prompts and answers, the rule check and the real sides stay in the working folder (`~/Desktop/Trina/검수_캐릭터카드_20261208/`).
