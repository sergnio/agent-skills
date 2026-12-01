# hard-evidence evals

Each folder is one case for [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals): a
`prompt.md` and the `graders/` that score the final answer. Cases 01-07 should fire the skill;
08 is a plain shell task where it shouldn't.

## Run

From the repo root:

```bash
claude plugin eval . --ablation with-without --judge-model sonnet --no-publish \
  --allow-tools WebSearch WebFetch Write 'Bash(node:*)' 'Bash(curl:*)'
```

- `--ablation with-without` runs every case with and without the plugin and reports the gap.
- Each case runs 3 times per arm, so a full run is 48 agent runs; add `--runs 1` or
  `--case 01-git-symlinks` (one glob per run) for a quick check.
- Set `PLAYWRIGHT_FROM=<dir with node_modules/playwright>` so the checker can render pages that
  need JavaScript.
- Results land in `evals/results/` (git-ignored).

## What the graders check

| Grader | Type | Passes when |
|---|---|---|
| `verbatim-quotes` | regex | the answer has at least one `▎` quote line |
| `receipt-layout` | regex | a receipt keeps its quote and notes inside the numbered item, with a spacer line after it |
| `linked-sources` | regex | the answer has at least one markdown link |
| `verdict-first` | regex | the answer states a verdict |
| `states-limits` | LLM | it says what the evidence doesn't prove and flags anything unchecked |
| `dated-sources` | LLM | every source is named and dated |
| `authority` | LLM | the case's own rubric: right source tier and the right conclusion |

The eval sandbox blocks the shell's web access, so these runs exercise the skill's WebFetch
fallback. To let the checker itself reach a site, grant its host, for example
`--allow-tools 'WebFetch(domain:git-scm.com)'`.

The regex graders only see that quotes exist. To check each quote is word-for-word on its live
page, run the skill's checker over the answers from your own shell:

```bash
node evals/hard-evidence/check-answers.mjs evals/results/<timestamp>/aggregate-result.json
```

## Results so far

This suite, cases 01-04 and 06, one run each (2026-11-19):

| | Without skill | With skill |
|---|---|---|
| Grader score | 0.51 | 0.86 |
| Answers with direct quotes | 3 of 5 | 5 of 5 |
| Quotes found word-for-word on the source | 5 of 12 | 25 of 25 |
| Average cost and time | $0.38, 93 s | $0.47, 102 s |

Three of the 25 are on w3.org, which blocks bots, so they were matched against the W3C editor's
draft of the same spec instead.

An earlier hand-run of six real questions, one run each (Claude Code, November 2026). Every quote
was rechecked against its live page with `check-evidence.mjs`.

| | Without skill | With skill |
|---|---|---|
| Answers with direct quotes | 1 of 6 | 6 of 6 |
| Quotes found word-for-word on the live page | 3 of 6 | 46 of 48 |
| Links that load | 37 of 40 | 48 of 50 (2 bot-blocked, listed as Unverified) |
| Says what the evidence doesn't prove | 0 of 6 | 5 of 6 |
| Lists unverified claims | 0 of 6 | 6 of 6 |
| Average cost and time | $0.43, 70 s | $0.42, 106 s |

The two misses with the skill: one quote stitched across two columns of a PDF, and one quote
placed under the wrong link. Both led to fixes in the checker and the skill.
