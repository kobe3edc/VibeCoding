import Phaser from 'phaser';
import { Board, type Pos, type Special, type Step, type Tile } from '../core/board';
import { COINS, COIN_COLORS, COIN_NAMES, LEVELS, PROP_NAMES, goalText, type LevelConfig, type PropId } from '../data/levels';
import { load, persist, recordWin, useProp } from '../save';
import { play, unlockAudio } from '../audio';
import { haptic } from '../haptics';
import { addToggles } from '../settings';
import { takePending } from '../viewport';
import { H, NEON, SAFE, W, button, drawBackground, modal, modalBox, panel, starRow, text, toast, tweenP, wait } from '../ui';

const ROWS = 8;
const COLS = 8;
const CELL = 84;
const MOVE_BONUS = 150;
const MAX_FLYERS_PER_STEP = 12;

type TileView = Phaser.GameObjects.Container;

const SPECIAL_LABEL: Record<Special, string> = {
  none: '',
  lineH: '直线消除！',
  lineV: '直线消除！',
  bomb: '炸弹！',
  rainbow: '彩虹币！',
};

export class GameScene extends Phaser.Scene {
  private level!: LevelConfig;
  private board!: Board;
  private views = new Map<number, TileView>();
  private layer!: Phaser.GameObjects.Container;
  private fx!: Phaser.GameObjects.Container;
  private emitters = new Map<number, Phaser.GameObjects.Particles.ParticleEmitter>();
  private sparkle!: Phaser.GameObjects.Particles.ParticleEmitter;

  private bx = 0;
  private by = 0;
  private top = 0;
  private bottom = 0;

  private movesLeft = 0;
  private score = 0;
  private shownScore = 0;
  private collected: number[] = [];
  private busy = false;
  private ended = false;
  private paused = false;
  private scoreGoalAnnounced = false;
  private lowMovesWarned = false;
  private hammerMode = false;

  private selected: Pos | null = null;
  private selectRect!: Phaser.GameObjects.Image;
  private dragStart: { x: number; y: number; cell: Pos } | null = null;
  private hintTimer?: Phaser.Time.TimerEvent;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private tutorial: Phaser.GameObjects.GameObject[] = [];
  private pauseModal: Phaser.GameObjects.Container | null = null;

  private movesText!: Phaser.GameObjects.Text;
  private movesRing!: Phaser.GameObjects.Graphics;
  private movesPulse?: Phaser.Tweens.Tween;
  private scoreText!: Phaser.GameObjects.Text;
  private scoreTween?: Phaser.Tweens.Tween;
  private progressBar!: Phaser.GameObjects.Graphics;
  private progressStars: Phaser.GameObjects.Image[] = [];
  private goalIcons: Phaser.GameObjects.Image[] = [];
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private goalBars: Phaser.GameObjects.Graphics[] = [];
  private goalChecks: Phaser.GameObjects.Text[] = [];
  private goalDone: boolean[] = [];
  private propButtons: Partial<Record<PropId, { badge: Phaser.GameObjects.Text; frame: Phaser.GameObjects.Graphics }>> = {};

  constructor() {
    super('Game');
  }

  init(data: { levelId: number }): void {
    this.level = LEVELS.find((l) => l.id === data.levelId) ?? LEVELS[0];
    this.views = new Map();
    this.emitters = new Map();
    this.movesLeft = this.level.moves;
    this.score = 0;
    this.shownScore = 0;
    this.collected = new Array(COINS.length).fill(0);
    this.busy = true;
    this.ended = false;
    this.paused = false;
    this.scoreGoalAnnounced = false;
    this.lowMovesWarned = false;
    this.hammerMode = false;
    this.selected = null;
    this.dragStart = null;
    this.hintTweens = [];
    this.tutorial = [];
    this.pauseModal = null;
    this.goalIcons = [];
    this.goalTexts = [];
    this.goalBars = [];
    this.goalChecks = [];
    this.goalDone = [];
    this.progressStars = [];
    this.propButtons = {};
    this.movesPulse = undefined;
    this.scoreTween = undefined;
  }

  create(): void {
    if (takePending()) this.scale.setGameSize(W, H);
    this.computeLayout();
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);
    this.board = new Board(ROWS, COLS, this.level.colors);

    this.buildTopBar();
    this.buildHud();
    this.buildBoard();
    this.buildProps();

    this.renderAll(true);
    void this.intro();

