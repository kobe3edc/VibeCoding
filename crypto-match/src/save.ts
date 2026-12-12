import type { PropId } from './data/levels';
import type { Mode } from './core/modes';

const STORAGE_KEY = 'crypto-match-save-v1';

export interface LevelRecord {
  stars: number;
  best: number;
}

export interface SaveData {
  version: 1;
  unlocked: number;
  levels: Record<number, LevelRecord>;
  props: Record<PropId, number>;
  sfx: boolean;
  music: boolean;
  vibrate: boolean;
  tutorialDone: boolean;
  /** One-time tips already shown (obstacle kinds, modes). */
  seenTips: string[];
  modeBest: Record<Mode, number>;
  endlessBestStage: number;
}

const defaults = (): SaveData => ({
  version: 1,
  unlocked: 1,
  levels: {},
  props: { hammer: 2, shuffle: 2, plus5: 1 },
  sfx: true,
  music: true,
  vibrate: true,
  tutorialDone: false,
  seenTips: [],
  modeBest: { endless: 0, timed: 0 },
  endlessBestStage: 0,
});

let cache: SaveData | null = null;

export function load(): SaveData {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<SaveData>) : {};
    const d = defaults();
    cache = {
      ...d,
      ...parsed,
      props: { ...d.props, ...(parsed.props ?? {}) },
      modeBest: { ...d.modeBest, ...(parsed.modeBest ?? {}) },
      levels: parsed.levels ?? {},
    };
  } catch {
    cache = defaults();
  }
  return cache;
}

export function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(load()));
  } catch {
    // Private mode / quota: progress just won't survive reload.
  }
}

export function totalStars(): number {
  return Object.values(load().levels).reduce((s, l) => s + l.stars, 0);
}

export interface WinOutcome {
  firstClear: boolean;
  newBest: boolean;
  rewards: Partial<Record<PropId, number>>;
}

export function recordWin(levelId: number, stars: number, score: number, reward: Partial<Record<PropId, number>> | undefined, totalLevels: number): WinOutcome {
  const save = load();
  const prev = save.levels[levelId];
  const firstClear = !prev;
  const rewards: Partial<Record<PropId, number>> = {};
  if (firstClear && reward) Object.assign(rewards, reward);
  if (stars === 3 && (!prev || prev.stars < 3)) rewards.hammer = (rewards.hammer ?? 0) + 1;
  for (const [k, v] of Object.entries(rewards) as [PropId, number][]) save.props[k] += v;

  const newBest = !prev || score > prev.best;
  save.levels[levelId] = { stars: Math.max(stars, prev?.stars ?? 0), best: Math.max(score, prev?.best ?? 0) };
  save.unlocked = Math.min(totalLevels, Math.max(save.unlocked, levelId + 1));
  persist();
  return { firstClear, newBest, rewards };
}

export function useProp(id: PropId): boolean {
  const save = load();
  if (save.props[id] <= 0) return false;
  save.props[id]--;
  persist();
  return true;
}

export function resetProgress(): void {
  const keep = load();
  cache = { ...defaults(), sfx: keep.sfx, music: keep.music, vibrate: keep.vibrate };
  persist();
}

/** Saves an endless / timed result; returns the previous best. */
export function recordModeScore(mode: Mode, score: number, stage = 0): { newBest: boolean; prevBest: number } {
  const save = load();
  const prevBest = save.modeBest[mode];
  if (score > prevBest) save.modeBest[mode] = score;
  if (mode === 'endless') save.endlessBestStage = Math.max(save.endlessBestStage, stage);
  persist();
  return { newBest: score > prevBest, prevBest };
}
