// Logical game size: width is fixed, height stretches with the phone's aspect ratio so tall
// screens are filled instead of letterboxed. Safe-area insets are converted to game units.
export const W = 720;
export const MIN_H = 1280;
const MAX_H = 1720;

export let H = MIN_H;
export const SAFE = { top: 0, bottom: 0 };

interface Measure {
  h: number;
  top: number;
  bottom: number;
}

function probe(): HTMLElement {
  let el = document.getElementById('safe-probe');
  if (!el) {
    el = document.createElement('div');
    el.id = 'safe-probe';
    el.style.cssText =
      'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
    document.body.appendChild(el);
  }
  return el;
}

export function measure(): Measure {
  const vw = window.innerWidth || W;
  const vh = window.innerHeight || MIN_H;
  const h = Math.round(Math.min(MAX_H, Math.max(MIN_H, (W * vh) / vw)));
  const style = getComputedStyle(probe());
  const unitsPerPx = Math.max(W / vw, h / vh);
  return {
    h,
    top: Math.round((parseFloat(style.paddingTop) || 0) * unitsPerPx),
    bottom: Math.round((parseFloat(style.paddingBottom) || 0) * unitsPerPx),
  };
}

export function apply(m: Measure): void {
  H = m.h;
  SAFE.top = m.top;
  SAFE.bottom = m.bottom;
}

let pending: Measure | null = null;

/** Records a new measurement if it differs enough to be worth a relayout. */
export function queueResize(): boolean {
  const m = measure();
  const differs = Math.abs(m.h - H) > 40 || m.top !== SAFE.top || m.bottom !== SAFE.bottom;
  pending = differs ? m : null;
  return differs;
}

/** Applies a queued measurement; returns true if the game size changed. */
export function takePending(): boolean {
  if (!pending) return false;
  apply(pending);
  pending = null;
  return true;
}
