export type Special = 'none' | 'lineH' | 'lineV' | 'bomb' | 'rainbow';

export interface Tile {
  id: number;
  /** 0..numColors-1; rainbow tiles use -1. */
  color: number;
  special: Special;
}

export interface Pos {
  r: number;
  c: number;
}

export type EffectKind = 'lineH' | 'lineV' | 'bomb' | 'rainbow' | 'cross' | 'bigBomb' | 'wideCross' | 'board' | 'hammer';

export interface Effect {
  kind: EffectKind;
  pos: Pos;
  /** For rainbow: the color being wiped. */
  color?: number;
  targets?: Pos[];
}

export interface Fall {
  tile: Tile;
  fromR: number;
  toR: number;
  c: number;
  isNew: boolean;
}

/**
 * Cell obstacles. ice: the tile on it matches normally; each clear on the cell removes one layer.
 * chain: the tile can't be swapped or fall; the first clear breaks the chain instead of the tile.
 * crate: the cell holds no tile; a match next to it, or a special hitting it, removes one layer.
 * Tiles fall straight past chained cells and crates.
 */
export type ObstacleKind = 'ice' | 'chain' | 'crate';

export interface ObstacleHit {
  pos: Pos;
  kind: ObstacleKind;
  /** Layers left on this cell after the hit (0 = gone). */
  left: number;
}

export interface Step {
  combo: number;
  cleared: { pos: Pos; tile: Tile }[];
  created: { pos: Pos; tile: Tile }[];
  effects: Effect[];
  falls: Fall[];
  hits: ObstacleHit[];
  score: number;
}

/**
 * Layout rows, one char per cell: `.` empty, `i`/`I` ice with 1/2 layers, `c` chain,
 * `k` chain on 1-layer ice, `x`/`X` crate with 1/2 layers.
 */
export type Layout = string[];

export interface MoveResult {
  valid: boolean;
  steps: Step[];
}

export const BASE_TILE_SCORE = 30;
export const SPECIAL_CREATE_BONUS: Record<Special, number> = {
  none: 0,
  lineH: 120,
  lineV: 120,
  bomb: 200,
  rainbow: 400,
};
export const OBSTACLE_HIT_SCORE = 60;

type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Group {
  cells: Pos[];
  color: number;
  create?: { pos: Pos; special: Special };
}

interface Run {
  cells: Pos[];
  dir: 'h' | 'v';
}

const key = (r: number, c: number) => r * 64 + c;
const unkey = (k: number): Pos => ({ r: Math.floor(k / 64), c: k % 64 });

export class Board {
  readonly rows: number;
  readonly cols: number;
  /** Colours used for refills; endless mode raises it mid-game. */
  numColors: number;
  grid: (Tile | null)[][];
  ice: number[][];
  chain: boolean[][];
  crate: number[][];
  private nextId = 1;
  private rng: Rng;

  constructor(rows: number, cols: number, numColors: number, rng: Rng = Math.random, layout?: Layout) {
    this.rows = rows;
    this.cols = cols;
    this.numColors = numColors;
    this.rng = rng;
    this.grid = [];
    const at = (r: number, c: number) => layout?.[r]?.[c] ?? '.';
    this.ice = this.makeLayer((r, c) => ({ i: 1, I: 2, k: 1 })[at(r, c)] ?? 0);
    this.chain = this.makeLayer((r, c) => at(r, c) === 'c' || at(r, c) === 'k');
    this.crate = this.makeLayer((r, c) => ({ x: 1, X: 2 })[at(r, c)] ?? 0);
    this.fillInitial();
  }

