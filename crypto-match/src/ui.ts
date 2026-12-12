import Phaser from 'phaser';
import { play } from './audio';
import { haptic } from './haptics';
import { H, W } from './viewport';

export { W, H, SAFE, MIN_H } from './viewport';
export const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC","WenQuanYi Micro Hei",sans-serif';

export const NEON = {
  cyan: 0x2de2e6,
  pink: 0xff3d9a,
  purple: 0x8a5cff,
  gold: 0xffc93c,
  green: 0x27e07a,
  panel: 0x161033,
  panelStroke: 0x4b3bb0,
};

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size = 32, color = '#ffffff', bold = true): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: bold ? 'bold' : 'normal',
      align: 'center',
    })
    .setOrigin(0.5)
    .setResolution(2);
}

export function drawBackground(scene: Phaser.Scene): void {
  const g = scene.add.graphics();
  g.fillGradientStyle(0x0b0620, 0x0b0620, 0x1a0b3d, 0x07142e, 1);
  g.fillRect(0, 0, W, H);
  g.lineStyle(1, 0x3b2a8a, 0.25);
  for (let x = 0; x <= W; x += 48) g.lineBetween(x, 0, x, H);
  for (let y = 0; y <= H; y += 48) g.lineBetween(0, y, W, y);
  const glows: [number, number, number, number][] = [
    [120, 200, 220, NEON.purple],
    [620, H * 0.42, 260, NEON.cyan],
    [160, H - 180, 240, NEON.pink],
  ];
  for (const [x, y, r, color] of glows) {
    for (let i = 6; i > 0; i--) {
      g.fillStyle(color, 0.018);
      g.fillCircle(x, y, (r * i) / 6);
    }
  }
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { fill?: number; alpha?: number; stroke?: number; radius?: number } = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const radius = opts.radius ?? 24;
  g.fillStyle(opts.fill ?? NEON.panel, opts.alpha ?? 0.85);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, radius);
  g.lineStyle(3, opts.stroke ?? NEON.panelStroke, 0.9);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, radius);
  return g;
}

export interface Button extends Phaser.GameObjects.Container {
  setEnabled(on: boolean): Button;
  setLabel(s: string): Button;
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: { color?: number; fontSize?: number; textColor?: string; name?: string } = {},
): Button {
  const color = opts.color ?? NEON.pink;
  const c = scene.add.container(x, y) as Button;
  const g = scene.add.graphics();
  const draw = (enabled: boolean) => {
    g.clear();
    const col = enabled ? color : 0x4a4560;
    g.fillStyle(col, 0.25);
    g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, h / 2 + 4);
    g.fillStyle(col, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0xffffff, 0.18);
    g.fillRoundedRect(-w / 2 + 8, -h / 2 + 4, w - 16, h * 0.4, h * 0.2);
  };
  draw(true);
  const t = text(scene, 0, 0, label, opts.fontSize ?? Math.round(h * 0.42), opts.textColor ?? '#ffffff');
  t.setShadow(0, 2, 'rgba(0,0,0,0.35)', 4);
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  if (opts.name) c.setName(opts.name);
  let enabled = true;
  c.on('pointerdown', () => {
    if (!enabled) return;
    scene.tweens.add({ targets: c, scale: 0.94, duration: 60, yoyo: true });
  });
  c.on('pointerup', () => {
    if (!enabled) return;
    play('click');
    haptic('tap');
    onClick();
  });
  c.setEnabled = (on: boolean) => {
    enabled = on;
    draw(on);
    t.setAlpha(on ? 1 : 0.6);
    return c;
  };
  c.setLabel = (s: string) => {
    t.setText(s);
    return c;
  };
  return c;
}

/** Full-screen dimmed overlay that swallows input; returns a container centred on screen. */
export function modal(scene: Phaser.Scene, w: number, h: number, depth = 1000): Phaser.GameObjects.Container {
  const root = scene.add.container(0, 0).setDepth(depth).setName('modal');
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setInteractive();
  const box = scene.add.container(W / 2, H / 2);
  const bg = panel(scene, 0, 0, w, h, { fill: 0x1b1240, alpha: 0.97, stroke: NEON.cyan, radius: 32 });
  box.add(bg);
  root.add([dim, box]);
  box.setScale(0.7).setAlpha(0);
  scene.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
  (root as Phaser.GameObjects.Container & { box: Phaser.GameObjects.Container }).box = box;
  return root;
}

export function modalBox(m: Phaser.GameObjects.Container): Phaser.GameObjects.Container {
  return (m as Phaser.GameObjects.Container & { box: Phaser.GameObjects.Container }).box;
}

export function toast(scene: Phaser.Scene, msg: string, y = H / 2, color = '#ffffff'): void {
  const t = text(scene, W / 2, y, msg, 40, color).setDepth(900);
  t.setStroke('#1a0b3d', 8);
  t.setShadow(0, 0, '#ff3d9a', 16, true, true);
  t.setScale(0.5).setAlpha(0);
  scene.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 180, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: t, y: y - 60, alpha: 0, delay: 900, duration: 400, onComplete: () => t.destroy() });
}

export function starRow(scene: Phaser.Scene, x: number, y: number, count: number, size = 36, gap = 6): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  for (let i = 0; i < 3; i++) {
    const img = scene.add.image((i - 1) * (size + gap), i === 1 ? -size * 0.15 : 0, i < count ? 'star' : 'starOff');
    img.setDisplaySize(size, size);
    c.add(img);
  }
  return c;
}

export function tweenP(scene: Phaser.Scene, config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
  return new Promise((resolve) => {
    scene.tweens.add({ ...config, onComplete: () => resolve() });
  });
}

export function wait(scene: Phaser.Scene, ms: number): Promise<void> {
  return new Promise((resolve) => scene.time.delayedCall(ms, resolve));
}
