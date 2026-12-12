// Plays every level with bots to sanity-check the core logic and level tuning.
// Usage: node scripts/simulate.ts [--runs=200] [--bot=random,casual,greedy|all] [--levels=path/to/levels.json] [--json]
//   random: picks a legal move at random (prefers specials) — a careless player.
//   greedy: looks one move ahead and picks the move that helps the goal most — a decent player.
//   casual: greedy half the time, random otherwise — stand-in for a typical player (used for tuning).
import { readFileSync } from 'node:fs';
import { Board, mulberry32 } from '../src/core/board.ts';
import { check, assertStable, playLevel, type Level } from './sim-lib.ts';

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
if (args.json) console.log(JSON.stringify(results));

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
