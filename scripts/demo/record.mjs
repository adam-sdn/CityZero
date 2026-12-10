// Records the CityZero demo video by driving the real app in Chromium.
// Usage: npm run build && node scripts/demo/record.mjs [--out demo/output] [--base http://127.0.0.1:3100]
// Produces <out>/cityzero-demo.mp4, timings.json and NARRATION.md (timestamps for a voiceover).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { storyboard } from './storyboard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const outDir = resolve(root, arg('--out', 'demo/output'));
const base = arg('--base', 'http://127.0.0.1:3100');
const FPS = 30;
const VIEW = { width: 1440, height: 810 };
const SCALE = 4 / 3; // 1920x1080 frames with larger, more legible UI text.
const WORDS_PER_SECOND = 2.45; // Comfortable narration pace (~147 wpm).
mkdirSync(outDir, { recursive: true });

async function serverUp() {
  try { return (await fetch(base, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
}

let server;
if (!(await serverUp())) {
  const port = new URL(base).port || '3100';
  server = spawn('npx', ['next', 'start', '--hostname', '127.0.0.1', '-p', port], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 1000));
  if (!(await serverUp())) throw new Error(`App did not start at ${base}. Run npm run build first.`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--force-color-profile=srgb', '--font-render-hinting=none'] });
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, reducedMotion: 'no-preference' });
await context.addInitScript({ content: readFileSync(join(here, 'overlay.js'), 'utf8') });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

// Stream screencast frames into ffmpeg at a constant frame rate, repeating the last
// frame through idle periods so pauses keep their real duration.
const output = join(outDir, 'cityzero-demo.mp4');
const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
  '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19',
  '-movflags', '+faststart', output], { stdio: ['pipe', 'inherit', 'inherit'] });
let t0 = 0;
let written = 0;
let last = null;
let writing = Promise.resolve();
const writeFrame = (buffer) => new Promise((ok) => (ffmpeg.stdin.write(buffer) ? ok() : ffmpeg.stdin.once('drain', ok)));
function fillUntil(seconds) {
  const due = Math.floor(seconds * FPS);
  writing = writing.then(async () => { while (last && written < due) { await writeFrame(last); written++; } });
  return writing;
}
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  if (!t0) t0 = metadata.timestamp;
  void fillUntil(metadata.timestamp - t0);
  writing = writing.then(() => { last = Buffer.from(data, 'base64'); });
});
const now = () => (t0 ? Date.now() / 1000 - t0 : 0);

// Scene helpers used by the storyboard.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timings = [];
const helpers = {
  page, base, sleep,
  async card(html) { await page.setContent(html, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); },
  async open(path) { await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' }); },
  caption: (kicker, title, body) => page.evaluate(([k, t, b]) => window.__demo?.caption(k, t, b), [kicker, title, body]),
  hideCaption: () => page.evaluate(() => window.__demo?.hideCaption()),
  focus: (selector) => page.evaluate((s) => window.__demo?.focus(s), selector ?? null),
  async moveTo(target, { steps = 34, pause = 250 } = {}) {
    const locator = typeof target === 'string' ? page.locator(target).first() : target;
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`No box for ${target}`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
    await sleep(pause);
    return locator;
  },
  async click(target, options) {
    await helpers.moveTo(target, options);
    await page.mouse.down(); await sleep(90); await page.mouse.up();
    await sleep(350);
  },
  async scrollTo(selector, block = 'center') {
    await page.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ behavior: 'smooth', block: b }), [selector, block]);
    await sleep(900);
  },
};

await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1080 });
await page.setContent('<body style="margin:0;background:#0b1214"></body>');
await sleep(400);
for (const scene of storyboard) {
  const start = now();
  await scene.run(helpers);
  // Hold each scene long enough to read its narration aloud.
  const spoken = scene.voice.split(/\s+/).length / WORDS_PER_SECOND + 0.8;
  await sleep(Math.max(scene.hold ?? 0, (spoken - (now() - start)) * 1000));
  timings.push({ id: scene.id, title: scene.title, start: +start.toFixed(2), end: +now().toFixed(2), voice: scene.voice });
  console.log(`${scene.id.padEnd(14)} ${fmt(start)} → ${fmt(now())}`);
}
await sleep(600);
await cdp.send('Page.stopScreencast');
await fillUntil(now());
await writing;
ffmpeg.stdin.end();
await new Promise((ok, fail) => ffmpeg.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`)))));
await browser.close();
server?.kill();

function fmt(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; }
writeFileSync(join(outDir, 'timings.json'), JSON.stringify({ duration: +now().toFixed(2), scenes: timings, pageErrors }, null, 2));
writeFileSync(join(outDir, 'NARRATION.md'), [
  '# CityZero demo: narration script', '',
  `Read this over \`cityzero-demo.mp4\` (${fmt(now())} long). Each section starts at the time shown.`, '',
  ...timings.flatMap((t) => [`## ${fmt(t.start)}–${fmt(t.end)} · ${t.title}`, '', t.voice, '']),
].join('\n'));
console.log(`\nWrote ${output} (${fmt(now())}). Page errors: ${pageErrors.length}`);
if (pageErrors.length) { console.log(pageErrors.join('\n')); process.exitCode = 1; }
