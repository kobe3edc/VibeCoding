import type { Board, ObstacleKind, Pos, Step, Tile } from './board';

export type Mode = 'endless' | 'timed';

// ---------- endless ----------

/** Board cells covered by crates or chains before the endless run ends. */
export const ENDLESS_BLOCK_LIMIT = 20;
export const ENDLESS_START_COLORS = 5;

/** Score needed to reach `stage` (stage 1 starts at 0; each stage needs a bit more than the last). */
export function stageThreshold(stage: number): number {
  let total = 0;
  for (let s = 1; s < stage; s++) total += 2500 + 900 * s;
  return total;
}

export function stageFor(score: number): number {
  let stage = 1;
  while (score >= stageThreshold(stage + 1)) stage++;
  return stage;
}

export interface SpawnPlan {
  /** Spawn after every `every` moves. */
  every: number;
  count: number;
  kinds: { kind: ObstacleKind; layers: number }[];
  colors: number;
}

export function spawnPlan(stage: number): SpawnPlan {
  const kinds: SpawnPlan['kinds'] = [{ kind: 'crate', layers: 1 }];
  if (stage >= 2) kinds.push({ kind: 'chain', layers: 1 });
  if (stage >= 4) kinds.push({ kind: 'crate', layers: 2 });
  return {
    every: Math.max(2, 5 - Math.floor((stage - 1) / 2)),
    count: 1 + Math.floor((stage - 1) / 3),
    kinds,
    colors: stage >= 3 ? 6 : ENDLESS_START_COLORS,
  };
}

export function blockedCells(board: Board): number {
  return board.countObstacles('crate') + board.countObstacles('chain');
}

export interface Spawned {
  pos: Pos;
  kind: ObstacleKind;
  layers: number;
  /** Tile removed to make room for a crate. */
  removed?: Tile;
}

/** Drops `count` obstacles on random cells holding plain tiles. Leaves the top row free so the board keeps refilling. */
export function spawnObstacles(board: Board, plan: SpawnPlan, rng: () => number): Spawned[] {
  const out: Spawned[] = [];
  const cells: Pos[] = [];
  for (let r = 1; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      const t = board.get(r, c);
      if (t && t.special === 'none' && board.isOpen(r, c)) cells.push({ r, c });
    }
  }
  for (let i = 0; i < plan.count && cells.length; i++) {
    const pos = cells.splice(Math.floor(rng() * cells.length), 1)[0];
    const pick = plan.kinds[Math.floor(rng() * plan.kinds.length)];
    out.push({ pos, ...pick, removed: board.addObstacle(pos, pick.kind, pick.layers) ?? undefined });
  }
  return out;
}

// ---------- timed ----------

export const TIMED_SECONDS = 90;
export const TIMED_MAX_SECONDS = 120;

/** Seconds added for one cascade step: big combos, new specials and big special combos buy time. */
export function timeBonus(step: Step): number {
  let s = 0;
  if (step.combo >= 3) s += step.combo - 2;
  s += step.created.length * 0.5;
  for (const e of step.effects) {
    if (e.kind === 'board' || e.kind === 'bigBomb' || e.kind === 'wideCross' || e.kind === 'cross') s += 1;
  }
  return Math.round(s * 2) / 2;
}
