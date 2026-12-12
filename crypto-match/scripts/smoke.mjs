// Mobile-viewport smoke test / demo recorder.
// Usage: node scripts/smoke.mjs <url> <outDir> [--video]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? '/tmp/smoke';
const video = process.argv.includes('--video');
mkdirSync(out, { recursive: true });

const VW = 390;
const VH = 844;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({
  viewport: { width: VW, height: VH },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  ...(video ? { recordVideo: { dir: `${out}/video`, size: { width: VW, height: VH } } } : {}),
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

// Visible touch indicator so the recording shows where the finger goes.
await page.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.id = '__finger';
    Object.assign(dot.style, {
      position: 'fixed', width: '34px', height: '34px', borderRadius: '50%', marginLeft: '-17px', marginTop: '-17px',
      background: 'rgba(255,255,255,0.45)', border: '3px solid rgba(255,255,255,0.9)', pointerEvents: 'none',
      zIndex: 99999, left: '-100px', top: '-100px', transition: 'opacity 0.2s', boxShadow: '0 0 12px #2de2e6',
    });
    document.body.appendChild(dot);
    const move = (e, down) => {
      const t = e.touches[0] ?? e.changedTouches[0];
      if (!t) return;
      dot.style.left = `${t.clientX}px`;
      dot.style.top = `${t.clientY}px`;
      dot.style.opacity = down ? '1' : '0.35';
    };
    document.addEventListener('touchstart', (e) => move(e, true), { capture: true, passive: true });
    document.addEventListener('touchmove', (e) => move(e, true), { capture: true, passive: true });
    document.addEventListener('touchend', (e) => move(e, false), { capture: true, passive: true });
  });
});

const cdp = await context.newCDPSession(page);
const t0 = Date.now();
const mark = (l) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', l);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const finger = async () => {};

let box = null;
async function toPage(gx, gy) {
  box ??= await page.locator('canvas').boundingBox();
  return { x: box.x + (gx * box.width) / 720, y: box.y + (gy * box.height) / 1280 };
}

async function touch(type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1, id: 1 }],
  });
}

async function tap(gx, gy, pause = 500) {
  const p = await toPage(gx, gy);
  await sleep(150);
  await finger(p.x, p.y, true);
  await touch('touchStart', p.x, p.y);
  await sleep(80);
  await touch('touchEnd', p.x, p.y);
  await finger(p.x, p.y, false);
  await sleep(pause);
}

async function swipe(g1, g2, pause = 900) {
  const a = await toPage(g1.x, g1.y);
  const b = await toPage(g2.x, g2.y);
  await sleep(150);
  await finger(a.x, a.y, true);
  await touch('touchStart', a.x, a.y);
  for (let i = 1; i <= 4; i++) {
    const x = a.x + ((b.x - a.x) * i) / 4;
    const y = a.y + ((b.y - a.y) * i) / 4;
    await touch('touchMove', x, y);
    await finger(x, y, true);
    await sleep(25);
  }
  await touch('touchEnd', b.x, b.y);
  await finger(b.x, b.y, false);
  await sleep(pause);
}

const CELL = 84;
const BX = (720 - 8 * CELL) / 2;
const BY = 300;
const cellXY = (p) => ({ x: BX + p.c * CELL + CELL / 2, y: BY + p.r * CELL + CELL / 2 });

const viewProblems = [];
async function waitIdle() {
  for (let i = 0; i < 100; i++) {
    const state = await page.evaluate(() => {
      const g = window.__game;
      if (!g || g.isBusy) return null;
      return g.debugCheckViews();
    });
    if (state) {
      if (state.length) viewProblems.push(...state);
      return;
    }
    await sleep(100);
  }
}

async function playMove() {
  await waitIdle();
  const mv = await page.evaluate(() => window.__game?.debugFindMove());
  if (!mv) return false;
  await swipe(cellXY(mv[0]), cellXY(mv[1]), 300);
  await waitIdle();
  await sleep(300);
  return true;
}

