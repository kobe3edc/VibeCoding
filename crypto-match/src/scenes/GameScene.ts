import Phaser from 'phaser';
import { Board, type Pos, type Step, type Tile } from '../core/board';
import { COINS, COIN_COLORS, LEVELS, PROP_NAMES, type LevelConfig, type PropId } from '../data/levels';
import { load, recordWin, useProp } from '../save';
import { play, setSfx, unlockAudio } from '../audio';
import { H, NEON, W, button, drawBackground, modal, modalBox, panel, starRow, text, toast, tweenP, wait, type Button } from '../ui';

const ROWS = 8;
const COLS = 8;
const CELL = 84;
const BOARD_X = (W - COLS * CELL) / 2;
const BOARD_Y = 300;
const HINT_DELAY = 5000;
const MOVE_BONUS = 150;

type TileView = Phaser.GameObjects.Container;

export class GameScene extends Phaser.Scene {
  private level!: LevelConfig;
  private board!: Board;
  private views = new Map<number, TileView>();
  private layer!: Phaser.GameObjects.Container;
  private fx!: Phaser.GameObjects.Container;
  private emitters = new Map<number, Phaser.GameObjects.Particles.ParticleEmitter>();

  private movesLeft = 0;
  private score = 0;
  private collected: number[] = [];
  private busy = false;
  private ended = false;
  private scoreGoalAnnounced = false;
  private hammerMode = false;

  private selected: Pos | null = null;
  private selectRect!: Phaser.GameObjects.Image;
  private dragStart: { x: number; y: number; cell: Pos } | null = null;
  private hintTimer?: Phaser.Time.TimerEvent;
  private hintTweens: Phaser.Tweens.Tween[] = [];

  private movesText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private progressBar!: Phaser.GameObjects.Graphics;
  private progressStars: Phaser.GameObjects.Image[] = [];
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private goalChecks: Phaser.GameObjects.Text[] = [];
  private propButtons: Partial<Record<PropId, { badge: Phaser.GameObjects.Text; frame: Phaser.GameObjects.Graphics }>> = {};
  private sfxBtn!: Button;

  constructor() {
    super('Game');
  }

  init(data: { levelId: number }): void {
    this.level = LEVELS.find((l) => l.id === data.levelId) ?? LEVELS[0];
    this.views = new Map();
    this.emitters = new Map();
    this.movesLeft = this.level.moves;
    this.score = 0;
    this.collected = new Array(COINS.length).fill(0);
    this.busy = false;
    this.ended = false;
    this.scoreGoalAnnounced = false;
    this.hammerMode = false;
    this.selected = null;
    this.dragStart = null;
    this.hintTweens = [];
    this.goalTexts = [];
    this.goalChecks = [];
    this.progressStars = [];
    this.propButtons = {};
  }

  create(): void {
    drawBackground(this);
    this.input.once('pointerdown', unlockAudio);
    this.board = new Board(ROWS, COLS, this.level.colors);

    this.buildTopBar();
    this.buildHud();
    this.buildBoard();
    this.buildProps();
    text(this, W / 2, 1230, '滑动交换相邻币块 · 三个相同即可消除', 24, '#8f86c9', false);

    this.renderAll(true);
    this.resetHint();
    if (import.meta.env.DEV) (window as unknown as { __game?: GameScene }).__game = this;
  }

  // ---------- layout ----------

  private buildTopBar(): void {
    button(this, 90, 52, 140, 64, '‹ 地图', () => this.scene.start('Map'), { color: NEON.purple, fontSize: 28 });
    const title = text(this, W / 2, 52, `第 ${this.level.id} 关`, 44);
    title.setShadow(0, 0, '#ff3d9a', 14, true, true);
    this.sfxBtn = button(this, W - 90, 52, 140, 64, '', () => {
      setSfx(!load().sfx);
      this.refreshSfx();
    }, { color: NEON.cyan, fontSize: 26 });
    this.refreshSfx();
  }

  private refreshSfx(): void {
    this.sfxBtn.setLabel(load().sfx ? '音效 开' : '音效 关');
  }

