#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspect, parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string' },
    steps: { type: 'string' },
    out: { type: 'string' },
    match: { type: 'string', multiple: true, default: [] },
    'settle-ms': { type: 'string', default: '5000' },
    headed: { type: 'boolean', default: false },
    playwright: { type: 'string' },
  },
});

if (!args.url || !args.steps || !args.out) {
  console.error(
    'usage: capture.mjs --url <url> --steps <steps.mjs> --out <dir> [--match <regex>]... [--settle-ms 5000] [--headed] [--playwright <dir>]'
  );
  process.exit(2);
}

/** Loads Playwright from --playwright <dir>, $PLAYWRIGHT_FROM, or the current directory's node_modules. */
const loadChromium = (fromDir) => {
  const base = resolve(fromDir ?? process.env.PLAYWRIGHT_FROM ?? process.cwd());
  const require = createRequire(join(base, 'noop.js'));
  for (const name of ['playwright', '@playwright/test']) {
    try {
      return require(name).chromium;
    } catch {
      // try the next package name
    }
  }
  console.error(
    `Playwright not found from ${base}. Run from a project that has it installed, ` +
      'pass --playwright <project dir>, or `npm i playwright && npx playwright install chromium` in a scratch dir.'
  );
  process.exit(2);
};

const chromium = loadChromium(args.playwright);
const outDir = resolve(args.out);
const matchers = args.match.map((pattern) => new RegExp(pattern));
const events = [];
const requestIds = new Map();
const pendingConsole = [];
let markCount = 0;

/** Records one timeline event with a wall-clock timestamp. */
const record = (kind, text, extra = {}) => {
  const event = { time: new Date().toISOString(), kind, text, ...extra };
  events.push(event);
  return event;
};

/** Returns true when a request URL matches any --match pattern. */
const isMatched = (url) => matchers.some((matcher) => matcher.test(url));

/** Decodes a body into ordered key/value pairs per line, or returns undefined when it is not form data. */
const decodeForm = (body) => {
  const lines = body.split(/\r?\n/).filter(Boolean);
  if (!lines.length || !lines.every((line) => /^[^\s=&{["<]+=/.test(line))) return undefined;
  return lines.map((line) => [...new URLSearchParams(line)]);
};

/** Returns a request's body untouched, as base64 when it is not valid UTF-8 text. */
const readBody = (request) => {
  const bytes = request.postDataBuffer();
  if (!bytes) return {};
  const body = bytes.toString('utf8');
  if (!Buffer.from(body, 'utf8').equals(bytes)) return { bodyBase64: bytes.toString('base64') };
  return { body, form: decodeForm(body) };
};

/** Formats the detail lines under a request: decoded query, raw body, and decoded form body. */
const requestDetails = ({ method, query, body, bodyBase64, form = [] }) => {
  const joinPairs = (pairs) => pairs.map(([key, value]) => `${key}=${value}`).join(' & ');
  const details = [];
  if (query.length) details.push(['query', joinPairs(query)]);
  if (body) details.push(['body', body]);
  else if (bodyBase64) details.push(['body base64', bodyBase64]);
  else if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) details.push(['body', '(none captured)']);
  for (const pairs of form) details.push(['form', joinPairs(pairs)]);
  const indent = ' '.repeat(29);
  return details.map(
    ([label, text]) => `${indent}${label.padEnd(12)}${text.replace(/\r?\n/g, `\n${indent}${' '.repeat(12)}`)}`
  );
};

/** Writes out a console argument in full when it is an object with contents, or as the browser previews it. */
const expandArg = async (arg) => {
  const value = await arg.jsonValue().catch(() => undefined);
  const hasContents = typeof value === 'object' && value !== null && Object.keys(value).length > 0;
  if (!hasContents) return arg.toString();
  return inspect(value, { depth: null, maxArrayLength: null, maxStringLength: null, breakLength: Infinity, compact: true });
};

/** Adds a console message's arguments to its event, leaving the original text untouched. */
const attachArgs = async (event, message) => {
  event.args = await Promise.all(message.args().map(expandArg));
};

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: !args.headed });
const context = await browser.newContext({
  recordHar: { path: join(outDir, 'network.har'), content: 'omit' },
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();

/** Returns the URL of the page an event came from, or nothing for the main page. */
const otherPage = (source) => (source && source !== page ? { page: source.url() } : {});

context.on('console', (message) => {
  const event = record(`console.${message.type()}`, message.text(), otherPage(message.page()));
  pendingConsole.push(attachArgs(event, message));
});
context.on('weberror', (webError) => {
  const error = webError.error();
  record('pageerror', error?.message ?? String(error), otherPage(webError.page()));
});
context.on('request', (request) => {
  if (!isMatched(request.url())) return;
  const id = requestIds.size + 1;
  requestIds.set(request, id);
  const method = request.method();
  const url = request.url();
  const query = [...new URL(url).searchParams];
  record('request', `#${id} ${method} ${url}`, { id, method, url, query, ...readBody(request) });
});
context.on('response', (response) => {
  const id = requestIds.get(response.request());
  if (!id) return;
  const status = response.status();
  record('response', `#${id} ${status} ${response.url().split('?')[0]}`, { id, status });
});
context.on('requestfailed', (request) => {
  const id = requestIds.get(request);
  if (!id) return;
  const error = request.failure()?.errorText;
  record('requestfailed', `#${id} ${error} ${request.url().split('?')[0]}`, { id, error });
});

/** Adds a marker line to the timeline and screenshots the page at that moment. */
const mark = async (label) => {
  markCount += 1;
  const file = `${String(markCount).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
  record('mark', `>>> ${label}`, { screenshot: file });
  await page.screenshot({ path: join(outDir, file) });
};

let failure;
try {
  await page.goto(args.url, { waitUntil: 'load' });
  const { default: steps } = await import(pathToFileURL(resolve(args.steps)).href);
  await steps({ page, mark, context });
  await page.waitForTimeout(Number(args['settle-ms']));
} catch (error) {
  failure = error;
  record('capture-error', (error.stack ?? String(error)).replace(/\x1b\[[0-9;]*m/g, ''));
}
await Promise.all(pendingConsole);
await context.close();
await browser.close();

const timeline = events.map((event) => {
  const head = `${event.time.slice(11, 23)}  ${event.kind.padEnd(14)} ${event.text}${event.page ? `  [${event.page}]` : ''}`;
  if (event.kind === 'request') return [head, ...requestDetails(event)].join('\n');
  const args = event.args?.join(' ');
  if (args && args !== event.text) return `${head}\n${' '.repeat(29)}${'args'.padEnd(12)}${args}`;
  return head;
});
await writeFile(join(outDir, 'timeline.txt'), `${timeline.join('\n')}\n`);
await writeFile(join(outDir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');

const counts = events.reduce((acc, { kind }) => ({ ...acc, [kind]: (acc[kind] ?? 0) + 1 }), {});
console.log(JSON.stringify({ outDir, counts, failed: Boolean(failure) }, null, 2));
process.exit(failure ? 1 : 0);