await page.goto(url);
await page.evaluate(() => localStorage.clear());
await page.reload();
// Headless software rendering runs ~25 fps and Phaser's delta smoothing then clamps frames to 16.7 ms (slow motion).
const focusLoop = () => page.evaluate(() => setInterval(() => window.__phaser && (window.__phaser.loop.smoothStep = false), 200));
await focusLoop();
await sleep(1800);
await page.screenshot({ path: `${out}/01-menu.png` });

await tap(360, 790, 900); // 开始游戏
await page.screenshot({ path: `${out}/02-map.png` });
await tap(360, 1170, 900); // level 1 node
await page.screenshot({ path: `${out}/03-level-info.png` });
await tap(360, 640 + 200, 1400); // 开始
await page.screenshot({ path: `${out}/04-game.png` });

mark('game');
for (let i = 0; i < 3; i++) await playMove();
mark('moves');
await page.screenshot({ path: `${out}/05-after-moves.png` });

// Invalid swipe demo: pick two cells unlikely to match.
await waitIdle();
await swipe(cellXY({ r: 0, c: 0 }), cellXY({ r: 0, c: 1 }), 700);

mark('props');
// Props: +5 steps, shuffle, hammer.
await waitIdle();
await tap(590, 1080, 900);
await tap(360, 1080, 1200);
await waitIdle();
await tap(130, 1080, 500);
await tap(cellXY({ r: 4, c: 4 }).x, cellXY({ r: 4, c: 4 }).y, 1200);
await waitIdle();
await page.screenshot({ path: `${out}/06-after-props.png` });

// Place specials and swipe them right away to show each combo.
async function demoSpecial(cells, from, to) {
  await waitIdle();
  await page.evaluate((cells) => {
    const g = window.__game;
    for (const [r, c, special, color] of cells) g.board.grid[r][c] = { id: 900000 + r * 8 + c + Math.floor(Math.random() * 1e5), color, special };
    g.renderAll();
  }, cells);
  await sleep(700);
  await swipe(cellXY(from), cellXY(to), 300);
  await waitIdle();
  await sleep(300);
}
mark('specials');
await demoSpecial([[6, 2, 'bomb', 1], [6, 3, 'bomb', 2]], { r: 6, c: 2 }, { r: 6, c: 3 });
await page.screenshot({ path: `${out}/07-specials.png` });
await demoSpecial([[2, 5, 'lineH', 0], [3, 5, 'lineV', 3]], { r: 2, c: 5 }, { r: 3, c: 5 });
await demoSpecial([[5, 0, 'rainbow', -1]], { r: 5, c: 0 }, { r: 5, c: 1 });
await page.screenshot({ path: `${out}/08-after-specials.png` });
mark('specials done');

// Keep playing until the level ends (demo recording trims the remaining moves so the video stays short).
if (video) await page.evaluate(() => { const g = window.__game; g.movesLeft = Math.min(g.movesLeft, 3); g.updateHud(); });
for (let i = 0; i < 40; i++) {
  const ended = await page.evaluate(() => window.__game?.ended);
  if (ended) break;
  if (!(await playMove())) break;
}
mark('ending');
await sleep(3500);
await page.screenshot({ path: `${out}/09-result.png` });
mark('result');

const save = await page.evaluate(() => localStorage.getItem('crypto-match-save-v1'));
console.log('save:', save);

// Back to map to show progress + reload persistence.
const won = save && JSON.parse(save).levels['1'];
if (won) {
  await tap(460, 640 + 310, 1500); // 地图
} else {
  await tap(360, 640 + 260, 1500); // 返回地图
}
await page.reload();
await focusLoop();
await sleep(1500);
await tap(360, 790, 1500);
await page.screenshot({ path: `${out}/10-map-after.png` });

console.log('view problems:', viewProblems.length ? viewProblems : 'none');
console.log('errors:', errors.length ? errors : 'none');
const vid = page.video();
await context.close();
if (vid) console.log('video:', await vid.path());
await browser.close();
