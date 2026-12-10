// Records the CityZero demo video by driving the real app in Chromium on a virtual clock:
// each video frame advances page time by exactly 1/30 s, so camera flights, fades and
// animations play smoothly however slowly the machine renders.
// Usage: npm run build && npm run demo:record [-- --out demo/output --base http://127.0.0.1:3100 --only intro,city --dry]
// Produces <out>/cityzero-demo.mp4, cityzero-demo.srt, poster.jpg, timings.json and NARRATION.md.
// --dry runs every scene without encoding and saves one still a second to <out>/stills, to check a storyboard quickly.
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
const only = arg('--only', '');
const dry = process.argv.includes('--dry');
const FPS = 30;
const FRAME_MS = 1000 / FPS;
const VIEW = { width: 1440, height: 810 };
const SCALE = 4 / 3; // 1920×1080 frames.
const WORDS_PER_SECOND = 2.45; // Comfortable narration pace (~147 words a minute).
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

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined),
  args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, reducedMotion: 'no-preference' });
await context.addInitScript({ content: readFileSync(join(here, 'overlay.js'), 'utf8') });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.clock.install({ time: new Date('2026-12-12T12:00:00Z') });
const cdp = await context.newCDPSession(page);

const output = join(outDir, 'cityzero-demo.mp4');
if (dry) mkdirSync(join(outDir, 'stills'), { recursive: true });
const ffmpeg = dry ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
  '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19',
  '-movflags', '+faststart', output], { stdio: ['pipe', 'inherit', 'inherit'] });
const writeFrame = (buffer) => new Promise((ok) => (ffmpeg.stdin.write(buffer) ? ok() : ffmpeg.stdin.once('drain', ok)));

// ---- Virtual-time frame capture ------------------------------------------------
let written = 0;
let poster = null;
const now = () => written / FPS;
async function frame() {
  await page.clock.runFor(FRAME_MS);
  await page.evaluate((ms) => window.__demo?.stepCss(ms), FRAME_MS).catch(() => {});
  let buffer = null;
  if (!dry || written % FPS === 0) {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: dry ? 70 : 90 });
    buffer = Buffer.from(data, 'base64');
    if (dry) writeFileSync(join(outDir, 'stills', `${String(written / FPS).padStart(4, '0')}.jpg`), buffer);
    else await writeFrame(buffer);
  }
  written++;
  return buffer;
}
async function hold(ms) { for (let i = 0; i < Math.round(ms / FRAME_MS); i++) await frame(); }
async function until(check, { timeout = 30_000, label = 'condition' } = {}) {
  const limit = written + Math.round(timeout / FRAME_MS);
  while (!(await check().catch(() => false))) {
    if (written > limit) throw new Error(`Timed out waiting for ${label}`);
    await frame();
  }
}
async function pauseClock() {
  const t = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(t + 20));
}

// ---- Scene helpers used by the storyboard ---------------------------------------
let mouse = { x: 720, y: 430 };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const locate = (target) => (typeof target === 'string' ? page.locator(target).first() : target);
const helpers = {
  page, hold, until, frame,
  async card(html) { await page.setContent(html, { waitUntil: 'load' }); await pauseClock(); },
  async open(path, ready) {
    await page.goto(new URL(path, base).href, { waitUntil: 'load' });
    await pauseClock();
    if (ready) await until(ready, { label: `${path} ready`, timeout: 60_000 });
  },
  caption: (kicker, title, body, place) => page.evaluate(([k, t, b, p]) => window.__demo?.caption(k, t, b, p), [kicker, title, body, place]),
  hideCaption: () => page.evaluate(() => window.__demo?.hideCaption()),
  focus: (selector) => page.evaluate((s) => window.__demo?.focus(s), selector ?? null),
  /** Glides the cursor to a point or element centre over `ms`. */
  async moveTo(target, ms = 650) {
    let x; let y;
    if (Array.isArray(target)) [x, y] = target;
    else {
      const box = await locate(target).boundingBox();
      if (!box) throw new Error(`No box for ${target}`);
      x = box.x + box.width / 2; y = box.y + box.height / 2;
    }
    const from = { ...mouse };
    const n = Math.max(1, Math.round(ms / FRAME_MS));
    for (let i = 1; i <= n; i++) {
      const t = ease(i / n);
      await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
      await frame();
    }
    mouse = { x, y };
  },
  async click(target, ms) {
    await helpers.ensureVisible(target);
    await helpers.moveTo(target, ms);
    await page.mouse.down(); await frame(); await frame();
    await page.mouse.up(); await hold(250);
  },
  /** Scrolls the element's scrolling panel smoothly when the element is out of view. */
  async ensureVisible(target, { block = 0.3, ms = 700 } = {}) {
    const handle = await locate(target).elementHandle();
    if (!handle) throw new Error(`Missing ${target}`);
    const plan = await handle.evaluate((el, b) => {
      let box = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (!box) return null;
      const er = el.getBoundingClientRect(); const br = box.getBoundingClientRect();
      if (er.top >= br.top + 8 && er.bottom <= br.bottom - 8) return null;
      const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + er.top - br.top - box.clientHeight * b));
      window.__demoScroll = box;
      return { from: box.scrollTop, to };
    }, block);
    if (!plan) return;
    const n = Math.max(1, Math.round(ms / FRAME_MS));
    for (let i = 1; i <= n; i++) {
      await page.evaluate((top) => { window.__demoScroll.scrollTop = top; }, plan.from + (plan.to - plan.from) * ease(i / n));
      await frame();
    }
  },
  /** Scrolls a panel back to its top. */
  async scrollTop(selector, ms = 600) {
    const from = await page.evaluate((s) => document.querySelector(s)?.scrollTop ?? 0, selector);
    if (!from) return;
    const n = Math.round(ms / FRAME_MS);
    for (let i = 1; i <= n; i++) { await page.evaluate(([s, top]) => { document.querySelector(s).scrollTop = top; }, [selector, from * (1 - ease(i / n))]); await frame(); }
  },
  async select(selector, value) {
    await helpers.click(selector, 450);
    await page.locator(selector).selectOption(value);
    await hold(350);
  },
  /** Drags a range input's thumb to each value in turn. */
  async drag(selector, values, msEach = 1400) {
    const el = page.locator(selector);
    const box = await el.boundingBox();
    const [min, max, cur] = await el.evaluate((n) => [Number(n.min), Number(n.max), Number(n.value)]);
    const xFor = (v) => box.x + 8 + ((v - min) / (max - min)) * (box.width - 16);
    const y = box.y + box.height / 2;
    await helpers.moveTo([xFor(cur), y], 500);
    await page.mouse.down();
    for (const v of values) {
      const from = mouse.x;
      const n = Math.round(msEach / FRAME_MS);
      for (let i = 1; i <= n; i++) { mouse = { x: from + (xFor(v) - from) * ease(i / n), y }; await page.mouse.move(mouse.x, y); await frame(); }
      await hold(700);
    }
    await page.mouse.up();
  },
};

