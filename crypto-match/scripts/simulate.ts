// Plays every level with a greedy bot to sanity-check the core logic and level tuning.
// Usage: node scripts/simulate.ts [runs]
import { readFileSync } from 'node:fs';
import { Board, mulberry32, type Pos } from '../src/core/board.ts';

const COINS = ['btc', 'eth', 'sol', 'bnb', 'doge', 'usdt'];
const levels = JSON.parse(readFileSync(new URL('../src/data/levels.json', import.meta.url), 'utf8'));
const runs = Number(process.argv[2] ?? 200);

function check(cond: boolean, msg: string): void {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

function assertStable(b: Board): void {
  for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) check(b.get(r, c) !== null, `hole at ${r},${c}`);
  check(b.findGroups([]).length === 0, 'board left with unresolved matches');
}

for (const level of levels) {
  let wins = 0;
  let scoreSum = 0;
  const stars = [0, 0, 0, 0];
  for (let i = 0; i < runs; i++) {
    const rng = mulberry32(level.id * 10007 + i);
    const b = new Board(8, 8, level.colors, rng);
    assertStable(b);
    let score = 0;
    const collected = new Array(6).fill(0);
    let moves = level.moves;
    let won = false;
    while (moves > 0) {
      let options = b.findMoves();
      if (!options.length) {
        b.shuffle();
        options = b.findMoves();
      }
      // Greedy-ish: prefer moves involving specials, else random.
      const pick = (): [Pos, Pos] => {
        const special = options.filter(([a, c]) => b.get(a.r, a.c)!.special !== 'none' || b.get(c.r, c.c)!.special !== 'none');
        const pool = special.length && rng() < 0.7 ? special : options;
        return pool[Math.floor(rng() * pool.length)];
      };
      const [a, c] = pick();
      const res = b.trySwap(a, c);
      check(res.valid, 'findMoves returned an invalid move');
      moves--;
      for (const s of res.steps) {
        score += s.score;
        for (const cl of s.cleared) if (cl.tile.color >= 0) collected[cl.tile.color]++;
      }
      assertStable(b);
      if (level.goal.type === 'collect') {
        if (level.goal.items.every((it: { coin: string; count: number }) => collected[COINS.indexOf(it.coin)] >= it.count)) {
          won = true;
          break;
        }
      }
    }
    if (level.goal.type === 'score') won = score >= level.goal.target;
    if (won) {
      score += moves * 150;
      wins++;
      stars[Math.max(1, level.stars.filter((s: number) => score >= s).length)]++;
    }
    scoreSum += score;
  }
  console.log(
    `L${level.id}: win ${((wins / runs) * 100).toFixed(0)}%  avg ${Math.round(scoreSum / runs)}  stars 1/2/3 = ${stars[1]}/${stars[2]}/${stars[3]}`,
  );
}

// Targeted rule checks on hand-built boards.
{
  const b = new Board(8, 8, 6, mulberry32(1));
  let id = 10000;
  const set = (r: number, c: number, color: number, special: 'none' | 'lineH' | 'lineV' | 'bomb' | 'rainbow' = 'none') =>
    (b.grid[r][c] = { id: id++, color, special });
  // Fill with a non-matching pattern.
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) set(r, c, (r * 2 + c * 3 + (r % 2)) % 6);
  check(b.findGroups([]).length === 0, 'test pattern should have no matches');

  // Row 7: four 0s with a gap -> swap creates a line special.
  for (const c of [0, 1, 3]) set(7, c, 5);
  set(6, 2, 5);
  set(7, 2, 4);
  set(7, 4, 3);
  const g = b.findGroups([]);
  check(g.length === 0, 'no pre-existing match for line test');
  const res = b.trySwap({ r: 6, c: 2 }, { r: 7, c: 2 });
  check(res.valid && res.steps[0].created[0]?.tile.special === 'lineH', 'four in a row creates a line special');
  console.log('rule checks: basic swap ok, steps', res.steps.length);

  // Bomb + bomb combo.
  set(3, 3, 1, 'bomb');
  set(3, 4, 2, 'bomb');
  const bb = b.trySwap({ r: 3, c: 3 }, { r: 3, c: 4 });
  check(bb.valid && bb.steps[0].effects[0].kind === 'bigBomb' && bb.steps[0].cleared.length >= 25, 'bomb+bomb clears 5x5');
  // Line + line combo.
  set(0, 0, 1, 'lineH');
  set(0, 1, 2, 'lineV');
  const ll = b.trySwap({ r: 0, c: 0 }, { r: 0, c: 1 });
  check(ll.valid && ll.steps[0].effects[0].kind === 'cross' && ll.steps[0].cleared.length >= 15, 'line+line clears cross');
  // Rainbow + normal clears that colour.
  set(5, 5, -1, 'rainbow');
  const target = b.get(5, 6)!.color;
  let count = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b.get(r, c)!.color === target) count++;
  const rb = b.trySwap({ r: 5, c: 5 }, { r: 5, c: 6 });
  check(rb.valid && rb.steps[0].cleared.length === count + 1, 'rainbow clears all of a colour');
  assertStable(b);
  console.log('rule checks: bomb+bomb, line+line, rainbow ok');
}
