#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HELP = `Checks evidence receipts against the live web.

Usage:
  node check-evidence.mjs <receipts.json> [--playwright <dir>]
  node check-evidence.mjs --dump <url> [--playwright <dir>]

receipts.json is an array of { "url": "...", "quote": "..." }. "quote" is optional:
without it only the link is checked. Each receipt passes when the page loads
(no HTTP error, no "page not found" page), its #anchor exists, and every part of
the quote (split on "...", "…", or "[…]") appears on the page in order. Whitespace,
case, curly quotes, and dash styles are normalized before matching.

--dump prints the page text the checker sees, so quotes can be copied verbatim.

Pages that need JavaScript, block plain requests, or miss the quote are
retried in headless Chromium when Playwright can be loaded from --playwright,
$PLAYWRIGHT_FROM, or the current directory. PDFs are read with pdftotext.
GitHub file links with a line range (#L10-L20) are checked against the raw
file (or \`gh api\` when rate limited or private): the lines must exist and the
quote must sit inside them.
Exits 1 when any receipt fails.`;

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SOFT_404 =
  /\b(404|page not found|not found|page (does not|doesn['’]t) exist|no longer (exists|available)|page unavailable|we can['’]t find)\b/i;
const BLOCKED = /just a moment|attention required|access denied|captcha|bot manager|are you a robot|verify you are human|enable javascript/i;
const THIN_TEXT = 400;
const NO_CONNECTION = 'if every link fails like this, this shell has no web access';
const GITHUB_LINES = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^#]+)#L(\d+)(?:-L(\d+))?$/;

/** Prints an error prefixed with the script name and exits non-zero. */
function fail(message) {
  console.error(`check-evidence: ${message}`);
  process.exit(2);
}

/** Parses argv into the receipts path, --dump url, and --playwright dir. */
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--dump' || arg === '--playwright') {
      if (argv[i + 1] === undefined) fail(`${arg} requires a value`);
      args[arg.slice(2)] = argv[++i];
    } else if (!arg.startsWith('--') && !args.receipts) args.receipts = arg;
    else fail(`unexpected argument: ${arg}`);
  }
  return args;
}

