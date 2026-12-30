import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./capture.mjs', import.meta.url));

/** Serves a page plus endpoints that answer 200, answer 204, or drop the connection mid-body. */
const startServer = async () => {
  const server = createServer((request, response) => {
    request.resume();
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/collect-204') return response.writeHead(204).end();
    if (pathname === '/collect-200') return response.end('ok');
    if (pathname === '/collect-cut') {
      response.writeHead(200, { 'content-length': '1000' });
      response.write('partial');
      return setTimeout(() => response.destroy(), 100);
    }
    const popup = pathname === '/popup' ? '<script>console.log("popup receipt")</script>' : '';
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(`<!doctype html><title>test</title>${popup}`);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
};

/** Runs the real CLI with the given steps body and returns the files it wrote. */
const capture = async (t, stepsBody) => {
  const { server, origin } = await startServer();
  const out = await mkdtemp(join(tmpdir(), 'browser-proof-test-'));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await rm(out, { recursive: true, force: true });
  });
  const steps = join(out, 'steps.mjs');
  await writeFile(steps, `export default async ({ page, mark, context }) => {${stepsBody}};`);
  const child = spawn(process.execPath, [
    script, '--url', origin, '--steps', steps, '--out', out, '--match', '/collect', '--settle-ms', '300',
  ]);
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const code = await new Promise((done) => child.on('close', done));
  assert.equal(code, 0, output);
  const jsonl = await readFile(join(out, 'events.jsonl'), 'utf8');
  return {
    origin,
    timeline: await readFile(join(out, 'timeline.txt'), 'utf8'),
    events: jsonl.trim().split('\n').map((line) => JSON.parse(line)),
  };
};

test('records the status of 204 and 200 responses against their requests', async (t) => {
  const { events, timeline } = await capture(t, `
    await page.evaluate(async () => {
      await fetch('/collect-204');
      await fetch('/collect-200');
    });`);
  const requests = events.filter(({ kind }) => kind === 'request');
  const responses = events.filter(({ kind }) => kind === 'response');
  assert.deepEqual(responses.map(({ status }) => status), [204, 200]);
  assert.deepEqual(responses.map(({ id }) => id), requests.map(({ id }) => id));
  assert.match(timeline, /response +#1 204 /);
  assert.match(timeline, /response +#2 200 /);
});

test('keeps a failed transfer separate from the status that came before it', async (t) => {
  const { events } = await capture(t, `
    await page.evaluate(() => fetch('/collect-cut').then((response) => response.text()).catch(() => {}));`);
  const [response] = events.filter(({ kind }) => kind === 'response');
  const [failed] = events.filter(({ kind }) => kind === 'requestfailed');
  assert.equal(response.status, 200);
  assert.equal(failed.id, response.id);
});

test('keeps every query and body value in both output files', async (t) => {
  const { events, timeline, origin } = await capture(t, `
    await page.evaluate(async () => {
      const post = (body, type) =>
        fetch('/collect-200', { method: 'POST', body, headers: { 'content-type': type } });
      await fetch('/collect-200?term=one&term=two%20words');
      await post('event=first&item=a&item=b', 'application/x-www-form-urlencoded');
      await post('{"event":"json-receipt","query":"a=b"}', 'application/json');
      await post('en=page_view&ep=1\\nen=scroll&ep=2', 'text/plain');
      await post(new Uint8Array([255, 254, 0, 1]), 'application/octet-stream');
    });`);
  const [query, form, json, batch, binary] = events.filter(({ kind }) => kind === 'request');

  assert.equal(query.url, `${origin}/collect-200?term=one&term=two%20words`);
  assert.deepEqual(query.query, [['term', 'one'], ['term', 'two words']]);
  assert.match(timeline, /collect-200\?term=one&term=two%20words/);
  assert.match(timeline, /term=one & term=two words/);

  assert.equal(form.body, 'event=first&item=a&item=b');
  assert.deepEqual(form.form, [[['event', 'first'], ['item', 'a'], ['item', 'b']]]);
  assert.match(timeline, /event=first & item=a & item=b/);

  assert.equal(json.body, '{"event":"json-receipt","query":"a=b"}');
  assert.equal(json.form, undefined);
  assert.ok(timeline.includes(json.body));

  assert.deepEqual(batch.form, [
    [['en', 'page_view'], ['ep', '1']],
    [['en', 'scroll'], ['ep', '2']],
  ]);
  assert.equal(binary.bodyBase64, '//4AAQ==');
  assert.ok(timeline.includes('//4AAQ=='));
});

test('says so when the browser exposes no body for a POST', async (t) => {
  const { timeline } = await capture(t, `
    await page.evaluate(() => fetch('/collect-200', { method: 'POST' }));`);
  assert.match(timeline, /body +\(none captured\)/);
});

test('records console messages and page errors from popups, labelled with their page', async (t) => {
  const { events, timeline, origin } = await capture(t, `
    await page.evaluate(() => console.log('main receipt', { a: 1 }));
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      page.evaluate(() => { window.open('/popup'); }),
    ]);
    await popup.waitForLoadState();
    await popup.evaluate(() => { setTimeout(() => { throw new Error('popup failure'); }); });`);
  const main = events.find(({ text }) => text.includes('main receipt'));
  const popup = events.find(({ text }) => text.includes('popup receipt'));
  const error = events.find(({ kind }) => kind === 'pageerror');
  assert.equal(main.text, 'main receipt {a: 1}');
  assert.equal(popup?.page, `${origin}/popup`);
  assert.equal(error?.page, `${origin}/popup`);
  assert.match(error.text, /popup failure/);
  assert.ok(timeline.includes(`popup receipt  [${origin}/popup]`));
});

test('keeps the original console text and lists expanded arguments separately', async (t) => {
  const { events, timeline } = await capture(t, `
    await page.evaluate(() => {
      console.log('consent:', undefined);
      console.log('  padded  ');
      console.log('empty:', null, '', NaN, new Map([['k', 1]]), () => 1);
      console.log('deep:', { a: { b: { c: [1, undefined] } } });
    });`);
  const [consent, padded, empty, deep] = events.filter(({ kind }) => kind === 'console.log');

  assert.equal(consent.text, 'consent: undefined');
  assert.deepEqual(consent.args, ['consent:', 'undefined']);
  assert.match(timeline, /consent: undefined$/m);

  assert.equal(padded.text, '  padded  ');
  assert.match(timeline, /console\.log {4}  padded  $/m);

  assert.match(empty.text, /^empty: null {2}NaN Map\(1\)/);
  assert.deepEqual(empty.args.slice(0, 4), ['empty:', 'null', '', 'NaN']);
  assert.match(empty.args[4], /^Map/);
  assert.match(empty.args[5], /=> 1/);

  assert.deepEqual(deep.args, ['deep:', '{ a: { b: { c: [ 1, undefined ] } } }']);
  assert.ok(timeline.includes(deep.args[1]));
  assert.equal(timeline.match(/ args {8}/g).length, 1);
});
