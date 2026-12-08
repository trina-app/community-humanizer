<h1 align="center">community-humanizer</h1>

<p align="center">
  <b>Humanizers make text sound less like AI.<br>This makes it sound like the people who actually hang out there.</b>
</p>

<p align="center">
  A Claude Code skill that writes Reddit replies the way each subreddit's regulars do. It never posts.
</p>

<p align="center">
  <a href="https://quiz.trina.app/?lang=en"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/quiz-en-dark.png"><img src="docs/img/quiz-en-light.png" alt="Human or AI? Take the quiz" width="520"></picture></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Claude_Code-plugin-555" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/license-MIT-555" alt="MIT license">
  <a href="benchmark/"><img src="https://img.shields.io/badge/benchmark-blind%2C_held--out-555" alt="Blind, held-out benchmark"></a>
</p>

<p align="center">
  <a href="#same-thread-three-writers">Example</a> ·
  <a href="#does-it-work">Benchmark</a> ·
  <a href="#install">Install</a> ·
  <a href="#quiz">Quiz</a>
</p>

<p align="center">
  <b>English</b> · <a href="README.ko.md">한국어</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">中文</a> · <a href="README.es.md">Español</a> · <a href="README.id.md">Bahasa</a>
</p>

> Made by the team behind [Trina AX](https://github.com/trina-app/trina-ax): set up Claude Code once on a server and your whole team gets it, with shared files, skills and MCP.

---

## People vs Claude

805 people took the Korean version of the quiz (quiz.trina.app, via Clien posts and replies) and got 56% of their 5,779 answers right. On the same 42 pairs (5,141 of those answers, people still at 56%), Claude Opus picked the one a person wrote 92% of the time and Claude Sonnet 81%, going by which text each scored as more human. Sonnet wrote the AI side, so Opus's 92% is not a model spotting its own writing. The English version has only 14 people and 87 answers so far: [see if you beat Claude](https://quiz.trina.app/?lang=en).

## Same thread, three writers

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/thread-en-dark.png">
  <img src="docs/img/thread-en-light.png" alt="r/ClaudeAI thread 'What would you do if there's a Claude outage?'. Plain Claude wrote three paragraphs (19% human). humanizer with 10 real comments wrote two (23% human). community-humanizer wrote one line, 'the weekly limit is already the outage for most people on here' (78% human); GPT and Claude Opus ranked it above the real top comment, which scored 86%." width="100%">
</picture>

<p align="center"><sub>[The thread](https://www.reddit.com/r/ClaudeAI/comments/1xuzlpu/) · scores from [benchmark/reddit-comments/judged-F1](benchmark/reddit-comments/judged-F1)</sub></p>

## Does it work?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/scores-en-dark.png">
  <img src="docs/img/scores-en-light.png" alt="Average 'a person wrote this' score on 28 held-out Reddit threads: plain Claude 11, humanizer plus 10 real comments 24, community-humanizer 58, the real top comment 80." width="100%">
</picture>

Three AI judges saw every version of a reply at once, each in its own shuffled order, and gave each a 0–100 chance that a person wrote it. The 28 threads come from r/smallbusiness, r/SaaS, r/selfhosted, r/ClaudeAI and r/startups, and none of them was used while tuning the prompts. The pass rule was written down before the run. Per-judge scores, posts, intervals and every generated text: [benchmark/RESULTS.md](benchmark/RESULTS.md).

We ran the same test in Japanese, Chinese, Spanish and Indonesian, with the same English prompts and two judges (Claude Opus and Claude Sonnet): 59 vs 38 against [yomiyasu](https://github.com/nanaism/yomiyasu) on four Japanese subreddits, 60 vs 32 against [Humanizer-zh](https://github.com/op7418/Humanizer-zh) on r/China_irl, 56 vs 33 against humanizer on five Spanish-language subreddits, and 56 vs 32 against [humanizer-indonesia](https://github.com/adhiprib/humanizer-indonesia) on four Indonesian ones. See [日本語](README.ja.md), [中文](README.zh-CN.md), [Español](README.es.md) and [Bahasa](README.id.md).

What this doesn't show:
- **The judges above are all LLMs.** Korean now has human answers too, and English is just starting: see [People vs Claude](#people-vs-claude).
- **Posts are harder.** Sonnet couldn't tell our posts from the real ones (63 vs 65), but Opus and GPT still spot most of them.
- **Human-like is not helpful.** Asked which reply they would upvote, the judges more often picked the longer humanizer replies.

## What we learned

- **Short beats polished.** AI almost never wrote 10 words or fewer (1 of 448 replies). 14% of real top comments do.
- **One paragraph did most of the work.** A behaviour persona: short, low effort, doesn't know everything and doesn't pretend to (after Jones & Bergen 2025). It's in [prompts.mjs](skills/community-humanizer/lib/prompts.mjs).
- **Fixing what the judge said gave it away made scores worse.** Opus named tidy closers and fake casualness; removing exactly those cost 12–20 points.
- **Fake typos don't help.** Real posts have almost none (1–2%). Writing the way someone types on a phone, in the order things come to mind, did.

## What it won't do

- **Post for you.** You read the draft, fix anything that isn't true for you, and post it yourself.
- **Invent experience.** Your own story goes in only through `--fact "..."` or your notes, and posts are checked against your notes.
- **Write political threads.** A small model checks first; anything not clearly non-political is refused.
- **Write where AI text is banned.** Each subreddit profile carries its rules. It refuses subreddits that ban AI-written content and shows the self-promotion rules before you post.

## Install

| Agent | Install |
| --- | --- |
| **Claude Code** | `/plugin marketplace add trina-app/community-humanizer` then `/plugin install community-humanizer@community-humanizer` |
| **Codex, Cursor, Gemini CLI, Copilot** and other [Agent Skills](https://agentskills.io) hosts | `npx skills add trina-app/community-humanizer -g` |
| **Any agent that can run commands** | Paste the prompt below |
| **Your whole team, with [Trina AX](https://github.com/trina-app/trina-ax)** | Put the skill in the team folder's `skills/` once. Trina AX packs it into a Claude Code plugin and keeps everyone's copy up to date. |

```text
Set up community-humanizer for me: clone https://github.com/trina-app/community-humanizer,
read skills/community-humanizer/SKILL.md, and follow it whenever I ask for a Reddit reply or post.
```

Then ask in plain words: "write a reply to this thread: <url>" or "write a post for r/selfhosted about ...".

Whichever agent you use, it needs Node 18+ and [Claude Code](https://claude.com/claude-code) installed and signed in: the drafts are written by `claude -p` calls.

<details>
<summary>From a clone, in a terminal</summary>

```bash
node skills/community-humanizer/bin/voice.mjs reply <reddit post url> [--point "what you want to say"]
node skills/community-humanizer/bin/voice.mjs post --to r/selfhosted --title "Is a Mac mini enough for Immich?" --notes "400GB of photos, M2 mini 16GB unused, also Jellyfin for 3 people, macOS or Linux on an old PC?"
```

There is also a Threads mode for a Korean AI-news account (`thread-reply` and `post --to threads/ko-ai`). It is blind-tested: replies are still well below real Korean Threads writing, and the opt-in character card `dalsu` writes posts that both judges scored about as high as real relay posts (6 held-out items, wide intervals) ([benchmark/threads](benchmark/threads/RESULTS.md), [benchmark/threads-dalsu](benchmark/threads-dalsu/RESULTS.md)) and needs a [ScrapeCreators](https://scrapecreators.com) API key. See [SKILL.md](skills/community-humanizer/SKILL.md).

</details>

## How it works

**Replies**
1. It reads about ten busy threads from the same subreddit in the last two weeks, through the free [Arctic Shift](https://arctic-shift.photon-reddit.com) archive. The thread you're answering is never used as a sample.
2. It labels their top comments by kind: answer, one-liner, disagree, question back, side point, joke, complaint.
3. It draws three kinds at that subreddit's real rates and writes one draft of each, each in a separate Claude call with real comments of that kind as samples.
4. A smaller model picks the one that reads most like a regular. You get the other two as well.

The persona is adapted from the one that got GPT-4.5 judged human 73% of the time in a three-party Turing test ([Jones & Bergen, 2025](https://arxiv.org/abs/2503.23674)). That was a chat test; we rewrote it for forum replies and measured it blind (results above).

**Posts:** you give the point as notes. It writes the post the way a regular types it on a phone, from six real posts in that subreddit, then checks that nothing in the post goes beyond your notes.

**Cost and time:** one reply (three drafts and the pick) is about $0.07 and 13 seconds with Opus writing, or $0.04 with `--fast` (Sonnet), at the API prices Claude Code reports. The first time in a subreddit, reading and labelling it takes about a minute and is cached for a week.

## Quiz

**Play it: [quiz.trina.app](https://quiz.trina.app/?lang=en)**

Ten questions from the held-out sets: two versions of a reply or a post, and a person wrote one of them. At the end you see your score and how everyone else did.

Answers are stored anonymously (a random session id, no IP), so we can finally report how often people can tell. The code is in [quiz/](quiz/).

## Subreddits

Each subreddit has a small profile in [communities/](communities/): how often each kind of comment shows up, how long comments and posts are, and the rules that matter. Adding one takes a command and a look at the rules page. See [communities/README.md](communities/README.md) and send it as a PR.

## Benchmark

[benchmark/](benchmark/) holds seven tests (English, Japanese, Chinese, Spanish and Indonesian Reddit replies, Korean Clien replies, and posts in English and Korean): the protocol written before each run, the scripts, every generated text and every judge's score. The real comments and posts are not redistributed; `ids.json` links to each source thread. Want to test your own humanizer on the same threads? Open a PR with its outputs.

## Contributing

PRs are welcome for:
- **A subreddit**: a profile in [communities/](communities/) (one command and a look at the rules page).
- **A language**: a blind test in that language, like [benchmark/indonesian-comments/](benchmark/indonesian-comments/). If it's your native language, a README and the quiz strings too.
- **A community outside Reddit**: a reader like [lib/clien.mjs](skills/community-humanizer/lib/clien.mjs), a profile, and a test on threads that weren't used for tuning.

Details in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
