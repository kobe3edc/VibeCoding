import Phaser from 'phaser';
import type { ObstacleKind } from '../core/board';
import { COINS, COIN_NAMES, LEVELS, OBSTACLE_NAMES, goalText, obstaclesIn, type LevelConfig } from '../data/levels';
import { load, totalStars } from '../save';
import { unlockAudio } from '../audio';
import { takePending } from '../viewport';
import { H, NEON, SAFE, W, button, drawBackground, modal, modalBox, panel, starRow, text } from '../ui';

const NODE_GAP = 150;
const OBSTACLE_BADGE: Record<ObstacleKind, string> = { ice: 'ice2', chain: 'chain', crate: 'crate1' };

export class MapScene extends Phaser.Scene {
  private dragged = false;

  constructor() {
    super('Map');
  }

  create(): void {
    if (takePending()) this.scale.setGameSize(W, H);
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);
    const save = load();

    const top = SAFE.top;
    const before = this.children.list.length;
    button(this, 90, top + 60, 140, 64, '‹ 首页', () => this.scene.start('Menu'), { color: NEON.purple, fontSize: 28 });
    text(this, W / 2, top + 60, '关卡地图', 44);
    const starsText = text(this, W - 100, top + 60, `★ ${totalStars()}/${LEVELS.length * 3}`, 30, '#ffc93c');
    starsText.setShadow(0, 0, '#ff9a1f', 10, true, true);

    panel(this, W / 2, top + 140, 640, 64, { radius: 32 });
    const props = [
      ['hammer', save.props.hammer],
      ['shuffle', save.props.shuffle],
      ['plus5', save.props.plus5],
    ] as const;
    props.forEach(([id, n], i) => {
      const x = W / 2 - 200 + i * 200;
      this.add.image(x - 30, top + 140, `prop-${id}`).setDisplaySize(52, 52);
      text(this, x + 22, top + 140, `×${n}`, 30);
    });
    const header = this.children.list.slice(before) as unknown as Phaser.GameObjects.Components.Depth[];

    const yBottom = H - SAFE.bottom - 110;
    const yTop = top + 260;
    const positions = LEVELS.map((_, i) => ({
      x: W / 2 + Math.round(Math.sin((i * Math.PI) / 2)) * 190,
      y: yBottom - i * NODE_GAP,
    }));
    // The node strip scrolls vertically; the header stays on top.
    const strip = this.add.container(0, 0).setDepth(0);
    const maxScroll = Math.max(0, (LEVELS.length - 1) * NODE_GAP - (yBottom - yTop));
    const current = Math.min(LEVELS.length, save.unlocked) - 1;
    const clampY = (y: number) => Phaser.Math.Clamp(y, 0, maxScroll);
    strip.y = clampY(current * NODE_GAP - (yBottom - yTop) / 2);

    const path = this.add.graphics();
    strip.add(path);
    for (let i = 0; i < positions.length - 1; i++) {
      const a = positions[i];
      const b = positions[i + 1];
      const unlocked = i + 2 <= save.unlocked;
      const steps = 10;
      for (let s = 0; s < steps; s++) {
        if (s % 2) continue;
        path.lineStyle(10, unlocked ? NEON.cyan : 0x3a3366, unlocked ? 0.8 : 0.6);
        path.lineBetween(
          Phaser.Math.Linear(a.x, b.x, s / steps),
          Phaser.Math.Linear(a.y, b.y, s / steps),
          Phaser.Math.Linear(a.x, b.x, (s + 1) / steps),
          Phaser.Math.Linear(a.y, b.y, (s + 1) / steps),
        );
      }
    }