  private makeLayer<T>(f: (r: number, c: number) => T): T[][] {
    return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.cols }, (_, c) => f(r, c)));
  }

  /** Deep copy for look-ahead (hints, simulation). Refills use `rng`, so they won't match the real board. */
  clone(rng: Rng = this.rng): Board {
    const b = Object.create(Board.prototype) as Board;
    Object.assign(b, this);
    b.grid = this.grid.map((row) => row.map((t) => (t ? { ...t } : null)));
    b.ice = this.ice.map((row) => [...row]);
    b.chain = this.chain.map((row) => [...row]);
    b.crate = this.crate.map((row) => [...row]);
    b.rng = rng;
    return b;
  }

  /** Cells whose tile can move (swap / fall). */
  isOpen(r: number, c: number): boolean {
    return this.crate[r][c] <= 0 && !this.chain[r][c];
  }

  /** Places an obstacle on a cell; a crate removes and returns the tile that was there. */
  addObstacle(p: Pos, kind: ObstacleKind, layers = 1): Tile | null {
    if (kind === 'ice') {
      this.ice[p.r][p.c] = Math.max(this.ice[p.r][p.c], layers);
      return null;
    }
    if (kind === 'chain') {
      this.chain[p.r][p.c] = true;
      return null;
    }
    const t = this.grid[p.r][p.c];
    this.grid[p.r][p.c] = null;
    this.chain[p.r][p.c] = false;
    this.crate[p.r][p.c] = layers;
    return t;
  }

  /** Cells left of a kind (ice counts cells, not layers). */
  countObstacles(kind: ObstacleKind): number {
    let n = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (kind === 'ice' ? this.ice[r][c] > 0 : kind === 'chain' ? this.chain[r][c] : this.crate[r][c] > 0) n++;
      }
    }
    return n;
  }

  get(r: number, c: number): Tile | null {
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return null;
    return this.grid[r][c];
  }

  private newTile(color: number, special: Special = 'none'): Tile {
    return { id: this.nextId++, color, special };
  }

  private randomColor(): number {
    return Math.floor(this.rng() * this.numColors);
  }

  fillInitial(): void {
    for (let attempt = 0; attempt < 200; attempt++) {
      this.grid = [];
      for (let r = 0; r < this.rows; r++) {
        const row: (Tile | null)[] = [];
        this.grid.push(row);
        for (let c = 0; c < this.cols; c++) {
          if (this.crate[r][c] > 0) {
            row.push(null);
            continue;
          }
          let color: number;
          do {
            color = this.randomColor();
          } while (
            (c >= 2 && row[c - 1]?.color === color && row[c - 2]?.color === color) ||
            (r >= 2 && this.grid[r - 1][c]?.color === color && this.grid[r - 2][c]?.color === color)
          );
          row.push(this.newTile(color));
        }
      }
      if (this.findMoves().length > 0) return;
    }
  }

  isAdjacent(a: Pos, b: Pos): boolean {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  private swapCells(a: Pos, b: Pos): void {
    const t = this.grid[a.r][a.c];
    this.grid[a.r][a.c] = this.grid[b.r][b.c];
    this.grid[b.r][b.c] = t;
  }

  /** Swap tile at `a` into `b`. Reverts and returns valid=false if nothing would clear. */
  trySwap(a: Pos, b: Pos): MoveResult {
    if (!this.isAdjacent(a, b)) return { valid: false, steps: [] };
    const ta = this.get(a.r, a.c);
    const tb = this.get(b.r, b.c);
    if (!ta || !tb || !this.isOpen(a.r, a.c) || !this.isOpen(b.r, b.c)) return { valid: false, steps: [] };

    this.swapCells(a, b);

    const combo = this.specialCombo(ta, tb, b);
    if (combo) return { valid: true, steps: this.resolve(combo, [a, b]) };

    if (this.findGroups([a, b]).length === 0) {
      this.swapCells(a, b);
      return { valid: false, steps: [] };
    }
    return { valid: true, steps: this.resolve(null, [a, b]) };
  }

  /** Effects for special+special or rainbow+anything swaps. `at` is where tile `moved` landed. */
  private specialCombo(moved: Tile, other: Tile, at: Pos): { cells: Set<number>; effects: Effect[]; preTriggered: Set<number> } | null {
    const sa = moved.special;
    const sb = other.special;
    const isLine = (s: Special) => s === 'lineH' || s === 'lineV';
    const cells = new Set<number>();
    const effects: Effect[] = [];
    const preTriggered = new Set<number>([moved.id, other.id]);
    const otherPos = this.findTile(other.id)!;
    cells.add(key(at.r, at.c));
    cells.add(key(otherPos.r, otherPos.c));

    if (sa === 'rainbow' || sb === 'rainbow') {
      if (sa === 'rainbow' && sb === 'rainbow') {
        for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) cells.add(key(r, c));
        effects.push({ kind: 'board', pos: at });
        return { cells, effects, preTriggered };
      }
      const rainbowPos = sa === 'rainbow' ? at : otherPos;
      const partner = sa === 'rainbow' ? other : moved;
      const targets: Pos[] = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const t = this.grid[r][c];
          if (t && t.color === partner.color) {
            targets.push({ r, c });
            cells.add(key(r, c));
            // Rainbow + special: every tile of that color becomes the special and detonates.
            if (partner.special !== 'none' && t.id !== partner.id) {
              t.special = partner.special === 'bomb' ? 'bomb' : this.rng() < 0.5 ? 'lineH' : 'lineV';
            }
          }
        }
      }
      if (partner.special !== 'none') preTriggered.delete(partner.id);
      effects.push({ kind: 'rainbow', pos: rainbowPos, color: partner.color, targets });
      return { cells, effects, preTriggered };
    }

    if (sa === 'none' || sb === 'none') return null;

    if (isLine(sa) && isLine(sb)) {
      for (let c = 0; c < this.cols; c++) cells.add(key(at.r, c));
      for (let r = 0; r < this.rows; r++) cells.add(key(r, at.c));
      effects.push({ kind: 'cross', pos: at });
    } else if (sa === 'bomb' && sb === 'bomb') {
      this.addArea(cells, at, 2);
      effects.push({ kind: 'bigBomb', pos: at });
    } else {
      for (let d = -1; d <= 1; d++) {
        for (let c = 0; c < this.cols; c++) if (this.inBounds(at.r + d, c)) cells.add(key(at.r + d, c));
        for (let r = 0; r < this.rows; r++) if (this.inBounds(r, at.c + d)) cells.add(key(r, at.c + d));
      }
      effects.push({ kind: 'wideCross', pos: at });
    }
    return { cells, effects, preTriggered };
  }

  private inBounds(r: number, c: number): boolean {
    return r >= 0 && c >= 0 && r < this.rows && c < this.cols;
  }

  private addArea(cells: Set<number>, center: Pos, radius: number): void {
    for (let r = center.r - radius; r <= center.r + radius; r++) {
      for (let c = center.c - radius; c <= center.c + radius; c++) {
        if (this.inBounds(r, c)) cells.add(key(r, c));
      }
    }
  }

  findTile(id: number): Pos | null {
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.grid[r][c]?.id === id) return { r, c };
    return null;
  }

  /** Hammer prop: smash one tile (specials detonate) or one obstacle layer. */
  hammer(p: Pos): Step[] {
    if (!this.inBounds(p.r, p.c) || (!this.get(p.r, p.c) && this.crate[p.r][p.c] <= 0)) return [];
    const cells = new Set<number>([key(p.r, p.c)]);
    return this.resolve({ cells, effects: [{ kind: 'hammer', pos: p }], preTriggered: new Set() }, []);
  }

  private findRuns(): Run[] {
    const runs: Run[] = [];
    const scan = (dir: 'h' | 'v') => {
      const outer = dir === 'h' ? this.rows : this.cols;
      const inner = dir === 'h' ? this.cols : this.rows;
      for (let o = 0; o < outer; o++) {
        let start = 0;
        for (let i = 1; i <= inner; i++) {
          const prev = dir === 'h' ? this.grid[o][i - 1] : this.grid[i - 1][o];
          const cur = i < inner ? (dir === 'h' ? this.grid[o][i] : this.grid[i][o]) : null;
          const same = cur && prev && cur.color >= 0 && cur.color === prev.color;
          if (!same) {
            if (i - start >= 3) {
              const startTile = dir === 'h' ? this.grid[o][start] : this.grid[start][o];
              if (startTile && startTile.color >= 0) {
                const cells: Pos[] = [];
                for (let j = start; j < i; j++) cells.push(dir === 'h' ? { r: o, c: j } : { r: j, c: o });
                runs.push({ cells, dir });
              }
            }
            start = i;
          }
        }
      }
    };
    scan('h');
    scan('v');
    return runs;
  }

  findGroups(prefer: Pos[]): Group[] {
    const runs = this.findRuns();
    if (runs.length === 0) return [];
    const parent = runs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map<number, number>();
    runs.forEach((run, i) => {
      for (const p of run.cells) {
        const k = key(p.r, p.c);
        const prev = owner.get(k);
        if (prev !== undefined) parent[find(i)] = find(prev);
        else owner.set(k, i);
      }
    });
    const byRoot = new Map<number, Run[]>();
    runs.forEach((run, i) => {
      const root = find(i);
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root)!.push(run);
    });

    const groups: Group[] = [];
    for (const groupRuns of byRoot.values()) {
      const cellKeys = new Set<number>();
      const hKeys = new Set<number>();
      const vKeys = new Set<number>();
      let longest = groupRuns[0];
      for (const run of groupRuns) {
        if (run.cells.length > longest.cells.length) longest = run;
        for (const p of run.cells) {
          const k = key(p.r, p.c);
          cellKeys.add(k);
          (run.dir === 'h' ? hKeys : vKeys).add(k);
        }
      }
      const cells = [...cellKeys].map(unkey);
      const color = this.grid[cells[0].r][cells[0].c]!.color;
      const hasH = groupRuns.some((r) => r.dir === 'h');
      const hasV = groupRuns.some((r) => r.dir === 'v');

      let special: Special = 'none';
      if (longest.cells.length >= 5) special = 'rainbow';
      else if (hasH && hasV) special = 'bomb';
      else if (longest.cells.length === 4) special = longest.dir === 'h' ? 'lineH' : 'lineV';

      const group: Group = { cells, color };
      if (special !== 'none') {
        let pos = prefer.find((p) => cellKeys.has(key(p.r, p.c)));
        if (!pos && special === 'bomb') {
          const k = [...hKeys].find((k) => vKeys.has(k));
          if (k !== undefined) pos = unkey(k);
        }
        if (!pos) pos = longest.cells[Math.floor(longest.cells.length / 2)];
        group.create = { pos, special };
      }
      groups.push(group);
    }
    return groups;
  }

  /** Expand a clear set through any specials it contains. */
  private expand(cells: Set<number>, effects: Effect[], triggered: Set<number>): void {
    const queue = [...cells];
    while (queue.length) {
      const k = queue.pop()!;
      const p = unkey(k);
      const t = this.grid[p.r][p.c];
      if (!t || t.special === 'none' || triggered.has(t.id)) continue;
      triggered.add(t.id);
      const add = (r: number, c: number) => {
        if (!this.inBounds(r, c)) return;
        const nk = key(r, c);
        if (!cells.has(nk)) {
          cells.add(nk);
          queue.push(nk);
        }
      };
      if (t.special === 'lineH') {
        for (let c = 0; c < this.cols; c++) add(p.r, c);
        effects.push({ kind: 'lineH', pos: p });
      } else if (t.special === 'lineV') {
        for (let r = 0; r < this.rows; r++) add(r, p.c);
        effects.push({ kind: 'lineV', pos: p });
      } else if (t.special === 'bomb') {
        for (let r = p.r - 1; r <= p.r + 1; r++) for (let c = p.c - 1; c <= p.c + 1; c++) add(r, c);
        effects.push({ kind: 'bomb', pos: p });
      } else if (t.special === 'rainbow') {
        const color = this.mostCommonColor();
        const targets: Pos[] = [];
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            if (this.grid[r][c]?.color === color) {
              add(r, c);
              targets.push({ r, c });
            }
          }
        }
        effects.push({ kind: 'rainbow', pos: p, color, targets });
      }
    }
  }

  private mostCommonColor(): number {
    const counts = new Array(this.numColors).fill(0);
    for (const row of this.grid) for (const t of row) if (t && t.color >= 0) counts[t.color]++;
    return counts.indexOf(Math.max(...counts));
  }

  private resolve(
    initial: { cells: Set<number>; effects: Effect[]; preTriggered: Set<number> } | null,
    swapPos: Pos[],
  ): Step[] {
    const steps: Step[] = [];
    let combo = 0;
    let pending = initial;
    for (let guard = 0; guard < 100; guard++) {
      let cells: Set<number>;
      let effects: Effect[];
      let triggered: Set<number>;
      let creates: { pos: Pos; special: Special; color: number; cells: Pos[] }[] = [];
      const matched: Pos[] = [];
      let bonus = 0;

      if (pending) {
        cells = pending.cells;
        effects = pending.effects;
        triggered = pending.preTriggered;
        pending = null;
      } else {
        const groups = this.findGroups(combo === 0 ? swapPos : []);
        if (groups.length === 0) break;
        cells = new Set();
        effects = [];
        triggered = new Set();
        for (const g of groups) {
          for (const p of g.cells) cells.add(key(p.r, p.c));
          matched.push(...g.cells);
          if (g.create) {
            creates.push({ ...g.create, color: g.create.special === 'rainbow' ? -1 : g.color, cells: g.cells });
            bonus += SPECIAL_CREATE_BONUS[g.create.special];
          }
        }
      }
      combo++;
      this.expand(cells, effects, triggered);

      const cleared: Step['cleared'] = [];
      const hits: ObstacleHit[] = [];
      const cratesHit = new Set<number>();
      const hitCrate = (r: number, c: number) => {
        if (!this.inBounds(r, c) || this.crate[r][c] <= 0 || cratesHit.has(key(r, c))) return;
        cratesHit.add(key(r, c));
        hits.push({ pos: { r, c }, kind: 'crate', left: --this.crate[r][c] });
      };
      for (const k of cells) {
        const p = unkey(k);
        if (this.crate[p.r][p.c] > 0) {
          hitCrate(p.r, p.c);
          continue;
        }
        const t = this.grid[p.r][p.c];
        if (!t) continue;
        if (this.chain[p.r][p.c]) {
          this.chain[p.r][p.c] = false;
          hits.push({ pos: p, kind: 'chain', left: 0 });
          continue;
        }
        cleared.push({ pos: p, tile: t });
        this.grid[p.r][p.c] = null;
        if (this.ice[p.r][p.c] > 0) hits.push({ pos: p, kind: 'ice', left: --this.ice[p.r][p.c] });
      }
      for (const p of matched) {
        hitCrate(p.r - 1, p.c);
        hitCrate(p.r + 1, p.c);
        hitCrate(p.r, p.c - 1);
        hitCrate(p.r, p.c + 1);
      }
      const created: Step['created'] = [];
      for (const cr of creates) {
        // The preferred cell may still hold a tile whose chain just broke; use another cleared cell.
        const free = (p: Pos) => !this.grid[p.r][p.c] && this.isOpen(p.r, p.c);
        const pos = free(cr.pos) ? cr.pos : cr.cells.find(free);
        if (!pos) continue;
        const t = this.newTile(cr.color, cr.special);
        this.grid[pos.r][pos.c] = t;
        created.push({ pos, tile: t });
      }
      const falls = this.applyGravity();
      const score = cleared.length * BASE_TILE_SCORE * combo + bonus + hits.length * OBSTACLE_HIT_SCORE;
      steps.push({ combo, cleared, created, effects, falls, hits, score });
    }
    return steps;
  }

  private applyGravity(): Fall[] {
    const falls: Fall[] = [];
    for (let c = 0; c < this.cols; c++) {
      // Movable slots, bottom to top; chained cells and crates are skipped over.
      const open: number[] = [];
      for (let r = this.rows - 1; r >= 0; r--) if (this.isOpen(r, c)) open.push(r);
      let w = 0;
      for (let i = 0; i < open.length; i++) {
        const r = open[i];
        const t = this.grid[r][c];
        if (!t) continue;
        const to = open[w];
        if (to !== r) {
          this.grid[to][c] = t;
          this.grid[r][c] = null;
          falls.push({ tile: t, fromR: r, toR: to, c, isNew: false });
        }
        w++;
      }
      for (let i = w; i < open.length; i++) {
        const t = this.newTile(this.randomColor());
        this.grid[open[i]][c] = t;
        falls.push({ tile: t, fromR: -1 - (i - w), toR: open[i], c, isNew: true });
      }
    }
    return falls;
  }

  private wouldMatch(a: Pos, b: Pos): boolean {
    const ta = this.grid[a.r][a.c];
    const tb = this.grid[b.r][b.c];
    if (!ta || !tb || !this.isOpen(a.r, a.c) || !this.isOpen(b.r, b.c)) return false;
    if (ta.special === 'rainbow' || tb.special === 'rainbow') return true;
    if (ta.special !== 'none' && tb.special !== 'none') return true;
    this.swapCells(a, b);
    const ok = this.matchAt(a) || this.matchAt(b);
    this.swapCells(a, b);
    return ok;
  }

  private matchAt(p: Pos): boolean {
    const t = this.grid[p.r][p.c];
    if (!t || t.color < 0) return false;
    const same = (r: number, c: number) => this.get(r, c)?.color === t.color;
    let h = 1;
    for (let c = p.c - 1; same(p.r, c); c--) h++;
    for (let c = p.c + 1; same(p.r, c); c++) h++;
    if (h >= 3) return true;
    let v = 1;
    for (let r = p.r - 1; same(r, p.c); r--) v++;
    for (let r = p.r + 1; same(r, p.c); r++) v++;
    return v >= 3;
  }

  findMoves(): [Pos, Pos][] {
    const moves: [Pos, Pos][] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (c + 1 < this.cols && this.wouldMatch({ r, c }, { r, c: c + 1 })) moves.push([{ r, c }, { r, c: c + 1 }]);
        if (r + 1 < this.rows && this.wouldMatch({ r, c }, { r: r + 1, c })) moves.push([{ r, c }, { r: r + 1, c }]);
      }
    }
    return moves;
  }

  /** Rearrange existing tiles so there is no immediate match and at least one move. */
  shuffle(depth = 0): void {
    const cells: Pos[] = [];
    const tiles: Tile[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const t = this.grid[r][c];
        if (t && this.isOpen(r, c)) {
          cells.push({ r, c });
          tiles.push(t);
        }
      }
    }
    for (let attempt = 0; attempt < 300; attempt++) {
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
      }
      cells.forEach((p, i) => (this.grid[p.r][p.c] = tiles[i]));
      if (this.findRuns().length === 0 && this.findMoves().length > 0) return;
    }
    if (depth >= 20) return;
    // Pathological colour distribution: recolour normal tiles instead.
    for (const t of tiles) if (t.special === 'none') t.color = this.randomColor();
    if (this.findRuns().length > 0 || this.findMoves().length === 0) this.shuffle(depth + 1);
  }
}