  private buildHud(): void {
    panel(this, W / 2, 190, 672, 180);

    text(this, 110, 130, '剩余步数', 24, '#8f86c9');
    this.movesText = text(this, 110, 195, `${this.movesLeft}`, 72, '#2de2e6');
    this.movesText.setShadow(0, 0, '#2de2e6', 12, true, true);

    text(this, 320, 130, '分数', 24, '#8f86c9');
    this.scoreText = text(this, 320, 178, '0', 44);
    this.progressBar = this.add.graphics();
    const [, , s3] = this.level.stars;
    this.level.stars.forEach((s) => {
      const x = 210 + (220 * s) / s3;
      this.progressStars.push(this.add.image(x, 236, 'starOff').setDisplaySize(30, 30).setDepth(2));
    });

    text(this, 570, 130, '目标', 24, '#8f86c9');
    const goal = this.level.goal;
    if (goal.type === 'collect') {
      goal.items.forEach((it, i) => {
        const x = 570 + (i - (goal.items.length - 1) / 2) * 76;
        this.add.image(x, 182, `coin-${it.coin}`).setDisplaySize(58, 58);
        this.goalTexts.push(text(this, x, 238, `${it.count}`, 26));
        const check = text(this, x + 20, 200, '✓', 30, '#27e07a').setVisible(false);
        check.setStroke('#0b0620', 6);
        this.goalChecks.push(check);
      });
    } else {
      this.goalTexts.push(text(this, 570, 185, `${goal.target}`, 40, '#ffc93c'));
      text(this, 570, 232, '分', 24, '#ffc93c');
    }
    this.updateHud();
  }