// ---- Run the storyboard ---------------------------------------------------------
await page.setContent('<body style="margin:0;background:#0b1214"></body>');
await pauseClock();
const timings = [];
const scenes = only ? storyboard.filter((s) => only.split(',').includes(s.id)) : storyboard;
for (const scene of scenes) {
  const start = now();
  await scene.run(helpers);
  const spoken = scene.voice.split(/\s+/).length / WORDS_PER_SECOND + 0.9;
  await hold(Math.max(0, (Math.max(spoken, (scene.min ?? 0) / 1000) - (now() - start)) * 1000));
  if (scene.poster) { const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); poster = Buffer.from(shot.data, 'base64'); }
  timings.push({ id: scene.id, title: scene.title, start: +start.toFixed(2), end: +now().toFixed(2), voice: scene.voice });
  console.log(`${scene.id.padEnd(12)} ${fmt(start)} → ${fmt(now())}`);
}
await hold(500);
if (ffmpeg) {
  ffmpeg.stdin.end();
  await new Promise((ok, fail) => ffmpeg.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`)))));
}
await browser.close();
server?.kill();

function fmt(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; }
function srtTime(s) {
  const ms = Math.round(s * 1000);
  return `${String(Math.floor(ms / 3_600_000)).padStart(2, '0')}:${String(Math.floor(ms / 60_000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}
// Subtitles: each scene's narration split into sentences, timed at the narration pace.
const srt = [];
for (const t of timings) {
  let at = t.start + 0.3;
  for (const sentence of t.voice.match(/[^.!?]+[.!?]+["”’]?|[^.!?]+$/g) ?? [t.voice]) {
    const text = sentence.trim();
    const end = Math.min(t.end, at + text.split(/\s+/).length / WORDS_PER_SECOND);
    srt.push(`${srt.length + 1}\n${srtTime(at)} --> ${srtTime(end)}\n${text}\n`);
    at = end;
  }
}
writeFileSync(join(outDir, 'cityzero-demo.srt'), srt.join('\n'));
if (poster) writeFileSync(join(outDir, 'poster.jpg'), poster);
writeFileSync(join(outDir, 'timings.json'), JSON.stringify({ duration: +now().toFixed(2), scenes: timings, pageErrors }, null, 2));
writeFileSync(join(outDir, 'NARRATION.md'), [
  '# CityZero demo: narration script', '',
  `Read this over \`cityzero-demo.mp4\` (${fmt(now())} long), or upload \`cityzero-demo.srt\` as subtitles. Each section starts at the time shown.`, '',
  ...timings.flatMap((t) => [`## ${fmt(t.start)}–${fmt(t.end)} · ${t.title}`, '', t.voice, '']),
].join('\n'));
console.log(`\n${dry ? 'Dry run' : `Wrote ${output}`} (${fmt(now())}). Page errors: ${pageErrors.length}`);
if (pageErrors.length) { console.log(pageErrors.join('\n')); process.exitCode = 1; }