    const introduced = new Set<string>();
    LEVELS.forEach((level, i) => {
      const { x, y } = positions[i];
      const rec = save.levels[level.id];
      const unlocked = level.id <= save.unlocked;
      const isCurrent = level.id === save.unlocked && !rec;
      const node = this.add.container(x, y);
      strip.add(node);
      const g = this.add.graphics();
      const color = rec ? NEON.gold : unlocked ? NEON.pink : 0x3a3366;
      g.fillStyle(color, 0.25);
      g.fillCircle(0, 0, 54);
      g.fillStyle(unlocked ? 0x241657 : 0x1a1638, 1);
      g.fillCircle(0, 0, 44);
      g.lineStyle(6, color, 1);
      g.strokeCircle(0, 0, 44);
      node.add(g);
      if (unlocked) {
        const coin = this.add.image(0, 0, `coin-${COINS[i % COINS.length]}`).setDisplaySize(64, 64).setAlpha(0.35);
        node.add(coin);
        const num = text(this, 0, 0, `${level.id}`, 40);
        num.setStroke('#1a0b3d', 6);
        node.add(num);
      } else {
        node.add(this.add.image(0, 0, 'lock').setDisplaySize(44, 44));
      }
      if (rec) node.add(starRow(this, 0, 50, rec.stars, 30, 2));
      // Badge on the level where an obstacle first appears.
      for (const kind of obstaclesIn(level)) {
        if (introduced.has(kind)) continue;
        introduced.add(kind);
        const side = x > W / 2 ? -1 : 1;
        const bx = side * 120;
        strip.add(this.add.image(x + bx, y - 6, OBSTACLE_BADGE[kind]).setDisplaySize(54, 54).setAlpha(unlocked ? 1 : 0.6));
        strip.add(text(this, x + bx, y + 38, `新：${OBSTACLE_NAMES[kind]}`, 20, '#ffc93c'));
      }
      if (isCurrent) {
        this.tweens.add({ targets: node, scale: 1.12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        const arrow = text(this, 0, -82, '▼', 30, '#2de2e6');
        node.add(arrow);
        this.tweens.add({ targets: arrow, y: -72, duration: 400, yoyo: true, repeat: -1 });
      }
      node.setSize(110, 110).setInteractive({ useHandCursor: true });
      node.on('pointerup', () => {
        if (this.dragged) return;
        if (unlocked) this.openLevel(level);
        else this.tweens.add({ targets: node, x: x + 8, duration: 50, yoyo: true, repeat: 2 });
      });
      node.setName(`level-${level.id}`);
    });

    // Header backdrop so scrolled nodes slide under the title and props bar.
    const shade = this.add.graphics().setDepth(5);
    shade.fillStyle(0x120a2e, 0.94);
    shade.fillRect(0, 0, W, top + 190);
    shade.fillGradientStyle(0x120a2e, 0x120a2e, 0x120a2e, 0x120a2e, 0.94, 0.94, 0, 0);
    shade.fillRect(0, top + 190, W, 50);
    for (const o of header) o.setDepth(10);

    let lastY = 0;
    let downY = 0;
    let velocity = 0;
    this.dragged = false;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      downY = lastY = p.y;
      velocity = 0;
      this.dragged = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || this.children.getByName('modal')) return;
      if (Math.abs(p.y - downY) > 14) this.dragged = true;
      if (!this.dragged) return;
      velocity = p.y - lastY;
      strip.y = clampY(strip.y + velocity);
      lastY = p.y;
    });
    this.input.on('pointerup', () => {
      this.time.delayedCall(0, () => (this.dragged = false));
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      strip.y = clampY(strip.y - dy);
    });
    this.events.on('update', () => {
      if (this.input.activePointer.isDown || Math.abs(velocity) < 0.5) return;
      velocity *= 0.92;
      strip.y = clampY(strip.y + velocity);
    });
  }

  /** Test hook: scroll the map so a level node is on screen. */
  scrollToLevel(id: number): void {
    const strip = this.children.list.find((o) => o instanceof Phaser.GameObjects.Container && o.getByName(`level-${id}`)) as
      | Phaser.GameObjects.Container
      | undefined;
    const node = strip?.getByName(`level-${id}`) as Phaser.GameObjects.Container | undefined;
    if (!strip || !node) return;
    const yBottom = H - SAFE.bottom - 110;
    const yTop = SAFE.top + 260;
    const maxScroll = Math.max(0, (LEVELS.length - 1) * NODE_GAP - (yBottom - yTop));
    strip.y = Phaser.Math.Clamp((yBottom + yTop) / 2 - node.y, 0, maxScroll);
  }

  private openLevel(level: LevelConfig): void {
    const m = modal(this, 580, 640);
    const box = modalBox(m);
    const rec = load().levels[level.id];
    box.add(text(this, 0, -250, `第 ${level.id} 关`, 52));
    box.add(starRow(this, 0, -170, rec?.stars ?? 0, 60, 10));
    box.add(text(this, 0, -90, '目标', 28, '#8f86c9'));
    if (level.goal.type !== 'score') {
      const icons: { key: string; label: string }[] = [];
      if (level.goal.type === 'clear') for (const k of level.goal.kinds) icons.push({ key: OBSTACLE_BADGE[k], label: `全部${OBSTACLE_NAMES[k]}` });
      for (const it of level.goal.items ?? []) icons.push({ key: `coin-${it.coin}`, label: `${COIN_NAMES[it.coin]}×${it.count}` });
      icons.forEach((ic, i) => {
        const x = (i - (icons.length - 1) / 2) * 160;
        box.add(this.add.image(x, -20, ic.key).setDisplaySize(76, 76));
        box.add(text(this, x, 40, ic.label, 26));
      });
    } else {
      box.add(text(this, 0, 0, goalText(level.goal), 44, '#2de2e6'));
    }
    box.add(text(this, 0, 110, `步数：${level.moves}    最高分：${rec?.best ?? 0}`, 30, '#ffffff', false));
    box.add(
      button(this, 0, 200, 360, 96, '开始', () => this.scene.start('Game', { levelId: level.id }), { color: NEON.pink, fontSize: 44, name: 'btn-level-go' }),
    );
    box.add(button(this, 0, 286, 200, 60, '关闭', () => m.destroy(), { color: NEON.purple, fontSize: 26, name: 'btn-close' }));
  }
}
