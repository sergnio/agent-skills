#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKER = fileURLToPath(
  new URL('../../skills/research/hard-evidence/scripts/check-evidence.mjs', import.meta.url)
);
const LINK = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)|(?<![(<[])(https?:\/\/[^\s)>\]]+)/g;

/** Strips markdown styling and wrapping quote marks so only the quoted words remain. */
function plainQuote(text) {
  return text
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .replace(/^["“]|["”]$/g, '')
    .trim();
}

/** Pairs each quote line (`▎` or `>`) with the closest link above it; quotes with no link above count as unchecked. */
export function receiptsIn(answer) {
  const receipts = [];
  const unlinked = { url: null, quotes: [] };
  const QUOTE_LINE = /^[▎>]/;
  const lines = answer.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (QUOTE_LINE.test(lines[i].trim())) {
      const block = [];
      while (i < lines.length && QUOTE_LINE.test(lines[i].trim())) {
        block.push(lines[i].trim().replace(/^[▎>]\s*/, '').trim());
        i += 1;
      }
      i -= 1;
      const quote = plainQuote(block.filter(Boolean).join(' '));
      if (quote) (receipts.at(-1) ?? unlinked).quotes.push(quote);
      continue;
    }
    for (const match of lines[i].matchAll(LINK)) {
      receipts.push({ url: (match[1] ?? match[2]).replace(/[.,;:]+$/, ''), quotes: [] });
    }
  }
  const linked = receipts.flatMap(({ url, quotes }) =>
    quotes.length ? quotes.map((quote) => ({ url, quote })) : [{ url }]
  );
  return { linked, unlinkedQuotes: unlinked.quotes.length };
}

/** Runs the skill's checker on one answer and counts passing links and quotes. */
function checkAnswer(answer, scratch, name) {
  const { linked: receipts, unlinkedQuotes } = receiptsIn(answer);
  const file = join(scratch, `${name}.json`);
  writeFileSync(file, JSON.stringify(receipts, null, 1));
  const run = spawnSync('node', [CHECKER, file], { encoding: 'utf8' });
  const passed = [...run.stdout.matchAll(/^(PASS|FAIL) (\d+)\./gm)].map((m) => m[1] === 'PASS');
  const quoted = receipts.map((r, i) => ({ quoted: 'quote' in r, passed: passed[i] }));
  return {
    links: `${passed.filter(Boolean).length}/${receipts.length}`,
    quotes: `${quoted.filter((r) => r.quoted && r.passed).length}/${quoted.filter((r) => r.quoted).length + unlinkedQuotes}`,
    failures: run.stdout.split('\n').filter((line) => line.startsWith('FAIL') || line.startsWith('     -')),
  };
}

/** Finds the agent's final answer, which LLM graders keep as their evidence. */
function finalAnswer(run) {
  return run.graders.find((grader) => grader.judgeVotes && grader.evidence)?.evidence;
}

function main() {
  const resultFile = process.argv[2];
  if (!resultFile) {
    console.log('Usage: node check-answers.mjs <aggregate-result.json from claude plugin eval>');
    process.exitCode = 2;
    return;
  }
  const result = JSON.parse(readFileSync(resultFile, 'utf8'));
  const scratch = mkdtempSync(join(tmpdir(), 'check-answers-'));
  try {
    for (const evalCase of result.cases) {
      for (const [arm, runs] of Object.entries(evalCase.arms)) {
        runs.forEach((run, index) => {
          const answer = finalAnswer(run);
          const label = `${evalCase.name} ${arm} #${index + 1}`;
          if (!answer) return console.log(`${label}: no final answer recorded`);
          const { links, quotes, failures } = checkAnswer(answer, scratch, `${evalCase.name}-${arm}-${index}`);
          console.log(`${label}: links ${links} live, quotes ${quotes} word-for-word`);
          for (const line of failures) console.log(`  ${line.trim()}`);
        });
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
