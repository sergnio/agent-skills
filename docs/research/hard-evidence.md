# hard-evidence

An agent skill that answers "prove it" with receipts: a verdict, then for each claim a link to the
highest-authority source and the exact words that source says. It kicks in when you ask for proof,
sources, citations, or quotes, or when you push back on an answer ("are you sure?", "how do you
know?").

- **Highest authority wins.** The owner of the thing (the vendor's docs, the source code, the
  government body) beats standards and research, which beat the press. Forums, blogs, and AI
  answers are only leads.
- **Quotes are verbatim.** The agent copies quotes from the raw page text, not from a summarizing
  web-fetch tool that rewords pages.
- **Every link is checked.** `scripts/check-evidence.mjs` loads each link, fails 404s, "page not
  found" pages, bot-check walls, and missing `#anchors`, and confirms each quote appears on the
  page. Pages that need JavaScript (such as Apple's developer docs) are rendered in a headless
  browser. Where the shell has no web access, the agent reads pages through WebFetch instead and
  says so.
- **Honest verdicts.** Confirmed, Refuted, Partly true, or Unproven, with what the evidence
  doesn't prove and anything left unverified listed separately.
- **Live proof on request.** For claims about what running software does, the agent offers
  browser logs or a screen recording and asks before spending the time.

Say `strict` (or ask for extra scrutiny) to require two independent sources for every claim.

## Answer format

Each numbered item is a claim line with one link and its date, the quote right under it on a `▎` line, and up to three note bullets.
Lines end with two spaces and each item ends with a spacer line holding a non-breaking space, so the terminal keeps every item in one block with a gap before the next.
Every case in [`evals/hard-evidence`](../../evals/hard-evidence) grades this layout with its `receipt-layout` grader.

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

## The checker

```bash
node scripts/check-evidence.mjs receipts.json   # check links and quotes
node scripts/check-evidence.mjs --dump <url>    # print a page's raw text
```

`receipts.json` is a list of `{ "url": "...", "quote": "..." }`; `quote` is optional, and `...`
in a quote skips text between its parts. The checker exits non-zero if any receipt fails.

Requires Node 18+. Optional: Playwright for pages that need JavaScript (loaded from the current
project, `$PLAYWRIGHT_FROM`, or `--playwright <dir>`), and `pdftotext` (from Poppler) for PDFs.

## Cite by default

The skill covers explicit "prove it" requests. To get links on outside facts in every answer,
add this line to your `AGENTS.md` or `CLAUDE.md`:

```markdown
- Link every outside fact (docs, laws, prices, product behavior) to the source you checked, and quote the source when the answer turns on its exact words.
```
