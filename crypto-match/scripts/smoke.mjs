// Mobile-viewport smoke test / demo recorder. Needs a dev server or an e2e build (`npm run build:e2e`),
// which expose the window.__phaser / window.__game test hooks.
// Usage:
//   node scripts/smoke.mjs <url> <outDir> [--video] [--size=390x844]   full playthrough of level 1
//   node scripts/smoke.mjs <url> <outDir> --layout=390x844,375x667,...  screenshots + fill check per size
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const url = args[0] ?? 'http://127.0.0.1:5173/';
const out = args[1] ?? '/tmp/smoke';
const video = args.includes('--video');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const t0 = Date.now();
const mark = (l) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', l);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];

async function openPage(vw, vh, recordVideo) {
  const context = await browser.newContext({
    viewport: { width: vw, height: vh },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    ...(recordVideo ? { recordVideo: { dir: `${out}/video`, size: { width: vw, height: vh } } } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Visible touch indicator so the recording shows where the finger goes.
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const dot = document.createElement('div');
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
  return { context, page, cdp, errors };
}

function helpers({ page, cdp }) {
  async function toPage(gx, gy) {
    const box = await page.locator('canvas').boundingBox();
    const size = await page.evaluate(() => ({ w: window.__phaser.scale.width, h: window.__phaser.scale.height }));
    return { x: box.x + (gx * box.width) / size.w, y: box.y + (gy * box.height) / size.h };
  }
  async function touch(type, x, y) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1, id: 1 }],
    });
  }
  async function tapAt(gx, gy, pause = 500) {
    const p = await toPage(gx, gy);
    await sleep(150);
    await touch('touchStart', p.x, p.y);
    await sleep(80);
    await touch('touchEnd', p.x, p.y);
    await sleep(pause);
  }
  /** Game-space position of the top-most visible game object with this name (searches into containers). */
  async function findNamed(name) {
    return page.evaluate((name) => {
      const g = window.__phaser;
      if (!g) return null;
      for (const s of g.scene.getScenes(true).reverse()) {
        const stack = [...s.children.list];
        while (stack.length) {
          const o = stack.pop();
          if (o.name === name && o.visible !== false && o.active) {
            const m = o.getWorldTransformMatrix();
            return { x: m.tx, y: m.ty };
          }
          if (o.list) stack.push(...o.list);
        }
      }
      return null;
    }, name);
  }
  async function tap(name, pause = 700) {
    for (let i = 0; i < 50; i++) {
      const p = await findNamed(name);
      if (p) {
        await sleep(350); // let open/pop-in tweens settle
        const q = (await findNamed(name)) ?? p;
        return tapAt(q.x, q.y, pause);
      }
      await sleep(100);
    }
    failures.push(`button not found: ${name}`);
  }
  async function swipe(g1, g2, pause = 900) {
    const a = await toPage(g1.x, g1.y);
    const b = await toPage(g2.x, g2.y);
    await sleep(150);
    await touch('touchStart', a.x, a.y);
    for (let i = 1; i <= 4; i++) {
      await touch('touchMove', a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4);
      await sleep(25);
    }
    await touch('touchEnd', b.x, b.y);
    await sleep(pause);
  }
  const cell = (r, c) => page.evaluate(([r, c]) => window.__game.cellCenter(r, c), [r, c]);
  // Headless software rendering runs ~25 fps and Phaser's delta smoothing then clamps frames to 16.7 ms (slow motion).
  const unsmooth = () =>
    page.evaluate(() => setInterval(() => window.__phaser && (window.__phaser.loop.smoothStep = false), 200));
  async function boot() {
    await page.waitForFunction(() => window.__phaser && !document.getElementById('boot'), null, { timeout: 20000 });
    await unsmooth();
    await sleep(900);
  }
  async function fill() {
    return page.evaluate(() => {
      const r = document.querySelector('canvas').getBoundingClientRect();
      return { canvas: [Math.round(r.width), Math.round(r.height)], view: [innerWidth, innerHeight], game: [window.__phaser.scale.width, window.__phaser.scale.height] };
    });
  }
  return { toPage, tapAt, tap, swipe, cell, boot, fill, findNamed };
}

function checkFill(f, label) {
  const ok = Math.abs(f.canvas[0] - f.view[0]) <= 2 && Math.abs(f.canvas[1] - f.view[1]) <= 2;
  console.log(`fill ${label}: canvas ${f.canvas.join('x')} / viewport ${f.view.join('x')} / game ${f.game.join('x')} ${ok ? 'OK' : 'BARS'}`);
  if (!ok) failures.push(`letterbox at ${label}`);
}

