import Phaser from 'phaser';
import { COINS, LEVELS, goalText, type LevelConfig } from '../data/levels';
import { load, totalStars } from '../save';
import { unlockAudio } from '../audio';
import { takePending } from '../viewport';
import { H, NEON, SAFE, W, button, drawBackground, modal, modalBox, panel, starRow, text } from '../ui';

export class MapScene extends Phaser.Scene {
  constructor() {
    super('Map');
  }

  create(): void {
    if (takePending()) this.scale.setGameSize(W, H);
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);
    const save = load();

    const top = SAFE.top;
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

    const yBottom = H - SAFE.bottom - 110;
    const yTop = top + 280;
    const stepY = (yBottom - yTop) / (LEVELS.length - 1);
    const positions = LEVELS.map((_, i) => ({
      x: W / 2 + Math.round(Math.sin((i * Math.PI) / 2)) * 190,
      y: yBottom - i * stepY,
    }));

    const path = this.add.graphics();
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

    LEVELS.forEach((level, i) => {
      const { x, y } = positions[i];
      const rec = save.levels[level.id];
      const unlocked = level.id <= save.unlocked;
      const current = unlocked && !rec;
      const node = this.add.container(x, y);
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
      if (current) {
        this.tweens.add({ targets: node, scale: 1.12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        const arrow = text(this, 0, -82, '▼', 30, '#2de2e6');
        node.add(arrow);
        this.tweens.add({ targets: arrow, y: -72, duration: 400, yoyo: true, repeat: -1 });
      }
      node.setSize(110, 110).setInteractive({ useHandCursor: true });
      node.on('pointerup', () => {
        if (unlocked) this.openLevel(level);
        else this.tweens.add({ targets: node, x: x + 8, duration: 50, yoyo: true, repeat: 2 });
      });
      node.setName(`level-${level.id}`);
    });
  }

  private openLevel(level: LevelConfig): void {
    const m = modal(this, 580, 640);
    const box = modalBox(m);
    const rec = load().levels[level.id];
    box.add(text(this, 0, -250, `第 ${level.id} 关`, 52));
    box.add(starRow(this, 0, -170, rec?.stars ?? 0, 60, 10));
    box.add(text(this, 0, -90, '目标', 28, '#8f86c9'));
    if (level.goal.type === 'collect') {
      const items = level.goal.items;
      items.forEach((it, i) => {
        const x = (i - (items.length - 1) / 2) * 140;
        box.add(this.add.image(x, -20, `coin-${it.coin}`).setDisplaySize(76, 76));
        box.add(text(this, x, 40, `×${it.count}`, 32));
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
