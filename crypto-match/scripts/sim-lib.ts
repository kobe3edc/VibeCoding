// Shared bot logic for simulate.ts and tune.ts.
import { Board, mulberry32, type ObstacleKind, type Pos } from '../src/core/board.ts';

export const COINS = ['btc', 'eth', 'sol', 'bnb', 'doge', 'usdt'];
const MOVE_BONUS = 150;

export function check(cond: boolean, msg: string): void {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

export function assertStable(b: Board): void {
  for (let r = 0; r < b.rows; r++) {
    for (let c = 0; c < b.cols; c++) check((b.get(r, c) !== null) !== b.crate[r][c] > 0, `hole or tile in crate at ${r},${c}`);
  }
  check(b.findGroups([]).length === 0, 'board left with unresolved matches');
}

export interface Level {
  id: number;
  moves: number;
  colors: number;
  goal:
    | { type: 'score'; target: number }
    | { type: 'collect'; items: { coin: string; count: number }[] }
    | { type: 'clear'; kinds: ObstacleKind[]; items?: { coin: string; count: number }[] };
  stars: number[];
  layout?: string[];
}

export function playLevel(level: Level, seed: number, bot: string): { won: boolean; score: number; stars: number } {
  const rng = mulberry32(seed);
  const lookRng = mulberry32(seed ^ 0x9e3779b9);
  const b = new Board(8, 8, level.colors, rng, level.layout);
  assertStable(b);
  let score = 0;
  const collected = new Array(6).fill(0);
  let moves = level.moves;
  const goal = level.goal;
  const items = goal.type === 'score' ? [] : (goal.items ?? []);
  const kinds = goal.type === 'clear' ? goal.kinds : [];
  const goalMet = () =>
    goal.type === 'score'
      ? score >= goal.target
      : items.every((it) => collected[COINS.indexOf(it.coin)] >= it.count) && kinds.every((k) => b.countObstacles(k) === 0);

  const value = (steps: ReturnType<Board['trySwap']>['steps']): number => {
    let v = 0;
    for (const s of steps) {
      if (goal.type === 'score') v += s.score;
      else {
        for (const cl of s.cleared) {
          const coin = COINS[cl.tile.color];
          const item = items.find((it) => it.coin === coin);
          if (item && collected[cl.tile.color] < item.count) v += 100;
          else v += 10;
        }
        for (const h of s.hits) if (kinds.includes(h.kind)) v += 120;
        v += s.created.length * 150;
      }
    }
    return v;
  };

  while (moves > 0) {
    let options = b.findMoves();
    if (!options.length) {
      b.shuffle();
      options = b.findMoves();
    }
    let pick: [Pos, Pos];
    if (bot === 'greedy' || (bot === 'casual' && rng() < 0.5)) {
      let best = -1;
      pick = options[0];
      for (const opt of options) {
        const v = value(b.clone(lookRng).trySwap(opt[0], opt[1]).steps) + rng() * 5;
        if (v > best) {
          best = v;
          pick = opt;
        }
      }
    } else {
      const special = options.filter(([a, c]) => b.get(a.r, a.c)!.special !== 'none' || b.get(c.r, c.c)!.special !== 'none');
      const pool = special.length && rng() < 0.7 ? special : options;
      pick = pool[Math.floor(rng() * pool.length)];
    }
    const res = b.trySwap(pick[0], pick[1]);
    check(res.valid, 'findMoves returned an invalid move');
    moves--;
    for (const s of res.steps) {
      score += s.score;
      for (const cl of s.cleared) if (cl.tile.color >= 0) collected[cl.tile.color]++;
    }
    assertStable(b);
    if (goal.type !== 'score' && goalMet()) break;
  }
  const won = goalMet();
  if (!won) return { won, score, stars: 0 };
  score += moves * MOVE_BONUS;
  return { won, score, stars: Math.max(1, level.stars.filter((s) => score >= s).length) };
}


// ---------- modes ----------
import { ENDLESS_BLOCK_LIMIT, ENDLESS_START_COLORS, TIMED_MAX_SECONDS, TIMED_SECONDS, blockedCells, spawnObstacles, spawnPlan, stageFor, timeBonus } from '../src/core/modes.ts';

type Steps = ReturnType<Board['trySwap']>['steps'];

function pickMove(b: Board, bot: string, rng: () => number, lookRng: () => number, value: (s: Steps) => number): [Pos, Pos] | null {
  let options = b.findMoves();
  if (!options.length) {
    b.shuffle();
    options = b.findMoves();
    if (!options.length) return null;
  }
  if (bot === 'greedy' || (bot === 'casual' && rng() < 0.5)) {
    let best = -1;
    let pick = options[0];
    for (const opt of options) {
      const v = value(b.clone(lookRng).trySwap(opt[0], opt[1]).steps) + rng() * 5;
      if (v > best) {
        best = v;
        pick = opt;
      }
    }
    return pick;
  }
  return options[Math.floor(rng() * options.length)];
}

const scoreValue = (steps: Steps) => steps.reduce((v, s) => v + s.score + s.hits.length * 80, 0);

/** Endless: plays until obstacles cover the board (or 600 moves). */
export function playEndless(seed: number, bot: string): { score: number; moves: number; stage: number } {
  const rng = mulberry32(seed);
  const lookRng = mulberry32(seed ^ 0x9e3779b9);
  const b = new Board(8, 8, ENDLESS_START_COLORS, rng);
  let score = 0;
  let moves = 0;
  let sinceSpawn = 0;
  while (moves < 600) {
    const pick = pickMove(b, bot, rng, lookRng, scoreValue);
    if (!pick) break;
    const res = b.trySwap(pick[0], pick[1]);
    check(res.valid, 'endless: invalid move');
    moves++;
    for (const s of res.steps) score += s.score;
    const plan = spawnPlan(stageFor(score));
    b.numColors = plan.colors;
    if (++sinceSpawn >= plan.every) {
      sinceSpawn = 0;
      spawnObstacles(b, plan, rng);
    }
    assertStable(b);
    if (blockedCells(b) >= ENDLESS_BLOCK_LIMIT) break;
  }
  return { score, moves, stage: stageFor(score) };
}

/** Timed: a move takes ~2 s to think plus 0.35 s per cascade step. */
export function playTimed(seed: number, bot: string): { score: number; seconds: number; bonus: number } {
  const rng = mulberry32(seed);
  const lookRng = mulberry32(seed ^ 0x9e3779b9);
  const b = new Board(8, 8, 6, rng);
  let score = 0;
  let left = TIMED_SECONDS;
  let elapsed = 0;
  let bonus = 0;
  while (left > 0 && elapsed < 1200) {
    const think = 1.6 + rng() * 0.8;
    left -= think;
    elapsed += think;
    if (left <= 0) break;
    const pick = pickMove(b, bot, rng, lookRng, scoreValue);
    if (!pick) break;
    const res = b.trySwap(pick[0], pick[1]);
    for (const s of res.steps) {
      score += s.score;
      const t = timeBonus(s);
      bonus += t;
      left = Math.min(TIMED_MAX_SECONDS, left + t) - 0.35;
      elapsed += 0.35;
    }
    assertStable(b);
  }
  return { score, seconds: Math.round(elapsed), bonus };
}