// ---------- layout mode ----------
const layout = flag('layout');
if (layout) {
  for (const size of layout.split(',')) {
    const [vw, vh] = size.split('x').map(Number);
    const ctx = await openPage(vw, vh, false);
    const h = helpers(ctx);
    await ctx.page.goto(url);
    await ctx.page.evaluate(() => localStorage.setItem('crypto-match-save-v1', JSON.stringify({ tutorialDone: true })));
    await ctx.page.reload();
    await h.boot();
    checkFill(await h.fill(), size);
    await ctx.page.screenshot({ path: `${out}/${size}-menu.png` });
    await h.tap('btn-start');
    await ctx.page.screenshot({ path: `${out}/${size}-map.png` });
    await h.tap('level-1');
    await h.tap('btn-level-go', 3200);
    await ctx.page.screenshot({ path: `${out}/${size}-game.png` });
    if (ctx.errors.length) failures.push(...ctx.errors.map((e) => `${size}: ${e}`));
    await ctx.context.close();
  }
  console.log('failures:', failures.length ? failures : 'none');
  await browser.close();
  process.exit(failures.length ? 1 : 0);
}

// ---------- obstacle levels ----------
if (args.includes('--obstacles')) {
  const [vw, vh] = (flag('size') ?? '390x844').split('x').map(Number);
  const ctx = await openPage(vw, vh, video);
  const { page, errors } = ctx;
  const h = helpers(ctx);
  const problems = [];
  const idle = async () => {
    for (let i = 0; i < 150; i++) {
      const st = await page.evaluate(() => {
        const g = window.__game;
        if (!g) return null;
        if (g.ended) return [];
        if (g.isBusy) return null;
        return g.debugCheckViews();
      });
      if (st) return problems.push(...st);
      await sleep(100);
    }
    failures.push('timed out waiting for idle board');
  };
  const move = async () => {
    await idle();
    const mv = await page.evaluate(() => window.__game?.debugFindMove());
    if (!mv) return;
    await h.swipe(await h.cell(mv[0].r, mv[0].c), await h.cell(mv[1].r, mv[1].c), 300);
    await idle();
  };
  const openLevel = async (id) => {
    await page.evaluate((id) => window.__phaser.scene.getScene('Map').scrollToLevel(id), id);
    await sleep(300);
    await h.tap(`level-${id}`, 800);
    await page.screenshot({ path: `${out}/obs-L${id}-info.png` });
    await h.tap('btn-level-go', 2600);
  };
  const tips = async (id, expected) => {
    for (let i = 0; i < expected; i++) {
      await sleep(400);
      await page.screenshot({ path: `${out}/obs-L${id}-tip${i + 1}.png` });
      await h.tap('btn-tip-ok', 600);
    }
  };

  await page.goto(url);
  await page.evaluate(() =>
    localStorage.setItem('crypto-match-save-v1', JSON.stringify({ unlocked: 30, tutorialDone: true, props: { hammer: 5, shuffle: 3, plus5: 3 } })),
  );
  await page.reload();
  await h.boot();
  await h.tap('btn-start', 900);
  await page.screenshot({ path: `${out}/obs-map-bottom.png` });
  // Drag the map to reveal later levels.
  const a = await h.toPage(360, 500);
  await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  for (let i = 1; i <= 10; i++) {
    await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y + i * 40, id: 1 }] });
    await sleep(30);
  }
  await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(800);
  await page.screenshot({ path: `${out}/obs-map-scrolled.png` });
  await page.evaluate(() => window.__phaser.scene.getScene('Map').scrollToLevel(30));
  await sleep(300);
  await page.screenshot({ path: `${out}/obs-map-top.png` });

  await openLevel(7);
  await tips(7, 1);
  await idle();
  await page.screenshot({ path: `${out}/obs-L7.png` });
  for (let i = 0; i < 4; i++) await move();
  await page.screenshot({ path: `${out}/obs-L7-after.png` });
  const iceLeft = await page.evaluate(() => window.__game.board.countObstacles('ice'));
  console.log('L7 ice left after 4 moves:', iceLeft);

  await h.tap('btn-pause', 600);
  await h.tap('btn-map', 1200);
  await openLevel(30);
  await tips(30, 2); // chain + crate (ice already seen)
  await idle();
  await page.screenshot({ path: `${out}/obs-L30.png` });
  // Swiping a chained tile is refused.
  const chained = await page.evaluate(() => {
    const b = window.__game.board;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) if (b.chain[r][c]) return [r, c];
    return null;
  });
  if (chained) {
    const before = await page.evaluate(() => window.__game.movesLeft);
    await h.swipe(await h.cell(chained[0], chained[1]), await h.cell(chained[0], chained[1] + 1), 700);
    const after = await page.evaluate(() => window.__game.movesLeft);
    if (before !== after) failures.push('chained tile swap used a move');
  }
  // Hammer a crate.
  const crate = await page.evaluate(() => {
    const b = window.__game.board;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b.crate[r][c] > 0) return [r, c, b.crate[r][c]];
    return null;
  });
  await h.tap('prop-hammer', 500);
  const cc = await h.cell(crate[0], crate[1]);
  await h.tapAt(cc.x, cc.y, 1200);
  await idle();
  const crateAfter = await page.evaluate(([r, c]) => window.__game.board.crate[r][c], crate);
  if (crateAfter !== crate[2] - 1) failures.push(`hammer did not damage crate (${crate[2]} -> ${crateAfter})`);
  for (let i = 0; i < 6; i++) await move();
  await page.screenshot({ path: `${out}/obs-L30-after.png` });
  const seen = await page.evaluate(() => JSON.parse(localStorage.getItem('crypto-match-save-v1')).seenTips);
  console.log('seen tips:', seen);
  if (seen.length !== 3) failures.push('expected 3 obstacle tips seen');

  console.log('view problems:', problems.length ? problems : 'none');
  console.log('errors:', errors.length ? errors : 'none');
  if (problems.length) failures.push('view problems');
  if (errors.length) failures.push('console errors');
  const vid = page.video();
  await ctx.context.close();
  if (vid) console.log('video:', await vid.path());
  await browser.close();
  console.log('failures:', failures.length ? failures : 'none');
  process.exit(failures.length ? 1 : 0);
}

