// Plays every level with bots to sanity-check the core logic and level tuning.
// Usage: node scripts/simulate.ts [--runs=200] [--bot=random,casual,greedy|all] [--levels=path/to/levels.json] [--json]
//   random: picks a legal move at random (prefers specials) — a careless player.
//   greedy: looks one move ahead and picks the move that helps the goal most — a decent player.
//   casual: greedy half the time, random otherwise — stand-in for a typical player (used for tuning).
import { readFileSync } from 'node:fs';
import { Board, mulberry32 } from '../src/core/board.ts';
import { check, assertStable, playEndless, playLevel, playTimed, type Level } from './sim-lib.ts';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);
const runs = Number(args.runs ?? 200);
const bots = args.bot === 'all' || !args.bot ? ['random', 'casual', 'greedy'] : args.bot.split(',');
const levelsPath = args.levels ? new URL(args.levels, `file://${process.cwd()}/`) : new URL('../src/data/levels.json', import.meta.url);
const levels = JSON.parse(readFileSync(levelsPath, 'utf8'));

const results: Record<string, Record<number, { win: number; avg: number; stars: number[] }>> = {};
for (const bot of bots) {
  results[bot] = {};
  for (const level of levels as Level[]) {
    let wins = 0;
    let scoreSum = 0;
    const stars = [0, 0, 0, 0];
    for (let i = 0; i < runs; i++) {
      const r = playLevel(level, level.id * 10007 + i, bot);
      if (r.won) wins++;
      stars[r.stars]++;
      scoreSum += r.score;
    }
    results[bot][level.id] = { win: Math.round((wins / runs) * 100), avg: Math.round(scoreSum / runs), stars: stars.slice(1) };
    if (!args.json) {
      console.log(
        `[${bot.padEnd(6)}] L${String(level.id).padEnd(2)} win ${String(results[bot][level.id].win).padStart(3)}%  avg ${String(
          results[bot][level.id].avg,
        ).padStart(6)}  stars 1/2/3 = ${stars[1]}/${stars[2]}/${stars[3]}`,
      );
    }
  }
}
// Endless / timed modes: score spread and run length per bot.
const modes: Record<string, Record<string, Record<string, number>>> = { endless: {}, timed: {} };
const modeRuns = Math.max(20, Math.round(runs / 2));
const pctl = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
for (const bot of bots) {
  const e = Array.from({ length: modeRuns }, (_, i) => playEndless(900001 + i, bot));
  const t = Array.from({ length: modeRuns }, (_, i) => playTimed(700001 + i, bot));
  modes.endless[bot] = {
    medianScore: pctl(e.map((r) => r.score), 0.5),
    p90Score: pctl(e.map((r) => r.score), 0.9),
    medianMoves: pctl(e.map((r) => r.moves), 0.5),
    medianStage: pctl(e.map((r) => r.stage), 0.5),
    maxStage: Math.max(...e.map((r) => r.stage)),
  };
  modes.timed[bot] = {
    medianScore: pctl(t.map((r) => r.score), 0.5),
    p90Score: pctl(t.map((r) => r.score), 0.9),
    medianSeconds: pctl(t.map((r) => r.seconds), 0.5),
    maxSeconds: Math.max(...t.map((r) => r.seconds)),
  };
  if (!args.json) {
    const me = modes.endless[bot];
    const mt = modes.timed[bot];
    console.log(`[${bot.padEnd(6)}] endless: median ${me.medianScore} pts / ${me.medianMoves} moves / stage ${me.medianStage} (max ${me.maxStage}), p90 ${me.p90Score}`);
    console.log(`[${bot.padEnd(6)}] timed:   median ${mt.medianScore} pts in ${mt.medianSeconds}s (max ${mt.maxSeconds}s), p90 ${mt.p90Score}`);
  }
}
if (args.json) console.log(JSON.stringify({ ...results, modes }));

// Targeted rule checks on hand-built boards.
{
  const b = new Board(8, 8, 6, mulberry32(1));
  let id = 10000;
  const set = (r: number, c: number, color: number, special: 'none' | 'lineH' | 'lineV' | 'bomb' | 'rainbow' = 'none') =>
    (b.grid[r][c] = { id: id++, color, special });
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) set(r, c, (r * 2 + c * 3 + (r % 2)) % 6);
  check(b.findGroups([]).length === 0, 'test pattern should have no matches');

  for (const c of [0, 1, 3]) set(7, c, 5);
  set(6, 2, 5);
  set(7, 2, 4);
  set(7, 4, 3);
  check(b.findGroups([]).length === 0, 'no pre-existing match for line test');
  const res = b.trySwap({ r: 6, c: 2 }, { r: 7, c: 2 });
  check(res.valid && res.steps[0].created[0]?.tile.special === 'lineH', 'four in a row creates a line special');

  set(3, 3, 1, 'bomb');
  set(3, 4, 2, 'bomb');
  const bb = b.trySwap({ r: 3, c: 3 }, { r: 3, c: 4 });
  check(bb.valid && bb.steps[0].effects[0].kind === 'bigBomb' && bb.steps[0].cleared.length >= 25, 'bomb+bomb clears 5x5');
  set(0, 0, 1, 'lineH');
  set(0, 1, 2, 'lineV');
  const ll = b.trySwap({ r: 0, c: 0 }, { r: 0, c: 1 });
  check(ll.valid && ll.steps[0].effects[0].kind === 'cross' && ll.steps[0].cleared.length >= 15, 'line+line clears cross');
  set(5, 5, -1, 'rainbow');
  const target = b.get(5, 6)!.color;
  let count = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b.get(r, c)!.color === target) count++;
  const rb = b.trySwap({ r: 5, c: 5 }, { r: 5, c: 6 });
  check(rb.valid && rb.steps[0].cleared.length === count + 1, 'rainbow clears all of a colour');
  assertStable(b);

  const copy = b.clone();
  copy.grid[0][0]!.color = (b.grid[0][0]!.color + 1) % 6;
  check(copy.grid[0][0]!.color !== b.grid[0][0]!.color, 'clone is deep');
  if (!args.json) console.log('rule checks: line special, bomb+bomb, line+line, rainbow, clone ok');
}

