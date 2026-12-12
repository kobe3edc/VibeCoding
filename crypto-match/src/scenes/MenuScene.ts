import Phaser from 'phaser';
import { COINS, LEVELS } from '../data/levels';
import { load, resetProgress, totalStars } from '../save';
import { unlockAudio } from '../audio';
import { addToggles } from '../settings';
import { takePending } from '../viewport';
import { H, MIN_H, NEON, SAFE, W, button, drawBackground, modal, modalBox, text, toast } from '../ui';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    if (takePending()) this.scale.setGameSize(W, H);
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);
    // Content is designed for 720×1280; extra height on tall phones is split above and below it.
    const oy = (H - MIN_H) / 2 + (SAFE.top - SAFE.bottom) / 2;

    for (let i = 0; i < 14; i++) {
      const coin = COINS[i % COINS.length];
      const img = this.add.image(Phaser.Math.Between(40, W - 40), Phaser.Math.Between(80, H - 80), `coin-${coin}`);
      const size = Phaser.Math.Between(50, 110);
      img.setDisplaySize(size, size).setAlpha(0.3);
      this.tweens.add({
        targets: img,
        y: img.y - Phaser.Math.Between(40, 120),
        angle: Phaser.Math.Between(-30, 30),
        duration: Phaser.Math.Between(2500, 4500),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    const title = text(this, W / 2, 290 + oy, 'CRYPTO\nMATCH', 104, '#ffffff');
    title.setLineSpacing(-10);
    title.setStroke('#ff3d9a', 6);
    title.setShadow(0, 0, '#2de2e6', 28, true, true);
    title.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 500, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, scale: 1.04, duration: 1200, delay: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const sub = text(this, W / 2, 452 + oy, '加 密 消 消 乐', 48, '#ffc93c');
    sub.setShadow(0, 0, '#ff9a1f', 16, true, true);

    const row = this.add.container(W / 2, 540 + oy);
    COINS.forEach((coin, i) => {
      const img = this.add.image((i - 2.5) * 92, 0, `coin-${coin}`).setDisplaySize(76, 76);
      row.add(img);
      this.tweens.add({ targets: img, y: -14, duration: 500, delay: i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });

    const save = load();
    const modes: { label: string; sub: string; color: number; name: string; go: () => void }[] = [
      { label: '闯关模式', sub: `★ ${totalStars()} / ${LEVELS.length * 3}`, color: NEON.pink, name: 'btn-start', go: () => this.scene.start('Map') },
      {
        label: '无尽模式',
        sub: save.modeBest.endless ? `最高 ${save.modeBest.endless} 分 · 第 ${save.endlessBestStage} 阶段` : '没有步数限制 · 障碍越来越多',
        color: NEON.purple,
        name: 'btn-endless',
        go: () => this.scene.start('Game', { mode: 'endless' }),
      },
      {
        label: '限时模式',
        sub: save.modeBest.timed ? `最高 ${save.modeBest.timed} 分` : '90 秒冲分 · 连击加时间',
        color: NEON.cyan,
        name: 'btn-timed',
        go: () => this.scene.start('Game', { mode: 'timed' }),
      },
    ];
    modes.forEach((m, i) => {
      const y = 680 + oy + i * 150;
      const b = button(this, W / 2, y, 440, 100, m.label, m.go, { color: m.color, fontSize: 44, name: m.name });
      if (i === 0) this.tweens.add({ targets: b, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      text(this, W / 2, y + 66, m.sub, 24, i === 0 ? '#ffc93c' : '#b9b3e6', false);
    });
    button(this, W / 2 - 120, 1150 + oy, 220, 76, '设置', () => this.openSettings(), { color: NEON.purple, fontSize: 32, name: 'btn-settings' });
    const rank = button(this, W / 2 + 120, 1150 + oy, 220, 76, '排行榜·敬请期待', () => undefined, { color: NEON.cyan, fontSize: 22 });
    rank.setEnabled(false);

    text(this, W / 2, H - SAFE.bottom - 40, '演示版 · 仅供体验，不涉及真实资产', 22, '#8f86c9', false);
  }

  private openSettings(): void {
    const m = modal(this, 560, 660);
    const box = modalBox(m);
    box.add(text(this, 0, -260, '设置', 48, '#ffffff'));
    const y = addToggles(this, box, -160);
    const reset = button(this, 0, y + 10, 400, 76, '重置进度', () => {
      if (reset.getData('armed')) {
        resetProgress();
        toast(this, '进度已重置');
        m.destroy();
        this.scene.restart();
      } else {
        reset.setData('armed', true).setLabel('再点一次确认重置');
      }
    }, { color: 0xc0392b, fontSize: 30 });
    const close = button(this, 0, 250, 260, 76, '关闭', () => m.destroy(), { color: NEON.pink, name: 'btn-close' });
    box.add([reset, close]);
  }
}