// ---------- endless + timed modes ----------
if (args.includes('--modes')) {
  const [vw, vh] = (flag('size') ?? '390x844').split('x').map(Number);
  const ctx = await openPage(vw, vh, video);
  const { page, errors } = ctx;
  const h = helpers(ctx);
  const problems = [];
  const idle = async () => {
    for (let i = 0; i < 150; i++) {
      const st = await page.evaluate(() => {
        const g = window.__game;
        if (!g) return null;
        if (g.ended) return [];
        if (g.isBusy) return null;
        return g.debugCheckViews();
      });
      if (st) return problems.push(...st);
      await sleep(100);
    }
    failures.push('timed out waiting for idle board');
  };
  const move = async () => {
    await idle();
    const mv = await page.evaluate(() => (window.__game?.ended ? null : window.__game?.debugFindMove()));
    if (!mv) return;
    await h.swipe(await h.cell(mv[0].r, mv[0].c), await h.cell(mv[1].r, mv[1].c), 250);
    await idle();
  };
  const saveData = () => page.evaluate(() => JSON.parse(localStorage.getItem('crypto-match-save-v1') ?? '{}'));

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await h.boot();
  await page.screenshot({ path: `${out}/modes-menu.png` });

  // Endless
  await h.tap('btn-endless', 2400);
  await page.screenshot({ path: `${out}/endless-intro.png` });
  await h.tap('btn-tip-ok', 500);
  await h.tap('btn-tip-ok', 500);
  await idle();
  mark('endless');
  for (let i = 0; i < 5; i++) await move();
  const e1 = await page.evaluate(() => ({ blocked: window.__game.board.countObstacles('crate') + window.__game.board.countObstacles('chain'), moves: window.__game.movesMade }));
  console.log('endless after 5 moves:', e1);
  if (e1.blocked < 1) failures.push('endless did not spawn obstacles within 5 moves');
  // Jump the score to stage 3, then a move triggers the stage-up (6 colours, chains).
  await page.evaluate(() => (window.__game.score = 9000));
  await move();
  const stage = await page.evaluate(() => window.__game.stage);
  console.log('endless stage after score jump:', stage);
  if (stage < 3) failures.push('endless stage did not ramp');
  for (let i = 0; i < 3; i++) await move();
  await page.screenshot({ path: `${out}/endless-play.png` });
  // Fill the board with obstacles; the next turn ends the run.
  await page.evaluate(async () => {
    const g = window.__game;
    g.busy = true;
    await g.debugSpawn(20);
    await g.afterModeMove();
  });
  await sleep(2500);
  await page.screenshot({ path: `${out}/endless-result.png` });
  const s1 = await saveData();
  console.log('endless best:', s1.modeBest, 'stage', s1.endlessBestStage);
  if (!(s1.modeBest?.endless > 0)) failures.push('endless best not saved');
  await idle();
  await h.tap('btn-home', 1500);
  await page.screenshot({ path: `${out}/modes-menu-after-endless.png` });

  // Timed
  await h.tap('btn-timed', 2400);
  await idle();
  mark('timed');
  const t0s = await page.evaluate(() => window.__game.timeLeft);
  for (let i = 0; i < 5; i++) await move();
  await page.screenshot({ path: `${out}/timed-play.png` });
  const t1s = await page.evaluate(() => ({ left: window.__game.timeLeft, bonus: window.__game.bonusTotal }));
  console.log('timed:', t0s.toFixed(1), '->', t1s.left.toFixed(1), 's, bonus', t1s.bonus);
  if (!(t1s.left < t0s)) failures.push('timer not running');
  // Pause freezes the clock.
  await h.tap('btn-pause', 600);
  const p1 = await page.evaluate(() => window.__game.timeLeft);
  await sleep(1500);
  const p2 = await page.evaluate(() => window.__game.timeLeft);
  if (Math.abs(p1 - p2) > 0.05) failures.push('timer runs while paused');
  await h.tap('btn-resume', 500);
  await page.evaluate(() => (window.__game.timeLeft = 4));
  await move();
  await sleep(5500);
  await page.screenshot({ path: `${out}/timed-result.png` });
  const s2 = await saveData();
  console.log('timed best:', s2.modeBest);
  if (!(s2.modeBest?.timed > 0)) failures.push('timed best not saved');
  await h.tap('btn-again', 2600);
  const again = await page.evaluate(() => ({ left: window.__game.timeLeft, ended: window.__game.ended, mode: window.__game.mode }));
  if (again.mode !== 'timed' || again.ended || again.left < 85) failures.push('play again did not restart timed mode');
  await h.tap('btn-pause', 600);
  await h.tap('btn-home', 1500);
  await page.screenshot({ path: `${out}/modes-menu-final.png` });

  console.log('view problems:', problems.length ? problems : 'none');
  console.log('errors:', errors.length ? errors : 'none');
  if (problems.length) failures.push('view problems');
  if (errors.length) failures.push('console errors');
  const vid = page.video();
  await ctx.context.close();
  if (vid) console.log('video:', await vid.path());
  await browser.close();
  console.log('failures:', failures.length ? failures : 'none');
  process.exit(failures.length ? 1 : 0);
}

