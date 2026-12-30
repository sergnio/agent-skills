import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SESSION = new URL('./voiceover-session.mjs', import.meta.url).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The launched app is a `sleep` that appears after a delay, as VoiceOver does after `open`. */
const recorder = (pidFile) => `
  import { spawn } from 'node:child_process';
  import { existsSync, readFileSync } from 'node:fs';
  import { voiceOverSession } from ${JSON.stringify(SESSION)};
  const pidFile = ${JSON.stringify(pidFile)};
  const session = voiceOverSession({
    launch: () => spawn('sh', ['-c', 'sleep 1; echo $$ > "$0"; exec sleep 30', pidFile], { detached: true, stdio: 'ignore' }).unref(),
    findPid: () => (existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) || undefined : undefined),
    quit: (pid) => process.kill(pid),
  });
  process.on('exit', () => session.quit());
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, (_, number) => session.interrupt(128 + number));
  console.log('launching');
  await session.start();
  console.log('started');
  await new Promise((r) => setTimeout(r, 20000));
`;

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function interruptAt(output, signal) {
  const root = mkdtempSync(join(tmpdir(), 'voiceover-session-test-'));
  const pidFile = join(root, 'pid');
  try {
    const child = spawn(process.execPath, ['--input-type=module', '-e', recorder(pidFile)], { stdio: ['ignore', 'pipe', 'inherit'] });
    const exited = new Promise((r) => child.on('exit', r));
    child.stdout.on('data', (data) => {
      if (String(data).includes(output)) setTimeout(() => child.kill(signal), 200);
    });
    const code = await exited;
    await wait(1500);
    const pid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) : undefined;
    const leftRunning = Boolean(pid) && isRunning(pid);
    if (leftRunning) process.kill(pid);
    return { code, launched: Boolean(pid), leftRunning };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  test(`${signal} while the launch is pending still quits the launched app`, async () => {
    assert.deepEqual(await interruptAt('launching', signal), { code, launched: true, leftRunning: false });
  });
}

test('SIGINT after the launch quits the launched app', async () => {
  assert.deepEqual(await interruptAt('started', 'SIGINT'), { code: 130, launched: true, leftRunning: false });
});