// Obstacles: ice layers, chains, crates, and gravity past fixed cells.
{
  const layout = ['........', '........', '........', '...x....', '........', '........', 'c.......', 'I.......'];
  const b = new Board(8, 8, 6, mulberry32(7), layout);
  check(b.get(3, 3) === null && b.crate[3][3] === 1, 'crate cell has no tile');
  check(b.chain[6][0] && b.ice[7][0] === 2, 'layout parsed');
  assertStable(b);
  let id = 20000;
  const set = (r: number, c: number, color: number) => (b.grid[r][c] = { id: id++, color, special: 'none' });
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b.crate[r][c] === 0) set(r, c, (r * 2 + c * 3 + (r % 2)) % 6);
  check(b.findGroups([]).length === 0, 'obstacle test pattern has no matches');

  check(!b.trySwap({ r: 6, c: 0 }, { r: 6, c: 1 }).valid, 'chained tile cannot be swapped');
  check(!b.findMoves().some(([p, q]) => (p.r === 6 && p.c === 0) || (q.r === 6 && q.c === 0)), 'no hint through a chain');

  // Match row 7 cols 0-2 (col 0 sits on 2-layer ice): ice loses one layer.
  const c7 = b.get(7, 1)!.color;
  set(7, 0, c7);
  set(7, 2, b.get(6, 2)!.color);
  set(6, 2, c7);
  const iceRes = b.trySwap({ r: 6, c: 2 }, { r: 7, c: 2 });
  check(iceRes.valid && iceRes.steps[0].hits.some((h) => h.kind === 'ice' && h.left === 1) && b.ice[7][0] === 1, 'ice loses a layer');

  // Matching the chained tile breaks the chain but keeps the tile in place.
  const chained = b.get(6, 0)!;
  set(6, 1, chained.color);
  set(5, 2, chained.color);
  set(6, 2, (chained.color + 1) % 6);
  if (b.get(6, 3)?.color === chained.color) set(6, 3, (chained.color + 2) % 6);
  const chainRes = b.trySwap({ r: 5, c: 2 }, { r: 6, c: 2 });
  check(chainRes.valid && chainRes.steps[0].hits.some((h) => h.kind === 'chain') && !b.chain[6][0], 'match breaks chain');
  check(!chainRes.steps[0].cleared.some((cl) => cl.tile.id === chained.id), 'chain break keeps the tile');

  // A match next to the crate removes it; tiles still fill the column around it.
  b.crate[3][3] = 1;
  b.grid[3][3] = null;
  const colr = (b.get(2, 4)!.color + 1) % 6;
  set(2, 2, colr);
  set(2, 3, colr);
  set(1, 4, colr);
  set(2, 4, (colr + 2) % 6);
  if (b.get(2, 5)?.color === colr) set(2, 5, (colr + 3) % 6);
  if (b.get(2, 1)?.color === colr) set(2, 1, (colr + 3) % 6);
  const crateRes = b.trySwap({ r: 1, c: 4 }, { r: 2, c: 4 });
  check(crateRes.valid && crateRes.steps[0].hits.some((h) => h.kind === 'crate' && h.left === 0), 'adjacent match breaks crate');
  check(b.crate[3][3] === 0 && b.get(3, 3) !== null, 'crate cell refills once broken');
  assertStable(b);

  // Gravity: tiles above a crate land below it.
  const g = new Board(8, 8, 6, mulberry32(9), ['........', '........', '........', '.X......', '........', '........', '........', '........']);
  const above = g.get(2, 1)!;
  g.grid[4][1] = null;
  (g as unknown as { applyGravity: () => unknown }).applyGravity();
  check(g.get(4, 1)?.id === above.id, 'tiles fall past a crate');
  check(g.get(3, 1) === null, 'crate cell stays empty');
  if (!args.json) console.log('rule checks: ice, chain, crate, gravity past obstacles ok');
}