// ---------- full playthrough ----------
const [VW, VH] = (flag('size') ?? '390x844').split('x').map(Number);
const ctx = await openPage(VW, VH, video);
const { page, errors } = ctx;
const { tap, tapAt, swipe, cell, boot, fill } = helpers(ctx);

const viewProblems = [];
async function waitIdle() {
  for (let i = 0; i < 150; i++) {
    const state = await page.evaluate(() => {
      const g = window.__game;
      if (!g) return null;
      if (g.ended) return [];
      if (g.isBusy) return null;
      return g.debugCheckViews();
    });
    if (state) {
      if (state.length) viewProblems.push(...state);
      return;
    }
    await sleep(100);
  }
  failures.push('timed out waiting for idle board');
}
async function playMove() {
  await waitIdle();
  const mv = await page.evaluate(() => window.__game?.debugFindMove());
  if (!mv) return false;
  await swipe(await cell(mv[0].r, mv[0].c), await cell(mv[1].r, mv[1].c), 300);
  await waitIdle();
  await sleep(300);
  return true;
}

await page.goto(url);
await page.evaluate(() => localStorage.clear());
const tLoad = Date.now();
await page.reload();
await boot();
console.log(`boot to menu: ${Date.now() - tLoad} ms`);
checkFill(await fill(), `${VW}x${VH}`);
await page.screenshot({ path: `${out}/01-menu.png` });

await tap('btn-start', 900);
await page.screenshot({ path: `${out}/02-map.png` });
await tap('level-1', 900);
await page.screenshot({ path: `${out}/03-level-info.png` });
await tap('btn-level-go', 1100);
await page.screenshot({ path: `${out}/04-intro.png` });
await waitIdle();
await sleep(600);
await page.screenshot({ path: `${out}/05-tutorial.png` });
const tutorialShown = await page.evaluate(() => window.__game.tutorial.length > 0);
console.log('tutorial shown:', tutorialShown);
if (!tutorialShown) failures.push('level-1 tutorial missing');

