import Phaser from 'phaser';
import { COINS, LEVELS } from '../data/levels';
import { load, resetProgress, totalStars } from '../save';
import { setMusic, setSfx, unlockAudio } from '../audio';
import { H, NEON, W, button, drawBackground, modal, modalBox, text, toast } from '../ui';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);

    for (let i = 0; i < 14; i++) {
      const coin = COINS[i % COINS.length];
      const img = this.add.image(Phaser.Math.Between(40, W - 40), Phaser.Math.Between(80, H - 80), `coin-${coin}`);
      const size = Phaser.Math.Between(50, 110);
      img.setDisplaySize(size, size).setAlpha(0.35);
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

    const title = text(this, W / 2, 330, 'CRYPTO\nMATCH', 104, '#ffffff');
    title.setLineSpacing(-10);
    title.setStroke('#ff3d9a', 6);
    title.setShadow(0, 0, '#2de2e6', 28, true, true);
    this.tweens.add({ targets: title, scale: 1.04, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const sub = text(this, W / 2, 500, '加 密 消 消 乐', 48, '#ffc93c');
    sub.setShadow(0, 0, '#ff9a1f', 16, true, true);

    const row = this.add.container(W / 2, 600);
    COINS.forEach((coin, i) => {
      const img = this.add.image((i - 2.5) * 92, 0, `coin-${coin}`).setDisplaySize(76, 76);
      row.add(img);
      this.tweens.add({ targets: img, y: -14, duration: 500, delay: i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });

    button(this, W / 2, 790, 420, 110, '开始游戏', () => this.scene.start('Map'), { color: NEON.pink, fontSize: 48 });
    button(this, W / 2, 930, 420, 90, '设置', () => this.openSettings(), { color: NEON.purple, fontSize: 38 });
    const rank = button(this, W / 2, 1050, 420, 90, '排行榜（即将上线）', () => undefined, { color: NEON.cyan, fontSize: 32 });
    rank.setEnabled(false);

    text(this, W / 2, 1160, `已获得 ★ ${totalStars()} / ${LEVELS.length * 3}`, 30, '#ffc93c');
    text(this, W / 2, 1220, '演示版 · 仅供体验，不涉及真实资产', 22, '#8f86c9', false);
  }

  private openSettings(): void {
    const m = modal(this, 560, 600);
    const box = modalBox(m);
    const save = load();
    box.add(text(this, 0, -230, '设置', 48, '#ffffff'));
    const sfxBtn = button(this, 0, -110, 400, 90, '', () => {
      setSfx(!save.sfx);
      refresh();
    }, { color: NEON.cyan });
    const musicBtn = button(this, 0, 10, 400, 90, '', () => {
      setMusic(!save.music);
      refresh();
    }, { color: NEON.purple });
    const reset = button(this, 0, 130, 400, 80, '重置进度', () => {
      if (reset.getData('armed')) {
        resetProgress();
        toast(this, '进度已重置');
        m.destroy();
        this.scene.restart();
      } else {
        reset.setData('armed', true).setLabel('再点一次确认重置');
      }
    }, { color: 0xc0392b, fontSize: 30 });
    const close = button(this, 0, 240, 260, 80, '关闭', () => m.destroy(), { color: NEON.pink });
    const refresh = () => {
      sfxBtn.setLabel(`音效：${save.sfx ? '开' : '关'}`);
      musicBtn.setLabel(`音乐：${save.music ? '开' : '关'}`);
    };
    refresh();
    box.add([sfxBtn, musicBtn, reset, close]);
  }
}
