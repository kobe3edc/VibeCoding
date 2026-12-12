import { load, persist } from './save';

const PATTERNS = {
  tap: 6,
  swap: 10,
  invalid: [18, 40, 18],
  match: 12,
  combo: 24,
  special: 30,
  bomb: [35, 30, 60],
  win: [40, 60, 40, 60, 90],
  lose: [80, 60, 80],
  warn: [20, 80, 20],
} satisfies Record<string, number | number[]>;

export type Haptic = keyof typeof PATTERNS;

export const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function haptic(kind: Haptic): void {
  if (!canVibrate || !load().vibrate) return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Some browsers throw if called without a recent user gesture.
  }
}

export function setVibrate(on: boolean): void {
  load().vibrate = on;
  persist();
  if (on) haptic('tap');
}