mark('game');
for (let i = 0; i < 3; i++) await playMove();
mark('moves');
const tutorialDone = await page.evaluate(() => JSON.parse(localStorage.getItem('crypto-match-save-v1')).tutorialDone);
if (!tutorialDone) failures.push('tutorial not marked done');
await page.screenshot({ path: `${out}/06-after-moves.png` });

// FPS while idle (headless software rendering is far slower than a phone GPU; this is just a sanity number).
const fps = await page.evaluate(
  () => new Promise((res) => {
    let n = 0;
    const start = performance.now();
    const tick = () => (++n, performance.now() - start < 2000 ? requestAnimationFrame(tick) : res(Math.round((n * 1000) / (performance.now() - start))));
    requestAnimationFrame(tick);
  }),
);
console.log('idle rAF fps (headless):', fps);

// Pause menu.
await tap('btn-pause', 700);
await page.screenshot({ path: `${out}/07-pause.png` });
const pausedOk = await page.evaluate(() => window.__game.isBusy);
if (!pausedOk) failures.push('pause did not lock the board');
await tap('btn-resume', 600);

// Invalid swipe: pick two neighbours that don't form a match.
await waitIdle();
const bad = await page.evaluate(() => {
  const g = window.__game;
  const legal = new Set(g.board.findMoves().map(([a, b]) => `${a.r},${a.c}-${b.r},${b.c}`));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) if (!legal.has(`${r},${c}-${r},${c + 1}`) && !legal.has(`${r},${c + 1}-${r},${c}`)) return [r, c];
  return null;
});
if (bad) await swipe(await cell(bad[0], bad[1]), await cell(bad[0], bad[1] + 1), 900);

mark('props');
await waitIdle();
await tap('prop-plus5', 900);
await tap('prop-shuffle', 1200);
await waitIdle();
await tap('prop-hammer', 500);
const hc = await cell(4, 4);
await tapAt(hc.x, hc.y, 1200);
await waitIdle();
await page.screenshot({ path: `${out}/08-after-props.png` });

// Place specials and swipe them right away to show each combo.
async function demoSpecial(cells, from, to) {
  await waitIdle();
  await page.evaluate((cells) => {
    const g = window.__game;
    for (const [r, c, special, color] of cells) g.board.grid[r][c] = { id: 900000 + r * 8 + c + Math.floor(Math.random() * 1e5), color, special };
    g.renderAll();
  }, cells);
  await sleep(700);
  await swipe(await cell(from.r, from.c), await cell(to.r, to.c), 250);
  await sleep(450);
  if (cells[0][2] === 'bomb') await page.screenshot({ path: `${out}/09-special-fx.png` });
  await waitIdle();
  await sleep(300);
}
mark('specials');
await demoSpecial([[6, 2, 'bomb', 1], [6, 3, 'bomb', 2]], { r: 6, c: 2 }, { r: 6, c: 3 });
await demoSpecial([[2, 5, 'lineH', 0], [3, 5, 'lineV', 3]], { r: 2, c: 5 }, { r: 3, c: 5 });
await demoSpecial([[5, 0, 'rainbow', -1]], { r: 5, c: 0 }, { r: 5, c: 1 });
await page.screenshot({ path: `${out}/10-after-specials.png` });
mark('specials done');

// Keep playing until the level ends (demo recording trims the remaining moves so the video stays short).
if (video) await page.evaluate(() => { const g = window.__game; g.movesLeft = Math.min(g.movesLeft, 3); g.updateHud(); });
for (let i = 0; i < 40; i++) {
  if (await page.evaluate(() => window.__game?.ended)) break;
  if (!(await playMove())) break;
}
mark('ending');
await sleep(4200);
await page.screenshot({ path: `${out}/11-result.png` });

const save = await page.evaluate(() => localStorage.getItem('crypto-match-save-v1'));
console.log('save:', save);
const won = save && JSON.parse(save).levels['1'];
if (!won) failures.push('level 1 not won');
await tap(won ? 'btn-next' : 'btn-restart', 1500);
if (won) {
  await waitIdle();
  await tap('btn-pause', 700);
  await tap('btn-map', 1500);
}
await page.reload();
await boot();
await tap('btn-start', 1500);
await page.screenshot({ path: `${out}/12-map-after.png` });

console.log('view problems:', viewProblems.length ? viewProblems : 'none');
console.log('errors:', errors.length ? errors : 'none');
if (viewProblems.length) failures.push('view problems');
if (errors.length) failures.push('console errors');
const vid = page.video();
await ctx.context.close();
if (vid) console.log('video:', await vid.path());
await browser.close();
console.log('failures:', failures.length ? failures : 'none');
process.exit(failures.length ? 1 : 0);