/** Folds the differences that do not change a quote's words: case, spacing, quote and dash styles, bullets, footnote stars. */
export function normalize(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
    .replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s*-+\s*/g, '-')
    .replace(/\*+/g, '')
    .replace(/[\u2022\u2023\u25aa\u25e6]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Returns true when every ellipsis-separated part of the quote appears in the text, in order. */
export function containsQuote(text, quote) {
  const haystack = normalize(text);
  let from = 0;
  for (const part of quote.split(/\[(?:\.\.\.|…)\]|\.\.\.|…/)) {
    const needle = normalize(part).replace(/^[\s"'.,;:]+|[\s"'.,;:]+$/g, '');
    if (!needle) continue;
    const at = haystack.indexOf(needle, from);
    if (at === -1) return false;
    from = at + needle.length;
  }
  return true;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™' };

/** Decodes named and numeric HTML entities. */
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Converts HTML to readable text: drops scripts and styles, breaks lines at block elements. */
function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/pre|\/blockquote)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** Pulls the first matching group from the html, decoded. */
function pick(html, pattern) {
  const match = html.match(pattern);
  return match ? decodeEntities(match[1]).trim() : '';
}

/** Finds the page's own published or modified date, naming where it came from. */
function findDate(html, headers) {
  const sources = [
    ['dateModified', /"dateModified"\s*:\s*"([^"]+)"/i],
    ['article:modified_time', /<meta[^>]+property=["']article:modified_time["'][^>]+content=["']([^"']+)/i],
    ['og:updated_time', /<meta[^>]+property=["']og:updated_time["'][^>]+content=["']([^"']+)/i],
    ['datePublished', /"datePublished"\s*:\s*"([^"]+)"/i],
    ['article:published_time', /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)/i],
    ['meta date', /<meta[^>]+name=["'](?:date|last-modified|dc\.date)["'][^>]+content=["']([^"']+)/i],
    ['<time>', /<time[^>]+datetime=["']([^"']+)/i],
  ];
  for (const [label, pattern] of sources) {
    const value = pick(html, pattern);
    if (value) return `${value.slice(0, 10)} (${label})`;
  }
  const lastModified = headers?.get?.('last-modified');
  return lastModified ? `${new Date(lastModified).toISOString().slice(0, 10)} (Last-Modified header, often unreliable)` : 'none found';
}

/** Returns the URL's fragment kind: a heading anchor, a text fragment, or none. */
function fragmentOf(url) {
  const hash = new URL(url).hash.slice(1);
  if (!hash) return {};
  if (hash.startsWith(':~:text=')) {
    const [start, end] = decodeURIComponent(hash.slice(8)).split(',').map((part) => part.replace(/^-|-$/g, ''));
    return { textFragment: [start, end].filter(Boolean).join('...') };
  }
  return { anchor: decodeURIComponent(hash) };
}

/** Reads a PDF's text with pdftotext, or explains why it cannot. */
function pdfText(buffer) {
  const dir = mkdtempSync(join(tmpdir(), 'check-evidence-'));
  try {
    const file = join(dir, 'page.pdf');
    writeFileSync(file, buffer);
    const extract = (...flags) => spawnSync('pdftotext', [...flags, file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const readingOrder = extract();
    if (readingOrder.error) return { error: 'PDF needs pdftotext (poppler) to check quotes' };
    return { text: `${readingOrder.stdout}\n\n----- same PDF, side-by-side layout -----\n\n${extract('-layout').stdout}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Fetches a page over plain HTTP and extracts its text, title, date, and anchors. */
async function fetchPage(url) {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
    const type = response.headers.get('content-type') ?? '';
    const base = { via: 'fetch', status: response.status, finalUrl: response.url };
    if (type.includes('pdf')) {
      const { text, error } = pdfText(Buffer.from(await response.arrayBuffer()));
      return { ...base, text: text ?? '', title: '(PDF)', date: findDate('', response.headers), anchors: null, error };
    }
    const html = await response.text();
    return {
      ...base,
      text: htmlToText(html),
      title: htmlToText(pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i)),
      heading: htmlToText(pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i)),
      date: findDate(html, response.headers),
      anchors: new Set([...html.matchAll(/\s(?:id|name)=["']([^"']+)["']/gi)].map((m) => decodeEntities(m[1]))),
    };
  } catch (error) {
    return { via: 'fetch', status: 0, error: error.cause?.code ?? error.message };
  }
}

/** Reads a GitHub file's raw text, falling back to `gh api` for rate limits and private repos. */
async function githubFile(repo, refAndPath) {
  const raw = await fetch(`https://raw.githubusercontent.com/${repo}/${refAndPath}`, { signal: AbortSignal.timeout(20000) })
    .then(async (response) => ({ via: 'raw file', status: response.status, body: response.ok ? await response.text() : '' }))
    .catch((error) => ({ via: 'raw file', status: 0, error: error.cause?.code ?? error.message }));
  if (raw.status === 200) return raw;
  const [ref, ...path] = refAndPath.split('/');
  const gh = spawnSync('gh', ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/${path.join('/')}?ref=${ref}`], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return gh.status === 0 ? { via: 'gh api', status: 200, body: gh.stdout } : raw;
}

/** Loads only the cited lines of a GitHub file permalink, so the quote must sit inside them. */
async function fetchGithubLines(url) {
  const [, repo, refAndPath, start, end = start] = url.match(GITHUB_LINES);
  const { body, ...file } = await githubFile(repo, refAndPath);
  const base = { ...file, title: refAndPath, anchors: null };
  if (file.status !== 200) return base;
  const lines = body.split('\n');
  if (Number(end) > lines.length) return { ...base, text: '', error: `file has ${lines.length} lines, link cites L${start}-L${end}` };
  return { ...base, text: lines.slice(Number(start) - 1, Number(end)).join('\n') };
}

let browserPromise;

/** Loads Playwright from --playwright, $PLAYWRIGHT_FROM, or the current directory, once. */
function loadBrowser(fromDir) {
  browserPromise ??= (async () => {
    const base = resolve(fromDir ?? process.env.PLAYWRIGHT_FROM ?? process.cwd());
    const require = createRequire(join(base, 'noop.js'));
    for (const name of ['playwright', '@playwright/test']) {
      try {
        return await require(name).chromium.launch();
      } catch {
        // try the next package name
      }
    }
    return null;
  })();
  return browserPromise;
}

/** Renders a page in headless Chromium and extracts its text, title, date, and anchors. */
async function renderPage(url, fromDir) {
  const browser = await loadBrowser(fromDir);
  if (!browser) return null;
  const page = await browser.newPage({ userAgent: USER_AGENT });
  try {
    const response = await page.goto(url.split('#')[0], { waitUntil: 'networkidle', timeout: 30000 }).catch(() =>
      page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    );
    await page.waitForTimeout(1000);
    const html = await page.content();
    return {
      via: 'browser',
      status: response?.status() ?? 0,
      finalUrl: page.url(),
      text: await page.evaluate(() => document.body?.innerText ?? ''),
      title: await page.title(),
      heading: await page.evaluate(() => document.querySelector('h1')?.innerText ?? ''),
      date: findDate(html),
      anchors: new Set(await page.evaluate(() => [...document.querySelectorAll('[id],[name]')].map((el) => el.id || el.getAttribute('name')))),
    };
  } catch (error) {
    return { via: 'browser', status: 0, error: error.message.split('\n')[0] };
  } finally {
    await page.close();
  }
}

/** Lists why a loaded page fails to support the receipt; empty when it passes. */
function problemsWith(page, receipt) {
  if (page.error && !page.text) return [`can't connect (${page.error}); ${NO_CONNECTION}`];
  const label = `${page.title ?? ''} | ${page.heading ?? ''}`;
  const botCheck = 'blocked by a bot check; open it in a real browser and check by hand';
  if (BLOCKED.test(label)) return [page.status >= 400 ? `HTTP ${page.status}: ${botCheck}` : botCheck];
  if (page.status === 429 || page.status === 503) return [`HTTP ${page.status}: the site is rate limiting or overloaded; wait a minute and rerun`];
  if (page.status >= 400 || page.status === 0) return [`HTTP ${page.status || 'error'}`];
  const problems = [];
  if (SOFT_404.test(label) && page.text.length < 5000) problems.push(`looks like a "not found" page (${label.trim()})`);
  if (BLOCKED.test(page.text) && page.text.length < THIN_TEXT) problems.push(botCheck);
  const { anchor, textFragment } = fragmentOf(receipt.url);
  if (anchor && page.anchors && !page.anchors.has(anchor)) problems.push(`anchor #${anchor} not on the page`);
  if (textFragment && !containsQuote(page.text, textFragment)) problems.push('text fragment not on the page');
  if (receipt.quote && !containsQuote(page.text, receipt.quote)) problems.push('quote not found on the page');
  return problems;
}

/** Loads a page, retrying in a browser when plain fetch is blocked, thin, or misses the quote. */
async function loadForReceipt(receipt, fromDir, cache) {
  if (GITHUB_LINES.test(receipt.url)) {
    const page = await fetchGithubLines(receipt.url);
    return { page, problems: problemsWith(page, receipt) };
  }
  const key = receipt.url.split('#')[0];
  cache[key] ??= fetchPage(receipt.url);
  let page = await cache[key];
  let problems = problemsWith(page, receipt);
  const thin = (page.text ?? '').length < THIN_TEXT;
  if ((problems.length || thin) && page.via === 'fetch' && !page.title?.startsWith('(PDF)') && page.status !== 404) {
    const browserKey = `browser:${key}`;
    cache[browserKey] ??= renderPage(receipt.url, fromDir);
    const rendered = await cache[browserKey];
    if (rendered) {
      page = rendered;
      problems = problemsWith(rendered, receipt);
    } else if (thin) {
      problems.push('page may need JavaScript; install Playwright or pass --playwright <dir> to check it');
    }
  }
  if (!problems.length && (page.text ?? '').length < THIN_TEXT && !page.title?.startsWith('(PDF)')) {
    problems.push('page is nearly empty; open it and check by hand');
  }
  return { page, problems };
}

/** Checks every receipt and prints one block per receipt; exits 1 on any failure. */
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.receipts && !args.dump)) {
    console.log(HELP);
    return;
  }
  const cache = {};
  if (args.dump) {
    let page = await fetchPage(args.dump);
    if ((page.text ?? '').length < THIN_TEXT || page.status >= 400 || !page.status) {
      page = (await renderPage(args.dump, args.playwright)) ?? page;
    }
    console.log(`# ${page.title ?? ''}\n# via ${page.via}, HTTP ${page.status}, date: ${page.date ?? 'none found'}\n# ${page.finalUrl ?? args.dump}\n`);
    console.log(page.text ?? `can't connect (${page.error}); ${NO_CONNECTION}`);
    await (await browserPromise)?.close();
    return;
  }
  let receipts;
  try {
    receipts = JSON.parse(readFileSync(args.receipts, 'utf8'));
  } catch (error) {
    fail(`cannot read ${args.receipts}: ${error.message}`);
  }
  if (!Array.isArray(receipts) || receipts.some((r) => typeof r?.url !== 'string')) {
    fail('receipts must be an array of { "url": "...", "quote": "..." }');
  }
  const results = [];
  for (let i = 0; i < receipts.length; i += 4) {
    const batch = receipts.slice(i, i + 4);
    results.push(...(await Promise.all(batch.map((receipt) => loadForReceipt(receipt, args.playwright, cache)))));
  }
  let failures = 0;
  results.forEach(({ page, problems }, index) => {
    const receipt = receipts[index];
    failures += problems.length ? 1 : 0;
    console.log(`${problems.length ? 'FAIL' : 'PASS'} ${index + 1}. ${receipt.url}`);
    if (page.finalUrl && page.finalUrl.split('#')[0] !== receipt.url.split('#')[0]) {
      console.log(`     redirected to ${page.finalUrl.length > 120 ? `${page.finalUrl.slice(0, 120)}…` : page.finalUrl}`);
    }
    console.log(`     via ${page.via}, HTTP ${page.status}, date: ${page.date ?? 'none found'}, title: ${page.title || '(none)'}`);
    for (const problem of problems) console.log(`     - ${problem}`);
  });
  console.log(`\n${receipts.length - failures}/${receipts.length} receipts passed`);
  await (await browserPromise)?.close();
  process.exitCode = failures ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('check-evidence.mjs')) {
  await main();
}
