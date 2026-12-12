import Phaser from 'phaser';
import { COINS } from '../data/levels';
import { NEON } from '../ui';
import { hideBoot, setBootProgress } from '../boot-screen';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.on('progress', (p: number) => setBootProgress(0.4 + p * 0.55));
    for (const coin of COINS) this.load.image(`coin-${coin}`, `assets/coins/${coin}.webp`);
    for (const prop of ['hammer', 'shuffle', 'plus5']) this.load.image(`prop-${prop}`, `assets/props/${prop}.webp`);
  }

  create(): void {
    this.makeTextures();
    setBootProgress(1);
    this.scene.start('Menu');
    hideBoot();
  }

  private makeTextures(): void {
    const g = this.make.graphics({}, false);

    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 8);
    g.generateTexture('spark', 16, 16);

    const star = (cx: number, cy: number, outer: number, inner: number) => {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
      return pts;
    };
    g.clear();
    g.fillStyle(0xffc93c, 1);
    g.fillPoints(star(64, 66, 60, 26), true);
    g.fillStyle(0xfff2a8, 1);
    g.fillPoints(star(64, 62, 36, 15), true);
    g.lineStyle(5, 0xff8a00, 1);
    g.strokePoints(star(64, 66, 60, 26), true);
    g.generateTexture('star', 128, 128);

    g.clear();
    g.fillStyle(0x2a2450, 1);
    g.fillPoints(star(64, 66, 60, 26), true);
    g.lineStyle(5, 0x4b4580, 1);
    g.strokePoints(star(64, 66, 60, 26), true);
    g.generateTexture('starOff', 128, 128);

    // Striped (line) overlays: a bright beam with arrow heads.
    const S = 128;
    g.clear();
    g.fillStyle(0xffffff, 0.25);
    g.fillRoundedRect(6, S / 2 - 22, S - 12, 44, 22);
    g.fillStyle(0xffffff, 0.95);
    g.fillRoundedRect(18, S / 2 - 7, S - 36, 14, 7);
    g.fillTriangle(2, S / 2, 24, S / 2 - 18, 24, S / 2 + 18);
    g.fillTriangle(S - 2, S / 2, S - 24, S / 2 - 18, S - 24, S / 2 + 18);
    g.generateTexture('ovLine', S, S);

    g.clear();
    g.lineStyle(10, 0xffffff, 0.35);
    g.strokeCircle(S / 2, S / 2, 56);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeCircle(S / 2, S / 2, 56);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.fillStyle(i % 2 ? 0xffc93c : 0xff3d9a, 1);
      g.fillCircle(S / 2 + Math.cos(a) * 56, S / 2 + Math.sin(a) * 56, 9);
    }
    g.generateTexture('ovBomb', S, S);

    g.clear();
    g.lineStyle(4, 0xffffff, 1);
    g.strokeRoundedRect(4, 4, 92, 92, 18);
    g.lineStyle(10, NEON.cyan, 0.35);
    g.strokeRoundedRect(4, 4, 92, 92, 18);
    g.generateTexture('select', 100, 100);

    // Lock glyph for map nodes.
    g.clear();
    g.lineStyle(8, 0xb9b3e6, 1);
    g.beginPath();
    g.arc(32, 28, 14, Math.PI, 0);
    g.strokePath();
    g.lineBetween(18, 28, 18, 34);
    g.lineBetween(46, 28, 46, 34);
    g.fillStyle(0xb9b3e6, 1);
    g.fillRoundedRect(10, 32, 44, 30, 6);
    g.fillStyle(0x2a2450, 1);
    g.fillCircle(32, 45, 5);
    g.fillRect(30, 45, 4, 9);
    g.generateTexture('lock', 64, 64);

    // Fingertip marker for the tutorial.
    g.clear();
    g.fillStyle(0xffffff, 0.22);
    g.fillCircle(40, 40, 38);
    g.lineStyle(4, NEON.cyan, 1);
    g.strokeCircle(40, 40, 30);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(40, 40, 20);
    g.generateTexture('touch', 80, 80);
    g.destroy();

    // Rainbow tile: conic gradient orb.
    const tex = this.textures.createCanvas('rainbow', 160, 160)!;
    const ctx = tex.getContext();
    const cx = 80;
    const cols = ['#ff3d7f', '#ff9a1f', '#ffd400', '#27e07a', '#2de2e6', '#8a6bff', '#ff3d7f'];
    for (let i = 0; i < 360; i += 2) {
      const a0 = (i * Math.PI) / 180;
      const a1 = ((i + 3) * Math.PI) / 180;
      const t = (i / 360) * (cols.length - 1);
      const idx = Math.floor(t);
      ctx.fillStyle = Phaser.Display.Color.ObjectToColor(
        Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.HexStringToColor(cols[idx]),
          Phaser.Display.Color.HexStringToColor(cols[idx + 1]),
          100,
          (t - idx) * 100,
        ),
      ).rgba;
      ctx.beginPath();
      ctx.moveTo(cx, cx);
      ctx.arc(cx, cx, 66, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    const grad = ctx.createRadialGradient(cx, cx, 4, cx, cx, 66);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cx, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cx, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(cx, cx, 74, 0, Math.PI * 2);
    ctx.stroke();
    tex.refresh();
  }
}
