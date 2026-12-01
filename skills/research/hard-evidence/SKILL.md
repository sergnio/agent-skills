---
name: hard-evidence
description: Hard evidence for a claim - a verdict backed by receipts, each a live-checked link to the highest-authority source plus the exact words it says. Use when asked for proof, sources, citations, direct quotes, or where something is stated, or when the user doubts a claim ("are you sure", "how do you know", "not convinced"). `strict` requires two independent sources per claim.
---

# Hard evidence

The deliverable is **receipts**. A receipt is a link to the exact place a claim is stated, in the highest-authority source available, plus the words found there, copied verbatim from the live page. A paraphrase or "the docs say" is a claim; only the source's own words, at a link that loads, are a receipt.

## Steps

1. **Split into claims.** Break the question, or the claim under doubt, into single facts; each gets its own receipt. When the user doubts an earlier answer, every fact in that answer is a claim.
2. **Find the source** for each claim by climbing the [authority ladder](#authority-ladder) from the top. Search the owner's site first.
3. **Read the live page.** Run `node ${CLAUDE_SKILL_DIR}/scripts/check-evidence.mjs --dump <url>` (the `scripts/` folder beside this file) and copy quotes from its output. Web-fetch tools that summarize a page reword it, so treat their output as a lead and quote only from the dump. When the checker reports that this shell has no web access, read pages with WebFetch instead, asking it for the passage word for word, and add one line under Unverified: "Quotes copied through WebFetch; the link checker couldn't reach the web here."
4. **Take the quote**: the shortest exact passage that states the claim and still makes sense alone. Note the page's date.
5. **Check every link** the answer will show: write `[{ "url": "...", "quote": "..." }]` to a scratch file and run `node ${CLAUDE_SKILL_DIR}/scripts/check-evidence.mjs <file>`. Fix each failing receipt or move its claim to Unverified, then rerun the whole file. Done when the latest run covers every link in the answer and each failure is listed under Unverified. Without web access, open each link with WebFetch instead and treat the same failures the same way. Pages behind a login (private repos, Jira, Confluence) can't be fetched; read them with an authenticated CLI such as `gh api` and say that's how they were checked.
6. **Offer live proof** when the claim is about what running software does (what an app sends, logs, or renders) and docs or code don't settle it. Browser logs and video recordings take minutes, so ask first, name the cost, and wait for a yes. Use the `browser-proof` or `record-video` skill when installed.
7. **Answer** in the [format below](#answer).

## Authority ladder

The highest rung that states the claim wins:

1. **The owner** of the thing: the vendor's docs for the version in use, its source code or changelog, a company's own filings, the government body that runs the law or program.
2. **Standards bodies and peer-reviewed research.**
3. **Reputable press and named experts.**
4. **Everything else** (forums, blogs, Q&A sites, AI answers): a lead to a higher rung, never a receipt.

For browser and platform features, the platform's own docs (Apple, Google, MDN) outrank the spec.

**Default:** one receipt from the highest rung, when it states the claim outright. Add a second when the best source only implies it.

**Strict**, when the user says `strict` or asks for extra scrutiny: every claim needs receipts from two or more independent organizations. Label a claim that has only one "single source".

## Receipts by claim type

- **Web pages:** link to the nearest heading anchor (`#section`). Text-fragment links (`#:~:text=`) break when the words span elements, so the anchor plus the quote is what the reader relies on.
- **PDFs and filings:** link with `#page=N`.
- **Code:** a permalink pinned to a commit, with a line range (`/blob/<sha>/path#L10-L20`), quoting the lines. Local-only code: `path:line`.
- **Docs, tickets, and review comments:** the section's or comment's own link, quoting it.
- **Numbers:** a receipt for every input figure, then the math written out so the reader can redo it.
- **Video and audio:** a timestamped link (`?t=754`) and the words spoken, verbatim from a transcript.
- **Live behavior:** raw logs, network requests, or a recording (step 6).

## Hyperlinks

Every PR, issue, ticket, commit, file, and page the answer mentions is a hyperlink. Links that passed step 5 can back a claim; a link that failed (blocked, rate limited, gone) appears only under Unverified, with the reason.

## Answer

```markdown
**Verdict: Confirmed** - one sentence answering the question.

1. **<claim>** - [Page title](https://example.com/docs#section) (Owner, updated 2026-03-02)  
   ▎ exact words from the page  
    

2. **<claim or second source for the same claim>** - [Other page title](https://example.com/other#section) (Owner, updated 2026-03-03)  
   ▎ exact words from the other page
   - optional note tying the quote to the claim  
    

**What this doesn't prove:** the nearest conclusion these receipts stop short of.

**Unverified:** each claim without a passing receipt, and why.
```

- **Verdicts:** Confirmed, Refuted, Partly true, or Unproven. Weigh receipts against the claim as hard as receipts for it, whichever way the user leans, and include the strongest counter-receipt found. When the question isn't true-or-false ("what do I need?"), the first line answers it directly instead.
- **One receipt per item:** use a claim line with one link and its date, then the quote on the very next line, counter-receipts included.
- **Quote line:** start it with a literal `▎ `, never a `>` quote block, because the terminal pulls `>` out of the numbered item.
- **Spacing:** end the claim line and each item's last line with two spaces, then add a spacer line of three spaces and a non-breaking space (U+00A0), so the terminal keeps the gap between items.
- **Notes:** at most three `- ` bullets right under the quote, only when the quote alone doesn't show how it proves the claim.
- **Dates:** date every source. On fast-moving facts (prices, policies, versions, statistics), mark a source older than 12 months "(dated)" and keep it if it's still the highest rung.
- **Length:** keep the claim line to one short sentence and give each additional source its own numbered item.
