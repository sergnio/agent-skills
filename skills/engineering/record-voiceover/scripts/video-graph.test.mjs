import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { videoGraph } from './video-graph.mjs';

const COMPOSE = fileURLToPath(new URL('../../record-video/scripts/compose.mjs', import.meta.url));
const WIDTH = 320;
const PANELS = { wide: [320, 40], taller: [320, 60], tall: [200, 180], small: [120, 40] };

function sh(command, args, options = {}) {
  const result = spawnSync(command, args, { maxBuffer: 1e8, ...options });
  assert.equal(result.status, 0, `${command}: ${result.stderr}`);
  return result.stdout;
}

/** Encodes a clip whose caption panel is solid white, through the recorder's real filter graph. */
function makeClip(root, name, [panelWidth, panelHeight]) {
  const dir = join(root, name);
  sh('mkdir', ['-p', dir]);
  const video = join(dir, 'voiceover.mp4');
  const captionPanel = { x: 20, y: 240, width: panelWidth, height: panelHeight };
  const graph = videoGraph({
    window: { x: 0, y: 0, width: WIDTH, height: 200 },
    captionPanel, outWidth: WIDTH, steps: [{ t: 0.2, label: 'Tab' }], duration: 1, firstLabel: 1,
  });
  const label = (height) => ['-f', 'lavfi', '-i', `color=black:s=${WIDTH}x${height}:r=30:d=1`];
  sh('ffmpeg', [
    '-v', 'error', '-f', 'lavfi',
    '-i', `color=blue:s=640x480:r=30:d=1,drawbox=x=20:y=240:w=${panelWidth}:h=${panelHeight}:color=white:t=fill`,
    ...label(44), ...label(44), ...label(32), ...label(44),
    '-filter_complex', graph, '-map', '[out]', '-t', '1', '-c:v', 'libx264', video,
  ]);
  const [width, height] = String(sh('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video])).trim().split(',').map(Number);
  writeFileSync(join(dir, 'frames.txt'), `file '${video}'\n`);
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ viewport: { width, height, dpr: 1 }, durationSeconds: 1, marks: {} }));
  return { dir, video, width, height };
}

/** Measures the white caption panel below the 44+200+44+32 px of other sections. */
function captionBounds({ video, width, height }) {
  const pixels = sh('ffmpeg', ['-v', 'error', '-i', video, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let y = 320; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[y * width + x] < 128) continue;
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
  }
  return { width: right - left + 1, height: bottom - top + 1 };
}

function withClips(run) {
  const root = mkdtempSync(join(tmpdir(), 'video-graph-test-'));
  try {
    run(root, Object.fromEntries(Object.entries(PANELS).map(([name, size]) => [name, makeClip(root, name, size)])));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('videos have the same size whatever the caption panel size', () => {
  withClips((_, clips) => {
    assert.equal(new Set(Object.values(clips).map(({ width, height }) => `${width}x${height}`)).size, 1);
  });
});

test('the whole caption panel stays visible and undistorted', () => {
  withClips((_, clips) => {
    for (const [name, [panelWidth, panelHeight]] of Object.entries(PANELS)) {
      const shown = captionBounds(clips[name]);
      const expectedHeight = (shown.width * panelHeight) / panelWidth;
      assert.ok(Math.abs(shown.height - expectedHeight) <= 3, `${name}: ${JSON.stringify(shown)}, expected height ${expectedHeight}`);
    }
  });
});

const playwrightDir = resolve(process.env.PLAYWRIGHT_FROM ?? process.cwd());
const hasPlaywright = ['playwright', '@playwright/test'].some((name) => {
  try {
    return createRequire(join(playwrightDir, 'noop.js')).resolve(name);
  } catch {
    return false;
  }
});
test('compose.mjs joins captures with different caption panel sizes', { skip: !hasPlaywright && 'set PLAYWRIGHT_FROM to a project with Playwright' }, () => {
  withClips((root, { wide, taller }) => {
    const out = join(root, 'review.mp4');
    const output = sh('node', [COMPOSE, '--clip', `${wide.dir}=BEFORE`, '--clip', `${taller.dir}=AFTER`, '--slow', '1', '--fps', '30', '--playwright', playwrightDir, '--out', out]);
    assert.ok(JSON.parse(output).frames >= 30);
    assert.ok(readFileSync(out).length > 0);
  });
});