  private buildBoard(): void {
    const g = this.add.graphics();
    g.fillStyle(0x0d0827, 0.85);
    g.fillRoundedRect(BOARD_X - 12, BOARD_Y - 12, COLS * CELL + 24, ROWS * CELL + 24, 26);
    g.lineStyle(4, NEON.purple, 0.9);
    g.strokeRoundedRect(BOARD_X - 12, BOARD_Y - 12, COLS * CELL + 24, ROWS * CELL + 24, 26);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        g.fillStyle((r + c) % 2 ? 0x1f1650 : 0x2a1f66, 0.75);
        g.fillRoundedRect(BOARD_X + c * CELL + 3, BOARD_Y + r * CELL + 3, CELL - 6, CELL - 6, 14);
      }
    }

    this.layer = this.add.container(0, 0);
    const maskShape = this.make.graphics({}, false);
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(BOARD_X - 8, BOARD_Y - 8, COLS * CELL + 16, ROWS * CELL + 16);
    this.layer.setMask(maskShape.createGeometryMask());
    this.fx = this.add.container(0, 0).setDepth(50);

    this.selectRect = this.add.image(0, 0, 'select').setDisplaySize(CELL, CELL).setVisible(false).setDepth(40);
    this.tweens.add({ targets: this.selectRect, alpha: 0.5, duration: 400, yoyo: true, repeat: -1 });

    for (const coin of COINS) {
      const color = COIN_COLORS[coin];
      const em = this.add.particles(0, 0, 'spark', {
        speed: { min: 120, max: 380 },
        lifespan: { min: 300, max: 600 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [color, 0xffffff],
        blendMode: 'ADD',
        emitting: false,
      });
      em.setDepth(60);
      this.emitters.set(COINS.indexOf(coin), em);
    }

    const zone = this.add.zone(BOARD_X, BOARD_Y, COLS * CELL, ROWS * CELL).setOrigin(0).setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
  }

  private buildProps(): void {
    const ids: PropId[] = ['hammer', 'shuffle', 'plus5'];
    ids.forEach((id, i) => {
      const x = 130 + i * 230;
      const y = 1080;
      const c = this.add.container(x, y);
      const frame = this.add.graphics();
      c.add(frame);
      c.add(this.add.image(0, -18, `prop-${id}`).setDisplaySize(86, 86));
      c.add(text(this, 0, 50, PROP_NAMES[id], 26));
      const badge = text(this, 62, -58, '0', 24);
      badge.setBackgroundColor('#ff3d9a').setPadding(10, 2, 10, 2);
      c.add(badge);
      c.setSize(190, 150).setInteractive({ useHandCursor: true });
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
    return { x: BOARD_X + c * CELL + CELL / 2, y: BOARD_Y + r * CELL + CELL / 2 };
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
        this.tweens.add({ targets: v, scale: 1.08, duration: 420, yoyo: true, repeat: -1 });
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
          v.y = y - ROWS * CELL;
          this.tweens.add({ targets: v, y, duration: 500, delay: (ROWS - r) * 40 + c * 15, ease: 'Bounce.easeOut' });
        }
      }
    }
  }

  private updateHud(): void {
    this.movesText.setText(`${this.movesLeft}`);
    this.movesText.setColor(this.movesLeft <= 5 ? '#ff3d7f' : '#2de2e6');
    this.scoreText.setText(`${this.score}`);
    const [, , s3] = this.level.stars;
    const pct = Math.min(1, this.score / s3);
    this.progressBar.clear();
    this.progressBar.fillStyle(0x0b0620, 1);
    this.progressBar.fillRoundedRect(200, 228, 240, 16, 8);
    this.progressBar.fillStyle(NEON.gold, 1);
    if (pct > 0) this.progressBar.fillRoundedRect(200, 228, Math.max(16, 240 * pct), 16, 8);
    this.level.stars.forEach((s, i) => this.progressStars[i].setTexture(this.score >= s ? 'star' : 'starOff'));

    const goal = this.level.goal;
    if (goal.type === 'collect') {
      goal.items.forEach((it, i) => {
        const left = Math.max(0, it.count - this.collected[COINS.indexOf(it.coin)]);
        this.goalTexts[i].setText(left > 0 ? `${left}` : '');
        this.goalChecks[i].setVisible(left === 0);
      });
    }
  }

  // ---------- input ----------

  private cellAt(x: number, y: number): Pos | null {
    const c = Math.floor((x - BOARD_X) / CELL);
    const r = Math.floor((y - BOARD_Y) / CELL);
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return null;
    return { r, c };
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.busy || this.ended) return;
    const cell = this.cellAt(p.x, p.y);
    if (!cell) return;
    this.dragStart = { x: p.x, y: p.y, cell };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.dragStart || !p.isDown || this.hammerMode) return;
    const dx = p.x - this.dragStart.x;
    const dy = p.y - this.dragStart.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.35) return;
    const from = this.dragStart.cell;
    const to = Math.abs(dx) > Math.abs(dy) ? { r: from.r, c: from.c + Math.sign(dx) } : { r: from.r + Math.sign(dy), c: from.c };
    this.dragStart = null;
    this.clearSelection();
    if (to.r >= 0 && to.c >= 0 && to.r < ROWS && to.c < COLS) void this.doSwap(from, to);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.dragStart) return;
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
    }
  }

  private clearSelection(): void {
    this.selected = null;
    this.selectRect.setVisible(false);
  }

  // ---------- actions ----------

  async doSwap(a: Pos, b: Pos): Promise<void> {
    if (this.busy || this.ended) return;
    const ta = this.board.get(a.r, a.c);
    const tb = this.board.get(b.r, b.c);
    if (!ta || !tb) return;
    this.busy = true;
    this.stopHint();
    play('swap');
    const va = this.views.get(ta.id)!;
    const vb = this.views.get(tb.id)!;
    const pa = this.cellXY(a.r, a.c);
    const pb = this.cellXY(b.r, b.c);
    const swapAnim = () =>
      Promise.all([
        tweenP(this, { targets: va, x: pb.x, y: pb.y, duration: 150, ease: 'Quad.easeInOut' }),
        tweenP(this, { targets: vb, x: pa.x, y: pa.y, duration: 150, ease: 'Quad.easeInOut' }),
      ]);
    await swapAnim();

    const result = this.board.trySwap(a, b);
    if (!result.valid) {
      play('invalid');
      await Promise.all([
        tweenP(this, { targets: va, x: pa.x, y: pa.y, duration: 160, ease: 'Quad.easeInOut' }),
        tweenP(this, { targets: vb, x: pb.x, y: pb.y, duration: 160, ease: 'Quad.easeInOut' }),
      ]);
      this.busy = false;
      this.resetHint();
      return;
    }
    this.movesLeft--;
    this.updateHud();
    await this.playSteps(result.steps);
    await this.afterMove();
  }

  private async doHammer(cell: Pos): Promise<void> {
    if (this.busy || this.ended) return;
    if (!useProp('hammer')) return;
    this.hammerMode = false;
    this.refreshProps();
    this.busy = true;
    this.stopHint();
    const { x, y } = this.cellXY(cell.r, cell.c);
    const hammer = this.add.image(x + 60, y - 90, 'prop-hammer').setDisplaySize(110, 110).setDepth(70).setAngle(40);
    await tweenP(this, { targets: hammer, x: x + 20, y: y - 30, angle: -30, duration: 180, ease: 'Quad.easeIn' });
    play('hammer');
    this.cameras.main.shake(120, 0.006);
    this.tweens.add({ targets: hammer, alpha: 0, duration: 200, onComplete: () => hammer.destroy() });
    await this.playSteps(this.board.hammer(cell));
    await this.afterMove();
  }

  private onProp(id: PropId): void {
    if (this.busy || this.ended) return;
    const save = load();
    if (save.props[id] <= 0) {
      toast(this, `${PROP_NAMES[id]}不足，通关可获得`, 1000, '#ffc93c');
      play('invalid');
      return;
    }
    if (id === 'hammer') {
      this.hammerMode = !this.hammerMode;
      this.clearSelection();
      this.refreshProps();
      if (this.hammerMode) toast(this, '点击任意币块将其敲碎', 1000, '#ffc93c');
      return;
    }
    this.hammerMode = false;
    if (id === 'shuffle') {
      useProp('shuffle');
      this.refreshProps();
      void this.animateShuffle();
    } else {
      useProp('plus5');
      this.refreshProps();
      this.addMoves(5);
    }
  }

  private addMoves(n: number): void {
    play('prop');
    this.movesLeft += n;
    this.updateHud();
    this.tweens.add({ targets: this.movesText, scale: 1.5, duration: 160, yoyo: true });
    toast(this, `步数 +${n}`, 700, '#2de2e6');
    this.resetHint();
  }

  private async animateShuffle(): Promise<void> {
    this.busy = true;
    this.stopHint();
    play('shuffle');
    const center = this.cellXY(3.5, 3.5);
    const all = [...this.views.values()];
    await Promise.all(all.map((v) => tweenP(this, { targets: v, x: center.x, y: center.y, scale: 0.6, duration: 260, ease: 'Quad.easeIn' })));
    this.board.shuffle();
    const moves: Promise<void>[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.board.get(r, c)!;
        const v = this.views.get(t.id)!;
        const { x, y } = this.cellXY(r, c);
        moves.push(tweenP(this, { targets: v, x, y, scale: 1, duration: 360, delay: (r + c) * 12, ease: 'Back.easeOut' }));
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
    if (kinds.has('board') || kinds.has('rainbow')) play('rainbow');
    if (kinds.has('bomb') || kinds.has('bigBomb')) play('bomb');
    if (kinds.has('lineH') || kinds.has('lineV') || kinds.has('cross') || kinds.has('wideCross')) play('line');
    play('match', step.combo);
    if (step.created.length) play('special');

    for (const e of step.effects) this.drawEffect(e);

    const clearPromises: Promise<void>[] = [];
    let sx = 0;
    let sy = 0;
    for (const { pos, tile } of step.cleared) {
      const v = this.views.get(tile.id);
      const { x, y } = this.cellXY(pos.r, pos.c);
      sx += x;
      sy += y;
      if (tile.color >= 0) {
        this.collected[tile.color]++;
        this.emitters.get(tile.color)?.explode(6, x, y);
      }
      if (v) {
        this.views.delete(tile.id);
        clearPromises.push(
          tweenP(this, { targets: v, scale: 1.25, alpha: 0, duration: 200, ease: 'Quad.easeOut' }).then(() => v.destroy()),
        );
      }
    }
    if (step.cleared.length) this.floatScore(sx / step.cleared.length, sy / step.cleared.length, step.score);
    if (step.combo >= 2) this.comboText(step.combo);
    this.score += step.score;
    this.updateHud();
    await Promise.all(clearPromises);

    const anims: Promise<void>[] = [];
    for (const { pos, tile } of step.created) {
      const v = this.makeView(tile, pos.r, pos.c);
      v.setScale(0);
      anims.push(tweenP(this, { targets: v, scale: 1, duration: 220, ease: 'Back.easeOut' }));
    }
    for (const f of step.falls) {
      let v = this.views.get(f.tile.id);
      if (!v) v = this.makeView(f.tile, f.fromR, f.c);
      const { y } = this.cellXY(f.toR, f.c);
      const dist = f.toR - f.fromR;
      anims.push(tweenP(this, { targets: v, y, duration: 160 + dist * 40, ease: 'Bounce.easeOut' }));
    }
    await Promise.all(anims);
  }

  private drawEffect(e: Step['effects'][number]): void {
    const { x, y } = this.cellXY(e.pos.r, e.pos.c);
    const boardW = COLS * CELL;
    const boardH = ROWS * CELL;
    const beam = (horizontal: boolean, r: number, c: number) => {
      const p = this.cellXY(r, c);
      const rect = horizontal
        ? this.add.rectangle(BOARD_X + boardW / 2, p.y, boardW, CELL * 0.7, 0xffffff, 0.9)
        : this.add.rectangle(p.x, BOARD_Y + boardH / 2, CELL * 0.7, boardH, 0xffffff, 0.9);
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
        break;
      case 'wideCross':
        for (let d = -1; d <= 1; d++) {
          if (e.pos.r + d >= 0 && e.pos.r + d < ROWS) beam(true, e.pos.r + d, e.pos.c);
          if (e.pos.c + d >= 0 && e.pos.c + d < COLS) beam(false, e.pos.r, e.pos.c + d);
        }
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
        break;
      }
      case 'board': {
        const flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.8);
        this.fx.add(flash);
        this.tweens.add({ targets: flash, alpha: 0, duration: 500, onComplete: () => flash.destroy() });
        this.cameras.main.shake(300, 0.015);
        break;
      }
      case 'hammer':
        ring(0.3, 0xffc93c);
        break;
    }
  }

  private floatScore(x: number, y: number, score: number): void {
    const t = text(this, x, y, `+${score}`, 34, '#ffffff').setDepth(80);
    t.setStroke('#ff3d9a', 6);
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 800, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  private comboText(combo: number): void {
    const words = ['', '', '连击', '漂亮', '太棒了', '超神'];
    const word = words[Math.min(combo, words.length - 1)];
    const t = text(this, W / 2, BOARD_Y + (ROWS * CELL) / 2, `${word} x${combo}!`, 64, '#ffc93c').setDepth(85);
    t.setStroke('#ff3d9a', 10);
    t.setShadow(0, 0, '#ffc93c', 20, true, true);
    t.setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 60, delay: 500, duration: 300, onComplete: () => t.destroy() });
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
      toast(this, '目标达成！继续冲击更多星星', BOARD_Y + 330, '#27e07a');
    }
    if (this.movesLeft <= 0) {
      if (this.goalMet()) return this.win();
      return this.lose();
    }
    if (this.board.findMoves().length === 0) {
      toast(this, '没有可走的步了，自动洗牌', BOARD_Y + 330);
      await wait(this, 600);
      await this.animateShuffle();
    }
    this.busy = false;
    this.resetHint();
  }

  private async win(): Promise<void> {
    this.ended = true;
    this.stopHint();
    if (this.movesLeft > 0) {
      const bonus = this.movesLeft * MOVE_BONUS;
      toast(this, `剩余步数奖励 +${bonus}`, BOARD_Y + 330, '#2de2e6');
      for (let i = this.movesLeft; i > 0; i--) {
        this.movesLeft--;
        this.score += MOVE_BONUS;
        this.updateHud();
        play('star', 0);
        await wait(this, 70);
      }
    }
    await wait(this, 500);
    play('win');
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
        this.time.delayedCall(300 + i * 300, () => play('star', i));
        this.tweens.add({ targets: s, scale: 120 / 128, duration: 300, delay: 300 + i * 300, ease: 'Back.easeOut' });
      }
    }
    box.add(text(this, 0, -50, `${this.score}`, 64));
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
      box.add(button(this, 0, 215, 380, 90, '下一关', () => this.scene.restart({ levelId: next.id }), { color: NEON.pink, fontSize: 40 }));
    } else {
      box.add(text(this, 0, 215, '恭喜通关全部关卡！', 34, '#27e07a'));
    }
    box.add(button(this, -100, 310, 180, 70, '重玩', () => this.scene.restart({ levelId: this.level.id }), { color: NEON.purple, fontSize: 30 }));
    box.add(button(this, 100, 310, 180, 70, '地图', () => this.scene.start('Map'), { color: NEON.cyan, fontSize: 30 }));
  }

  private lose(): void {
    this.ended = true;
    this.stopHint();
    play('lose');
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
          .map((x) => `${x.it.coin.toUpperCase()}×${x.left}`)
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
    }, { color: NEON.green, fontSize: 32 });
    plus.setEnabled(owned > 0);
    box.add(plus);
    box.add(button(this, 0, 160, 380, 90, '重新开始', () => this.scene.restart({ levelId: this.level.id }), { color: NEON.pink, fontSize: 38 }));
    box.add(button(this, 0, 260, 240, 70, '返回地图', () => this.scene.start('Map'), { color: NEON.purple, fontSize: 30 }));
  }

  // ---------- hints ----------

  private resetHint(): void {
    this.stopHint();
    this.hintTimer = this.time.delayedCall(HINT_DELAY, () => this.showHint());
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
    if (this.busy || this.ended) return;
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
    return this.busy || this.ended;
  }
}