    const onHidden = () => {
      if (!this.ended && !this.paused && this.scene.isActive()) this.openPause();
    };
    this.game.events.on('app-hidden', onHidden);
    this.events.once('shutdown', () => this.game.events.off('app-hidden', onHidden));
    if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') (window as unknown as { __game?: GameScene }).__game = this;
  }

  // ---------- layout ----------

  private computeLayout(): void {
    this.top = SAFE.top;
    this.bottom = H - SAFE.bottom;
    const boardH = ROWS * CELL;
    const areaTop = this.top + 300;
    const areaBottom = this.bottom - 195;
    this.bx = (W - COLS * CELL) / 2;
    this.by = Math.round(areaTop + Math.max(0, (areaBottom - areaTop - boardH) / 2));
  }

  private buildTopBar(): void {
    const y = this.top + 50;
    const title = text(this, W / 2, y, `第 ${this.level.id} 关`, 44);
    title.setShadow(0, 0, '#ff3d9a', 14, true, true);
    const best = load().levels[this.level.id]?.best;
    text(this, 40, y, best ? `最高 ${best}` : '首次挑战', 24, '#8f86c9', false).setOrigin(0, 0.5);
    button(this, W - 70, y, 92, 64, 'Ⅱ', () => this.openPause(), { color: NEON.purple, fontSize: 30, name: 'btn-pause' });
  }

  private buildHud(): void {
    const y = this.top + 190;
    panel(this, W / 2, y, 672, 176);
    const div = this.add.graphics();
    div.lineStyle(2, NEON.panelStroke, 0.6);
    div.lineBetween(190, y - 70, 190, y + 70);
    div.lineBetween(462, y - 70, 462, y + 70);

    this.movesRing = this.add.graphics();
    text(this, 106, y - 36, '剩余步数', 20, '#8f86c9');
    this.movesText = text(this, 106, y + 14, `${this.movesLeft}`, 58, '#2de2e6');
    this.movesText.setShadow(0, 0, '#2de2e6', 12, true, true);

    text(this, 326, y - 60, '分数', 22, '#8f86c9');
    this.scoreText = text(this, 326, y - 12, '0', 44);
    this.progressBar = this.add.graphics();
    const [, , s3] = this.level.stars;
    this.level.stars.forEach((s) => {
      const x = 216 + (220 * s) / s3;
      this.progressStars.push(this.add.image(x, y + 46, 'starOff').setDisplaySize(32, 32).setDepth(2));
    });

    text(this, 579, y - 60, '目标', 22, '#8f86c9');
    const goal = this.level.goal;
    if (goal.type === 'collect') {
      goal.items.forEach((it, i) => {
        const x = 579 + (i - (goal.items.length - 1) / 2) * 72;
        this.goalIcons.push(this.add.image(x, y - 8, `coin-${it.coin}`).setDisplaySize(54, 54).setDepth(3));
        this.goalTexts.push(text(this, x, y + 38, `${it.count}`, 26));
        this.goalBars.push(this.add.graphics());
        const check = text(this, x + 18, y + 6, '✓', 34, '#27e07a').setVisible(false).setDepth(4);
        check.setStroke('#0b0620', 6);
        this.goalChecks.push(check);
        this.goalDone.push(false);
      });
    } else {
      this.goalTexts.push(text(this, 579, y - 8, `${goal.target}`, 40, '#ffc93c'));
      this.goalTexts.push(text(this, 579, y + 40, '', 22, '#8f86c9'));
      this.goalBars.push(this.add.graphics());
      this.goalDone.push(false);
    }
    this.updateHud();
  }

  private buildBoard(): void {
    const { bx, by } = this;
    const g = this.add.graphics();
    g.fillStyle(0x0d0827, 0.88);
    g.fillRoundedRect(bx - 12, by - 12, COLS * CELL + 24, ROWS * CELL + 24, 26);
    g.lineStyle(4, NEON.purple, 0.9);
    g.strokeRoundedRect(bx - 12, by - 12, COLS * CELL + 24, ROWS * CELL + 24, 26);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        g.fillStyle((r + c) % 2 ? 0x1f1650 : 0x2a1f66, 0.75);
        g.fillRoundedRect(bx + c * CELL + 3, by + r * CELL + 3, CELL - 6, CELL - 6, 14);
      }
    }

    this.layer = this.add.container(0, 0);
    const maskShape = this.make.graphics({}, false);
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(bx - 8, by - 8, COLS * CELL + 16, ROWS * CELL + 16);
    this.layer.setMask(maskShape.createGeometryMask());
    this.fx = this.add.container(0, 0).setDepth(50);

    this.selectRect = this.add.image(0, 0, 'select').setDisplaySize(CELL, CELL).setVisible(false).setDepth(40);
    this.tweens.add({ targets: this.selectRect, alpha: 0.5, duration: 400, yoyo: true, repeat: -1 });

    for (const coin of COINS) {
      const em = this.add.particles(0, 0, 'spark', {
        speed: { min: 140, max: 420 },
        lifespan: { min: 280, max: 560 },
        scale: { start: 0.8, end: 0 },
        alpha: { start: 1, end: 0 },
        gravityY: 500,
        tint: [COIN_COLORS[coin], 0xffffff],
        blendMode: 'ADD',
        emitting: false,
      });
      em.setDepth(60);
      this.emitters.set(COINS.indexOf(coin), em);
    }
    this.sparkle = this.add.particles(0, 0, 'star', {
      speed: { min: 60, max: 220 },
      lifespan: { min: 400, max: 700 },
      scale: { start: 0.2, end: 0 },
      rotate: { min: 0, max: 360 },
      alpha: { start: 1, end: 0 },
      emitting: false,
    });
    this.sparkle.setDepth(61);

    const zone = this.add.zone(bx, by, COLS * CELL, ROWS * CELL).setOrigin(0).setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
  }

  private buildProps(): void {
    const ids: PropId[] = ['hammer', 'shuffle', 'plus5'];
    const y = this.bottom - 96;
    ids.forEach((id, i) => {
      const x = 130 + i * 230;
      const c = this.add.container(x, y);
      const frame = this.add.graphics();
      c.add(frame);
      c.add(this.add.image(0, -18, `prop-${id}`).setDisplaySize(86, 86));
      c.add(text(this, 0, 50, PROP_NAMES[id], 26));
      const badge = text(this, 62, -58, '0', 24);
      badge.setBackgroundColor('#ff3d9a').setPadding(10, 2, 10, 2);
      c.add(badge);
      c.setSize(190, 150).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.93, duration: 60, yoyo: true }));
      c.on('pointerup', () => this.onProp(id));
      c.setName(`prop-${id}`);
      this.propButtons[id] = { badge, frame };
    });
    this.refreshProps();
  }

  private refreshProps(): void {
    const save = load();
    for (const [id, v] of Object.entries(this.propButtons) as [PropId, { badge: Phaser.GameObjects.Text; frame: Phaser.GameObjects.Graphics }][]) {
      v.badge.setText(`${save.props[id]}`);
      v.badge.setBackgroundColor(save.props[id] > 0 ? '#ff3d9a' : '#4a4560');
      const active = id === 'hammer' && this.hammerMode;
      v.frame.clear();
      v.frame.fillStyle(active ? 0x3d2a8a : NEON.panel, 0.9);
      v.frame.fillRoundedRect(-95, -75, 190, 150, 24);
      v.frame.lineStyle(active ? 6 : 3, active ? NEON.gold : NEON.panelStroke, 1);
      v.frame.strokeRoundedRect(-95, -75, 190, 150, 24);
    }
  }

  // ---------- rendering ----------

  private cellXY(r: number, c: number): { x: number; y: number } {
    return { x: this.bx + c * CELL + CELL / 2, y: this.by + r * CELL + CELL / 2 };
  }

  /** Test hook: game-space centre of a cell. */
  cellCenter(r: number, c: number): { x: number; y: number } {
    return this.cellXY(r, c);
  }

  private makeView(tile: Tile, r: number, c: number): TileView {
    const { x, y } = this.cellXY(r, c);
    const v = this.add.container(x, y);
    const size = CELL * 0.86;
    if (tile.special === 'rainbow') {
      const img = this.add.image(0, 0, 'rainbow').setDisplaySize(size, size);
      v.add(img);
      this.tweens.add({ targets: img, angle: 360, duration: 3000, repeat: -1 });
    } else {
      v.add(this.add.image(0, 0, `coin-${COINS[tile.color]}`).setDisplaySize(size, size));
      if (tile.special === 'lineH' || tile.special === 'lineV') {
        const ov = this.add.image(0, 0, 'ovLine').setDisplaySize(CELL * 0.95, CELL * 0.95).setBlendMode('ADD');
        if (tile.special === 'lineV') ov.setAngle(90);
        v.add(ov);
        this.tweens.add({ targets: ov, alpha: 0.45, duration: 380, yoyo: true, repeat: -1 });
      } else if (tile.special === 'bomb') {
        const ov = this.add.image(0, 0, 'ovBomb').setDisplaySize(CELL * 0.98, CELL * 0.98);
        v.add(ov);
        this.tweens.add({ targets: ov, angle: 360, duration: 2400, repeat: -1 });
        this.tweens.add({ targets: ov, scale: ov.scale * 1.1, duration: 420, yoyo: true, repeat: -1 });
      }
    }
    this.layer.add(v);
    this.views.set(tile.id, v);
    return v;
  }

  private renderAll(intro = false): void {
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.board.get(r, c);
        if (!t) continue;
        const v = this.makeView(t, r, c);
        if (intro) {
          const y = v.y;
          v.y = y - ROWS * CELL - 40;
          this.tweens.add({ targets: v, y, duration: 520, delay: (ROWS - r) * 45 + c * 18, ease: 'Bounce.easeOut' });
        }
      }
    }
  }

  private updateHud(): void {
    const hudY = this.top + 190;
    this.movesText.setText(`${this.movesLeft}`);
    const low = this.movesLeft <= 5;
    this.movesText.setColor(low ? '#ff3d7f' : '#2de2e6');
    this.movesText.setShadow(0, 0, low ? '#ff3d7f' : '#2de2e6', 12, true, true);
    this.movesRing.clear();
    this.movesRing.lineStyle(6, low ? 0xff3d7f : NEON.cyan, 0.9);
    this.movesRing.strokeCircle(106, hudY, 70);
    const frac = Math.max(0, Math.min(1, this.movesLeft / this.level.moves));
    this.movesRing.lineStyle(6, 0xffffff, 0.5);
    this.movesRing.beginPath();
    this.movesRing.arc(106, hudY, 70, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    this.movesRing.strokePath();
    if (low && this.movesLeft > 0 && !this.movesPulse && !this.ended) {
      this.movesPulse = this.tweens.add({ targets: this.movesText, scale: 1.18, duration: 380, yoyo: true, repeat: -1 });
    } else if ((!low || this.ended) && this.movesPulse) {
      this.movesPulse.stop();
      this.movesPulse = undefined;
      this.movesText.setScale(1);
    }

    this.animateScore();
    const [, , s3] = this.level.stars;
    const pct = Math.min(1, this.score / s3);
    this.progressBar.clear();
    this.progressBar.fillStyle(0x0b0620, 1);
    this.progressBar.fillRoundedRect(216, hudY + 38, 220, 16, 8);
    this.progressBar.fillStyle(NEON.gold, 1);
    if (pct > 0) this.progressBar.fillRoundedRect(216, hudY + 38, Math.max(16, 220 * pct), 16, 8);
    this.level.stars.forEach((s, i) => {
      const earned = this.score >= s;
      const img = this.progressStars[i];
      if (earned && img.texture.key !== 'star') {
        img.setTexture('star');
        this.tweens.add({ targets: img, scale: img.scale * 1.6, duration: 160, yoyo: true, ease: 'Back.easeOut' });
      } else if (!earned) img.setTexture('starOff');
    });

    const goal = this.level.goal;
    if (goal.type === 'collect') {
      goal.items.forEach((it, i) => {
        const got = this.collected[COINS.indexOf(it.coin)];
        const left = Math.max(0, it.count - got);
        const x = this.goalIcons[i].x;
        this.goalTexts[i].setText(left > 0 ? `${left}` : '完成');
        this.goalTexts[i].setColor(left > 0 ? '#ffffff' : '#27e07a');
        const bar = this.goalBars[i];
        bar.clear();
        bar.fillStyle(0x0b0620, 1);
        bar.fillRoundedRect(x - 28, hudY + 60, 56, 7, 3);
        bar.fillStyle(left > 0 ? COIN_COLORS[it.coin] : NEON.green, 1);
        bar.fillRoundedRect(x - 28, hudY + 60, Math.max(4, 56 * Math.min(1, got / it.count)), 7, 3);
        if (left === 0 && !this.goalDone[i]) {
          this.goalDone[i] = true;
          const check = this.goalChecks[i].setVisible(true).setScale(0);
          this.tweens.add({ targets: check, scale: 1, duration: 260, ease: 'Back.easeOut' });
          play('star', 1);
          haptic('special');
        }
      });
    } else {
      const left = goal.target - this.score;
      this.goalTexts[1].setText(left > 0 ? `还差 ${left}` : '已达成');
      this.goalTexts[1].setColor(left > 0 ? '#8f86c9' : '#27e07a');
    }
  }

  private animateScore(): void {
    if (this.shownScore === this.score) return;
    this.scoreTween?.stop();
    const from = this.shownScore;
    const to = this.score;
    this.scoreTween = this.tweens.addCounter({
      from,
      to,
      duration: Math.min(600, 150 + (to - from) / 4),
      ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        this.shownScore = Math.round(tw.getValue() ?? to);
        this.scoreText.setText(`${this.shownScore}`);
      },
      onComplete: () => {
        this.shownScore = to;
        this.scoreText.setText(`${to}`);
      },
    });
    this.tweens.add({ targets: this.scoreText, scale: 1.12, duration: 90, yoyo: true });
  }

  // ---------- intro / tutorial / pause ----------

  private async intro(): Promise<void> {
    const cy = this.by + (ROWS * CELL) / 2;
    const banner = this.add.container(W + 400, cy).setDepth(200);
    banner.add(panel(this, 0, 0, 600, 190, { fill: 0x1b1240, alpha: 0.96, stroke: NEON.pink, radius: 30 }));
    banner.add(text(this, 0, -52, `第 ${this.level.id} 关`, 52, '#ffffff'));
    banner.add(text(this, 0, 10, goalText(this.level.goal), 32, '#ffc93c'));
    banner.add(text(this, 0, 58, `${this.level.moves} 步内完成`, 26, '#8f86c9', false));
    await wait(this, 350);
    await tweenP(this, { targets: banner, x: W / 2, duration: 380, ease: 'Back.easeOut' });
    await wait(this, 1000);
    await tweenP(this, { targets: banner, x: -400, duration: 300, ease: 'Back.easeIn' });
    banner.destroy();
    this.busy = false;
    if (this.level.id === 1 && !load().tutorialDone) this.showTutorial();
    else this.resetHint();
  }

  private showTutorial(): void {
    const moves = this.board.findMoves();
    if (!moves.length) return;
    const horizontal = moves.filter(([a, b]) => a.r === b.r);
    const pool = horizontal.length ? horizontal : moves;
    pool.sort((m1, m2) => Math.abs(m1[0].r - 3.5) + Math.abs(m1[0].c - 3.5) - (Math.abs(m2[0].r - 3.5) + Math.abs(m2[0].c - 3.5)));
    const [a, b] = pool[0];
    const pa = this.cellXY(a.r, a.c);
    const pb = this.cellXY(b.r, b.c);
    for (const p of [pa, pb]) {
      const f = this.add.image(p.x, p.y, 'select').setDisplaySize(CELL, CELL).setDepth(90);
      this.tweens.add({ targets: f, alpha: 0.4, duration: 450, yoyo: true, repeat: -1 });
      this.tutorial.push(f);
    }
    const finger = this.add.image(pa.x, pa.y, 'touch').setDepth(92).setAlpha(0);
    this.tweens.chain({
      targets: finger,
      loop: -1,
      tweens: [
        { alpha: 1, scale: 0.85, duration: 250, x: pa.x, y: pa.y },
        { x: pb.x, y: pb.y, duration: 550, ease: 'Sine.easeInOut' },
        { alpha: 0, scale: 1, duration: 250, delay: 150 },
      ],
    });
    this.tutorial.push(finger);
    const below = a.r < 4;
    const by = below ? Math.max(pa.y, pb.y) + 120 : Math.min(pa.y, pb.y) - 120;
    const bubble = this.add.container(W / 2, by).setDepth(91);
    bubble.add(panel(this, 0, 0, 600, 116, { fill: 0x1b1240, alpha: 0.95, stroke: NEON.cyan, radius: 26 }));
    bubble.add(text(this, 0, 0, '按住发光的币块，向旁边滑动\n连成 3 个相同就能消除！', 28, '#ffffff'));
    bubble.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: bubble, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.tutorial.push(bubble);
  }

  private finishTutorial(): void {
    if (!this.tutorial.length) return;
    for (const o of this.tutorial) o.destroy();
    this.tutorial = [];
    load().tutorialDone = true;
    persist();
    this.time.delayedCall(900, () => {
      if (this.ended) return;
      const tip = this.add.container(W / 2, this.by - 30).setDepth(91);
      tip.add(panel(this, 0, 0, 640, 96, { fill: 0x1b1240, alpha: 0.95, stroke: NEON.gold, radius: 24 }));
      tip.add(text(this, 0, 0, '做得好！连成 4 个或 L / T 形\n会得到威力更大的特效币', 24, '#ffc93c'));
      tip.setAlpha(0);
      this.tweens.add({ targets: tip, alpha: 1, duration: 200 });
      this.tweens.add({ targets: tip, alpha: 0, delay: 3200, duration: 300, onComplete: () => tip.destroy() });
    });
  }

  private openPause(): void {
    if (this.paused || this.ended) return;
    this.paused = true;
    this.dragStart = null;
    this.stopHint();
    const m = modal(this, 560, 760, 1100);
    this.pauseModal = m;
    const box = modalBox(m);
    box.add(text(this, 0, -320, '暂停', 52));
    const close = () => {
      m.destroy();
      this.pauseModal = null;
      this.paused = false;
      if (!this.busy) this.resetHint();
    };
    box.add(button(this, 0, -220, 400, 92, '继续游戏', close, { color: NEON.pink, fontSize: 40, name: 'btn-resume' }));
    const y = addToggles(this, box, -110, 90);
    box.add(button(this, 0, y + 20, 400, 80, '重新开始', () => this.scene.restart({ levelId: this.level.id }), { color: NEON.cyan, fontSize: 32, name: 'btn-restart' }));
    box.add(button(this, 0, y + 115, 400, 80, '返回地图', () => this.scene.start('Map'), { color: NEON.purple, fontSize: 32, name: 'btn-map' }));
  }

  // ---------- input ----------

  private cellAt(x: number, y: number): Pos | null {
    const c = Math.floor((x - this.bx) / CELL);
    const r = Math.floor((y - this.by) / CELL);
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return null;
    return { r, c };
  }

  private get locked(): boolean {
    return this.busy || this.ended || this.paused;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.locked) return;
    const cell = this.cellAt(p.x, p.y);
    if (!cell) return;
    this.dragStart = { x: p.x, y: p.y, cell };
    const t = this.board.get(cell.r, cell.c);
    const v = t && this.views.get(t.id);
    if (v && !this.hammerMode) this.tweens.add({ targets: v, scale: 1.1, duration: 80, yoyo: true });
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.dragStart || !p.isDown || this.hammerMode || this.locked) return;
    const dx = p.x - this.dragStart.x;
    const dy = p.y - this.dragStart.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.3) return;
    const from = this.dragStart.cell;
    const to = Math.abs(dx) > Math.abs(dy) ? { r: from.r, c: from.c + Math.sign(dx) } : { r: from.r + Math.sign(dy), c: from.c };
    this.dragStart = null;
    this.clearSelection();
    if (to.r >= 0 && to.c >= 0 && to.r < ROWS && to.c < COLS) void this.doSwap(from, to);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.dragStart || this.locked) return;
    const start = this.dragStart.cell;
    this.dragStart = null;
    const cell = this.cellAt(p.x, p.y);
    if (!cell || cell.r !== start.r || cell.c !== start.c) return;
    if (this.hammerMode) {
      void this.doHammer(cell);
      return;
    }
    if (this.selected && this.board.isAdjacent(this.selected, cell)) {
      const from = this.selected;
      this.clearSelection();
      void this.doSwap(from, cell);
    } else if (this.selected && this.selected.r === cell.r && this.selected.c === cell.c) {
      this.clearSelection();
    } else {
      this.selected = cell;
      const { x, y } = this.cellXY(cell.r, cell.c);
      this.selectRect.setPosition(x, y).setVisible(true);
      haptic('tap');
    }
  }

  private clearSelection(): void {
    this.selected = null;
    this.selectRect.setVisible(false);
  }

  // ---------- actions ----------

  async doSwap(a: Pos, b: Pos): Promise<void> {
    if (this.locked) return;
    const ta = this.board.get(a.r, a.c);
    const tb = this.board.get(b.r, b.c);
    if (!ta || !tb) return;
    this.busy = true;
    this.stopHint();
    play('swap');
    haptic('swap');
    const va = this.views.get(ta.id)!;
    const vb = this.views.get(tb.id)!;
    this.layer.bringToTop(va);
    const pa = this.cellXY(a.r, a.c);
    const pb = this.cellXY(b.r, b.c);
    this.tweens.add({ targets: va, scale: 1.14, duration: 90, yoyo: true });
    await Promise.all([
      tweenP(this, { targets: va, x: pb.x, y: pb.y, duration: 170, ease: 'Back.easeOut' }),
      tweenP(this, { targets: vb, x: pa.x, y: pa.y, duration: 170, ease: 'Back.easeOut' }),
    ]);

    const result = this.board.trySwap(a, b);
    if (!result.valid) {
      play('invalid');
      haptic('invalid');
      await Promise.all([
        tweenP(this, { targets: va, x: pa.x, y: pa.y, duration: 170, ease: 'Quad.easeInOut' }),
        tweenP(this, { targets: vb, x: pb.x, y: pb.y, duration: 170, ease: 'Quad.easeInOut' }),
      ]);
      const axis = a.r === b.r ? 'y' : 'x';
      await Promise.all(
        [va, vb].map((v) => tweenP(this, { targets: v, [axis]: `+=6`, duration: 45, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' })),
      );
      va.setPosition(pa.x, pa.y);
      vb.setPosition(pb.x, pb.y);
      this.busy = false;
      this.resetHint();
      return;
    }
    this.finishTutorial();
    this.movesLeft--;
    this.updateHud();
    await this.playSteps(result.steps);
    await this.afterMove();
  }

  private async doHammer(cell: Pos): Promise<void> {
    if (this.locked) return;
    if (!useProp('hammer')) return;
    this.hammerMode = false;
    this.refreshProps();
    this.busy = true;
    this.stopHint();
    const { x, y } = this.cellXY(cell.r, cell.c);
    const hammer = this.add.image(x + 70, y - 110, 'prop-hammer').setDisplaySize(120, 120).setDepth(70).setAngle(50);
    await tweenP(this, { targets: hammer, x: x + 22, y: y - 32, angle: -35, duration: 200, ease: 'Back.easeIn' });
    play('hammer');
    haptic('bomb');
    this.cameras.main.shake(140, 0.008);
    this.tweens.add({ targets: hammer, alpha: 0, angle: -10, duration: 220, onComplete: () => hammer.destroy() });
    await this.playSteps(this.board.hammer(cell));
    await this.afterMove();
  }

  private onProp(id: PropId): void {
    if (this.locked) return;
    const save = load();
    if (save.props[id] <= 0) {
      toast(this, `${PROP_NAMES[id]}不足，通关可获得`, this.bottom - 230, '#ffc93c');
      play('invalid');
      haptic('invalid');
      return;
    }
    if (id === 'hammer') {
      this.hammerMode = !this.hammerMode;
      this.clearSelection();
      this.refreshProps();
      haptic('tap');
      if (this.hammerMode) toast(this, '点击任意币块将其敲碎', this.bottom - 230, '#ffc93c');
      return;
    }
    this.hammerMode = false;
    if (id === 'shuffle') {
      useProp('shuffle');
      this.refreshProps();
      void this.animateShuffle(true);
    } else {
      useProp('plus5');
      this.refreshProps();
      this.addMoves(5);
    }
  }

  private addMoves(n: number): void {
    play('prop');
    haptic('special');
    this.movesLeft += n;
    this.lowMovesWarned = this.movesLeft <= 5;
    this.updateHud();
    this.tweens.add({ targets: this.movesText, scale: 1.6, duration: 160, yoyo: true });
    toast(this, `步数 +${n}`, this.top + 300, '#2de2e6');
    this.resetHint();
  }

  private async animateShuffle(byPlayer = false): Promise<void> {
    this.busy = true;
    this.stopHint();
    play('shuffle');
    if (byPlayer) haptic('special');
    const center = this.cellXY(3.5, 3.5);
    const all = [...this.views.values()];
    await Promise.all(
      all.map((v, i) =>
        tweenP(this, { targets: v, x: center.x, y: center.y, scale: 0.5, angle: 180, duration: 280, delay: i * 2, ease: 'Cubic.easeIn' }),
      ),
    );
    this.board.shuffle();
    const moves: Promise<void>[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.board.get(r, c)!;
        const v = this.views.get(t.id)!;
        const { x, y } = this.cellXY(r, c);
        moves.push(tweenP(this, { targets: v, x, y, scale: 1, angle: 0, duration: 380, delay: (r + c) * 12, ease: 'Back.easeOut' }));
      }
    }
    await Promise.all(moves);
    this.busy = false;
    this.resetHint();
  }

  // ---------- cascade playback ----------

  private async playSteps(steps: Step[]): Promise<void> {
    for (const step of steps) await this.playStep(step);
  }

  private async playStep(step: Step): Promise<void> {
    const kinds = new Set(step.effects.map((e) => e.kind));
    const big = kinds.has('board') || kinds.has('bigBomb') || kinds.has('wideCross') || kinds.has('rainbow');
    if (kinds.has('board') || kinds.has('rainbow')) play('rainbow');
    if (kinds.has('bomb') || kinds.has('bigBomb')) play('bomb');
    if (kinds.has('lineH') || kinds.has('lineV') || kinds.has('cross') || kinds.has('wideCross')) play('line');
    play('match', step.combo);
    if (step.created.length) play('special');
    if (big || kinds.has('bomb')) haptic('bomb');
    else if (step.combo >= 2) haptic('combo');
    else haptic('match');

    for (const e of step.effects) this.drawEffect(e);

    const clearPromises: Promise<void>[] = [];
    let sx = 0;
    let sy = 0;
    const perTile = step.cleared.length > 20 ? 3 : 7;
    let flyers = 0;
    for (const { pos, tile } of step.cleared) {
      const v = this.views.get(tile.id);
      const { x, y } = this.cellXY(pos.r, pos.c);
      sx += x;
      sy += y;
      if (tile.color >= 0) {
        this.collected[tile.color]++;
        this.emitters.get(tile.color)?.explode(perTile, x, y);
        if (flyers < MAX_FLYERS_PER_STEP && this.flyToGoal(tile.color, x, y)) flyers++;
      }
      if (step.cleared.length <= 20 || Math.random() < 0.3) this.sparkle.explode(1, x, y);
      if (v) {
        this.views.delete(tile.id);
        clearPromises.push(this.popOut(v));
      }
    }
    if (step.cleared.length) this.floatScore(sx / step.cleared.length, sy / step.cleared.length, step.score);
    if (step.combo >= 2) this.comboText(step.combo);
    if (step.combo >= 3) this.cameras.main.shake(160, Math.min(0.012, 0.003 * step.combo));
    if (step.combo >= 4) this.cameras.main.flash(120, 255, 255, 255, false);
    this.score += step.score;
    this.updateHud();
    await Promise.all(clearPromises);

    const anims: Promise<void>[] = [];
    for (const { pos, tile } of step.created) {
      const v = this.makeView(tile, pos.r, pos.c);
      v.setScale(0);
      anims.push(tweenP(this, { targets: v, scale: 1, duration: 260, ease: 'Back.easeOut' }));
      this.specialBurst(pos, tile.special);
    }
    for (const f of step.falls) {
      let v = this.views.get(f.tile.id);
      if (!v) v = this.makeView(f.tile, f.fromR, f.c);
      const { y } = this.cellXY(f.toR, f.c);
      const dist = f.toR - f.fromR;
      const target = v;
      anims.push(
        tweenP(this, {
          targets: v,
          y,
          duration: 130 + Math.sqrt(dist) * 85,
          delay: f.isNew ? f.c * 8 : 0,
          ease: 'Quad.easeIn',
        }).then(() => {
          this.tweens.add({ targets: target, scaleX: 1.12, scaleY: 0.86, duration: 70, yoyo: true, onComplete: () => target.setScale(1) });
        }),
      );
    }
    await Promise.all(anims);
  }

  private popOut(v: TileView): Promise<void> {
    const img = v.list[0] as Phaser.GameObjects.Image;
    img.setTintFill(0xffffff);
    return tweenP(this, { targets: v, scale: 1.25, duration: 70, ease: 'Quad.easeOut' })
      .then(() => {
        img.clearTint();
        return tweenP(this, { targets: v, scale: 0, angle: Phaser.Math.Between(-45, 45), alpha: 0.3, duration: 170, ease: 'Back.easeIn' });
      })
      .then(() => v.destroy());
  }

  /** Coin flies from the board into its goal slot; returns false if this colour isn't a pending goal. */
  private flyToGoal(color: number, x: number, y: number): boolean {
    const goal = this.level.goal;
    if (goal.type !== 'collect') return false;
    const idx = goal.items.findIndex((it) => COINS.indexOf(it.coin) === color);
    if (idx < 0 || this.goalDone[idx]) return false;
    const icon = this.goalIcons[idx];
    const f = this.add.image(x, y, `coin-${COINS[color]}`).setDisplaySize(52, 52).setDepth(120);
    this.tweens.add({
      targets: f,
      x: icon.x,
      y: icon.y,
      scale: f.scale * 0.6,
      duration: 420 + Math.random() * 120,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        f.destroy();
        this.tweens.add({ targets: icon, scale: icon.scale * 1.25, duration: 70, yoyo: true });
      },
    });
    return true;
  }

  private specialBurst(pos: Pos, special: Special): void {
    const { x, y } = this.cellXY(pos.r, pos.c);
    const ring = this.add.circle(x, y, CELL * 0.3).setStrokeStyle(6, NEON.gold, 1).setDepth(55);
    this.tweens.add({ targets: ring, radius: CELL * 1.1, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    this.sparkle.explode(8, x, y);
    haptic('special');
    const label = SPECIAL_LABEL[special];
    if (!label) return;
    const t = text(this, x, y - 40, label, 30, '#ffffff').setDepth(86);
    t.setStroke('#8a5cff', 8);
    t.setScale(0.4);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 100, alpha: 0, delay: 450, duration: 350, onComplete: () => t.destroy() });
  }

  private drawEffect(e: Step['effects'][number]): void {
    const { x, y } = this.cellXY(e.pos.r, e.pos.c);
    const boardW = COLS * CELL;
    const boardH = ROWS * CELL;
    const beam = (horizontal: boolean, r: number, c: number) => {
      const p = this.cellXY(r, c);
      const rect = horizontal
        ? this.add.rectangle(this.bx + boardW / 2, p.y, boardW, CELL * 0.7, 0xffffff, 0.9)
        : this.add.rectangle(p.x, this.by + boardH / 2, CELL * 0.7, boardH, 0xffffff, 0.9);
      rect.setBlendMode('ADD');
      this.fx.add(rect);
      this.tweens.add({
        targets: rect,
        alpha: 0,
        scaleY: horizontal ? 0.1 : 1,
        scaleX: horizontal ? 1 : 0.1,
        duration: 320,
        onComplete: () => rect.destroy(),
      });
    };
    const ring = (radiusCells: number, color: number) => {
      const circle = this.add.circle(x, y, CELL * 0.4, color, 0.6).setStrokeStyle(8, 0xffffff, 1);
      circle.setBlendMode('ADD');
      this.fx.add(circle);
      this.tweens.add({ targets: circle, radius: CELL * (radiusCells + 0.5), alpha: 0, duration: 360, onComplete: () => circle.destroy() });
      this.cameras.main.shake(180, 0.008 * radiusCells);
    };
    switch (e.kind) {
      case 'lineH':
        beam(true, e.pos.r, e.pos.c);
        break;
      case 'lineV':
        beam(false, e.pos.r, e.pos.c);
        break;
      case 'cross':
        beam(true, e.pos.r, e.pos.c);
        beam(false, e.pos.r, e.pos.c);
        this.cameras.main.shake(160, 0.006);
        break;
      case 'wideCross':
        for (let d = -1; d <= 1; d++) {
          if (e.pos.r + d >= 0 && e.pos.r + d < ROWS) beam(true, e.pos.r + d, e.pos.c);
          if (e.pos.c + d >= 0 && e.pos.c + d < COLS) beam(false, e.pos.r, e.pos.c + d);
        }
        this.cameras.main.shake(220, 0.01);
        break;
      case 'bomb':
        ring(1, 0xff9a1f);
        break;
      case 'bigBomb':
        ring(2, 0xff3d7f);
        break;
      case 'rainbow': {
        const g = this.add.graphics().setBlendMode('ADD');
        this.fx.add(g);
        const color = e.color !== undefined && e.color >= 0 ? COIN_COLORS[COINS[e.color]] : 0xffffff;
        for (const t of e.targets ?? []) {
          const p = this.cellXY(t.r, t.c);
          g.lineStyle(6, color, 0.9);
          g.lineBetween(x, y, p.x, p.y);
          g.lineStyle(2, 0xffffff, 1);
          g.lineBetween(x, y, p.x, p.y);
        }
        this.tweens.add({ targets: g, alpha: 0, duration: 420, onComplete: () => g.destroy() });
        this.cameras.main.shake(200, 0.008);
        break;
      }
      case 'board':
        this.cameras.main.flash(300, 255, 255, 255, false);
        this.cameras.main.shake(320, 0.016);
        break;
      case 'hammer':
        ring(0.3, 0xffc93c);
        break;
    }
  }

  private floatScore(x: number, y: number, score: number): void {
    const t = text(this, x, y, `+${score}`, score >= 500 ? 42 : 34, '#ffffff').setDepth(80);
    t.setStroke('#ff3d9a', 6);
    t.setScale(0.6);
    this.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 80, alpha: 0, delay: 200, duration: 700, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  private comboText(combo: number): void {
    const words = ['', '', '连击', '漂亮', '太棒了', '超神'];
    const colors = ['', '', '#ffc93c', '#2de2e6', '#ff3d9a', '#27e07a'];
    const i = Math.min(combo, words.length - 1);
    const t = text(this, W / 2, this.by + (ROWS * CELL) / 2, `${words[i]} x${combo}!`, 60 + Math.min(combo, 6) * 4, colors[i]).setDepth(85);
    t.setStroke('#1a0b3d', 10);
    t.setShadow(0, 0, colors[i], 22, true, true);
    t.setScale(0.3).setAngle(-8);
    this.tweens.add({ targets: t, scale: 1, angle: 0, duration: 240, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 70, delay: 520, duration: 320, onComplete: () => t.destroy() });
  }

  // ---------- flow ----------

  private goalMet(): boolean {
    const goal = this.level.goal;
    if (goal.type === 'score') return this.score >= goal.target;
    return goal.items.every((it) => this.collected[COINS.indexOf(it.coin)] >= it.count);
  }

  private async afterMove(): Promise<void> {
    const goal = this.level.goal;
    if (goal.type === 'collect' && this.goalMet()) return this.win();
    if (goal.type === 'score' && this.goalMet() && !this.scoreGoalAnnounced && this.movesLeft > 0) {
      this.scoreGoalAnnounced = true;
      toast(this, '目标达成！继续冲击更多星星', this.by + 330, '#27e07a');
    }
    if (this.movesLeft <= 0) {
      if (this.goalMet()) return this.win();
      return this.lose();
    }
    if (this.movesLeft <= 5 && !this.lowMovesWarned) {
      this.lowMovesWarned = true;
      toast(this, `只剩 ${this.movesLeft} 步！`, this.by + 330, '#ff3d7f');
      haptic('warn');
    }
    if (this.board.findMoves().length === 0) {
      toast(this, '没有可走的步了，自动洗牌', this.by + 330);
      await wait(this, 600);
      await this.animateShuffle();
    }
    this.busy = false;
    this.resetHint();
  }

  private confetti(): void {
    for (let i = 0; i < 6; i++) {
      this.time.delayedCall(i * 120, () => {
        const em = this.emitters.get(i % COINS.length);
        em?.explode(24, Phaser.Math.Between(80, W - 80), this.top + Phaser.Math.Between(260, 520));
      });
    }
  }

  private async win(): Promise<void> {
    this.ended = true;
    this.stopHint();
    this.updateHud();
    toast(this, '过关！', this.by + 300, '#27e07a');
    haptic('win');
    if (this.movesLeft > 0) {
      await wait(this, 500);
      const bonus = this.movesLeft * MOVE_BONUS;
      toast(this, `剩余步数奖励 +${bonus}`, this.by + 360, '#2de2e6');
      for (let i = this.movesLeft; i > 0; i--) {
        this.movesLeft--;
        this.score += MOVE_BONUS;
        this.updateHud();
        const t = this.board.get(Phaser.Math.Between(0, ROWS - 1), Phaser.Math.Between(0, COLS - 1));
        if (t) {
          const v = this.views.get(t.id);
          if (v) this.tweens.add({ targets: v, scale: 1.3, duration: 90, yoyo: true });
          if (v) this.sparkle.explode(4, v.x, v.y);
        }
        play('star', 0);
        await wait(this, 60);
      }
    }
    await wait(this, 500);
    play('win');
    this.confetti();
    const stars = this.level.stars.filter((s) => this.score >= s).length || 1;
    const outcome = recordWin(this.level.id, stars, this.score, this.level.reward, LEVELS.length);
    this.refreshProps();

    const m = modal(this, 600, 720);
    const box = modalBox(m);
    const title = text(this, 0, -290, '通关成功！', 60, '#ffc93c');
    title.setShadow(0, 0, '#ff9a1f', 18, true, true);
    box.add(title);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 140;
      const y = i === 1 ? -180 : -160;
      box.add(this.add.image(x, y, 'starOff').setDisplaySize(120, 120));
      if (i < stars) {
        const s = this.add.image(x, y, 'star').setDisplaySize(120, 120).setScale(0);
        box.add(s);
        this.time.delayedCall(300 + i * 300, () => {
          play('star', i);
          haptic('match');
        });
        this.tweens.add({ targets: s, scale: 120 / 128, angle: 360, duration: 380, delay: 300 + i * 300, ease: 'Back.easeOut' });
      }
    }
    const scoreT = text(this, 0, -50, '0', 64);
    box.add(scoreT);
    this.tweens.addCounter({ from: 0, to: this.score, duration: 800, delay: 200, onUpdate: (tw) => scoreT.setText(`${Math.round(tw.getValue() ?? 0)}`) });
    const best = load().levels[this.level.id]?.best ?? this.score;
    box.add(text(this, 0, 10, outcome.newBest ? '新纪录！' : `最高分 ${best}`, 28, outcome.newBest ? '#27e07a' : '#8f86c9'));
    const rewards = Object.entries(outcome.rewards).filter(([, n]) => n && n > 0) as [PropId, number][];
    if (rewards.length) {
      box.add(text(this, 0, 70, '获得道具', 26, '#8f86c9'));
      rewards.forEach(([id, n], i) => {
        const x = (i - (rewards.length - 1) / 2) * 150;
        box.add(this.add.image(x - 26, 125, `prop-${id}`).setDisplaySize(60, 60));
        box.add(text(this, x + 26, 125, `×${n}`, 30));
      });
    }
    const next = LEVELS.find((l) => l.id === this.level.id + 1);
    if (next) {
      box.add(button(this, 0, 215, 380, 90, '下一关', () => this.scene.restart({ levelId: next.id }), { color: NEON.pink, fontSize: 40, name: 'btn-next' }));
    } else {
      box.add(text(this, 0, 215, '恭喜通关全部关卡！', 34, '#27e07a'));
    }
    box.add(button(this, -100, 310, 180, 70, '重玩', () => this.scene.restart({ levelId: this.level.id }), { color: NEON.purple, fontSize: 30, name: 'btn-replay' }));
    box.add(button(this, 100, 310, 180, 70, '地图', () => this.scene.start('Map'), { color: NEON.cyan, fontSize: 30, name: 'btn-map' }));
  }

  private lose(): void {
    this.ended = true;
    this.stopHint();
    this.updateHud();
    play('lose');
    haptic('lose');
    const m = modal(this, 600, 640);
    const box = modalBox(m);
    box.add(text(this, 0, -250, '步数用完了', 56, '#ff3d7f'));
    const goal = this.level.goal;
    let remain: string;
    if (goal.type === 'score') remain = `还差 ${goal.target - this.score} 分`;
    else
      remain =
        '还差 ' +
        goal.items
          .map((it) => ({ it, left: it.count - this.collected[COINS.indexOf(it.coin)] }))
          .filter((x) => x.left > 0)
          .map((x) => `${COIN_NAMES[x.it.coin]}×${x.left}`)
          .join('、');
    box.add(text(this, 0, -160, remain, 34));
    box.add(starRow(this, 0, -80, 0, 70, 10));

    const owned = load().props.plus5;
    box.add(this.add.image(-150, 40, 'prop-plus5').setDisplaySize(90, 90));
    const plus = button(this, 50, 40, 300, 90, `+5 步（剩 ${owned}）`, () => {
      if (!useProp('plus5')) return;
      m.destroy();
      this.ended = false;
      this.refreshProps();
      this.addMoves(5);
      this.busy = false;
    }, { color: NEON.green, fontSize: 32, name: 'btn-plus5' });
    plus.setEnabled(owned > 0);
    box.add(plus);
    box.add(button(this, 0, 160, 380, 90, '重新开始', () => this.scene.restart({ levelId: this.level.id }), { color: NEON.pink, fontSize: 38, name: 'btn-restart' }));
    box.add(button(this, 0, 260, 240, 70, '返回地图', () => this.scene.start('Map'), { color: NEON.purple, fontSize: 30, name: 'btn-map' }));
  }

  // ---------- hints ----------

  private resetHint(): void {
    this.stopHint();
    if (this.tutorial.length) return;
    this.hintTimer = this.time.delayedCall(this.level.id === 1 ? 3000 : 5000, () => this.showHint());
  }

  private stopHint(): void {
    this.hintTimer?.remove();
    this.hintTimer = undefined;
    for (const t of this.hintTweens) {
      const target = t.targets[0] as TileView;
      t.stop();
      target.setScale(1);
    }
    this.hintTweens = [];
  }

  private showHint(): void {
    if (this.locked) return;
    const moves = this.board.findMoves();
    if (!moves.length) return;
    const [a, b] = moves[Math.floor(Math.random() * moves.length)];
    for (const p of [a, b]) {
      const v = this.views.get(this.board.get(p.r, p.c)!.id);
      if (v) this.hintTweens.push(this.tweens.add({ targets: v, scale: 1.15, duration: 350, yoyo: true, repeat: -1 }));
    }
  }

  /** Test hook: returns one legal move or null. */
  debugFindMove(): [Pos, Pos] | null {
    return this.board.findMoves()[0] ?? null;
  }

  /** Test hook: lists tiles whose sprite is missing or misplaced, plus orphan sprites. */
  debugCheckViews(): string[] {
    const problems: string[] = [];
    const seen = new Set<number>();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.board.get(r, c);
        if (!t) {
          problems.push(`hole ${r},${c}`);
          continue;
        }
        seen.add(t.id);
        const v = this.views.get(t.id);
        const { x, y } = this.cellXY(r, c);
        if (!v) problems.push(`no view ${r},${c}`);
        else if (Math.abs(v.x - x) > 1 || Math.abs(v.y - y) > 1) problems.push(`misplaced ${r},${c}`);
      }
    }
    for (const id of this.views.keys()) if (!seen.has(id)) problems.push(`orphan view ${id}`);
    if (this.layer.length !== this.views.size) problems.push(`layer has ${this.layer.length} children, ${this.views.size} views`);
    return problems;
  }

  get isBusy(): boolean {
    return this.locked;
  }
}
