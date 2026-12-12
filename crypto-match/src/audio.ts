import { load, persist } from './save';

// All sounds are synthesized with WebAudio, so there are no audio assets to load.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: number | null = null;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.12;
  musicGain.connect(master);
  return ctx;
}

/** Browsers only allow audio after a user gesture; call from the first pointerdown. */
export function unlockAudio(): void {
  const c = ensure();
  if (c && c.state === 'suspended') void c.resume();
  if (load().music) startMusic();
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; delay?: number; slideTo?: number; dest?: AudioNode } = {}): void {
  const c = ensure();
  if (!c || !master) return;
  const t0 = c.currentTime + (opts.delay ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.3, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(opts.dest ?? master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, vol = 0.3, delay = 0): void {
  const c = ensure();
  if (!c || !master) return;
  const t0 = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

export type Sfx = 'swap' | 'invalid' | 'match' | 'special' | 'line' | 'bomb' | 'rainbow' | 'win' | 'lose' | 'click' | 'hammer' | 'shuffle' | 'star' | 'prop';

export function play(name: Sfx, combo = 1): void {
  if (!load().sfx) return;
  const step = Math.min(combo - 1, 8);
  switch (name) {
    case 'swap':
      tone(520, 0.08, { type: 'triangle', vol: 0.15, slideTo: 700 });
      break;
    case 'invalid':
      tone(220, 0.12, { type: 'square', vol: 0.08 });
      tone(180, 0.14, { type: 'square', vol: 0.08, delay: 0.1 });
      break;
    case 'match': {
      const base = 523 * Math.pow(2, step / 12) * (1 + step * 0.06);
      tone(base, 0.15, { type: 'triangle', vol: 0.25 });
      tone(base * 1.5, 0.18, { type: 'sine', vol: 0.15, delay: 0.04 });
      break;
    }
    case 'special':
      [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.2, delay: i * 0.05 }));
      break;
    case 'line':
      tone(1400, 0.3, { type: 'sawtooth', vol: 0.12, slideTo: 200 });
      break;
    case 'bomb':
      noise(0.45, 0.6);
      tone(120, 0.4, { type: 'sine', vol: 0.5, slideTo: 40 });
      break;
    case 'rainbow':
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.2, { type: 'sine', vol: 0.18, delay: i * 0.04 }));
      break;
    case 'hammer':
      noise(0.2, 0.5);
      tone(300, 0.15, { type: 'square', vol: 0.15, slideTo: 90 });
      break;
    case 'shuffle':
      for (let i = 0; i < 6; i++) tone(400 + i * 90, 0.06, { type: 'triangle', vol: 0.12, delay: i * 0.05 });
      break;
    case 'prop':
      tone(880, 0.1, { type: 'sine', vol: 0.2 });
      tone(1320, 0.15, { type: 'sine', vol: 0.2, delay: 0.08 });
      break;
    case 'star':
      tone(1046 + combo * 220, 0.25, { type: 'triangle', vol: 0.25 });
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.25, delay: i * 0.12 }));
      tone(1568, 0.6, { type: 'sine', vol: 0.2, delay: 0.5 });
      break;
    case 'lose':
      [392, 349, 311, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.22, delay: i * 0.18 }));
      break;
    case 'click':
      tone(900, 0.05, { type: 'sine', vol: 0.15 });
      break;
  }
}

const MELODY = [0, 4, 7, 11, 12, 11, 7, 4, -3, 0, 4, 7, 9, 7, 4, 0];
const ROOTS = [220, 220, 174.6, 196];

export function startMusic(): void {
  const c = ensure();
  if (!c || musicTimer !== null) return;
  let i = 0;
  const beat = 0.28;
  const tick = () => {
    if (!musicGain || ctx?.state !== 'running') return;
    const root = ROOTS[Math.floor(i / 16) % ROOTS.length];
    tone(root * Math.pow(2, MELODY[i % 16] / 12) * 2, beat * 0.9, { type: 'triangle', vol: 0.5, dest: musicGain });
    if (i % 4 === 0) tone(root / 2, beat * 3.5, { type: 'sine', vol: 0.7, dest: musicGain });
    i++;
  };
  musicTimer = window.setInterval(tick, beat * 1000);
}

export function suspendAudio(): void {
  if (ctx && ctx.state === 'running') void ctx.suspend();
}

export function resumeAudio(): void {
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

export function stopMusic(): void {
  if (musicTimer !== null) window.clearInterval(musicTimer);
  musicTimer = null;
}

export function setSfx(on: boolean): void {
  load().sfx = on;
  persist();
}

export function setMusic(on: boolean): void {
  load().music = on;
  persist();
  if (on) startMusic();
  else stopMusic();
}
