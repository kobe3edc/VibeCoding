// Searches one knob per level (moves for collect/clear goals, score target for score goals) so the
// casual bot hits a target win rate on a smooth curve, then derives star thresholds from winning scores.
// Usage: node scripts/tune.ts [--runs=150] [--only=7,9] > levels.json
//   With --only, prints just those levels (one JSON object per line) for merging by hand.
import { playLevel, type Level } from './sim-lib.ts';

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const runs = Number(arg('runs') ?? 150);
const only = arg('only')?.split(',').map(Number);

type Template = Omit<Level, 'stars' | 'id'> & {
  knob: 'moves' | 'target';
  reward?: Record<string, number>;
  /** First level with a new obstacle: target a slightly higher win rate. */
  intro?: boolean;
};

const N = '........';
const score = (moves: number, colors: number, extra: Partial<Template> = {}): Template => ({
  moves,
  colors,
  goal: { type: 'score', target: 0 },
  knob: 'target',
  ...extra,
});
const collect = (colors: number, items: [string, number][], extra: Partial<Template> = {}): Template => ({
  moves: 0,
  colors,
  goal: { type: 'collect', items: items.map(([coin, count]) => ({ coin, count })) },
  knob: 'moves',
  ...extra,
});
const clear = (
  colors: number,
  kinds: ('ice' | 'chain' | 'crate')[],
  layout: string[],
  items: [string, number][] = [],
  extra: Partial<Template> = {},
): Template => ({
  moves: 0,
  colors,
  goal: { type: 'clear', kinds, ...(items.length ? { items: items.map(([coin, count]) => ({ coin, count })) } : {}) },
  layout,
  knob: 'moves',
  ...extra,
});

const T: Template[] = [
  /* 1 */ score(20, 5, { reward: { hammer: 1 } }),
  /* 2 */ collect(5, [['btc', 20]], { reward: { shuffle: 1 } }),
  /* 3 */ score(18, 5, { reward: { plus5: 1 } }),
  /* 4 */ collect(5, [['eth', 24], ['sol', 24]]),
  /* 5 */ score(20, 6, { reward: { hammer: 1 } }),
  /* 6 */ collect(6, [['doge', 28]], { reward: { shuffle: 1 } }),
  /* 7 ice intro */ clear(6, ['ice'], [N, N, '..iiii..', '..iiii..', '..iiii..', '..iiii..', N, N], [], { intro: true, reward: { hammer: 1 } }),
  /* 8 */ collect(6, [['bnb', 25], ['usdt', 25]], { reward: { plus5: 1 } }),
  /* 9 */ clear(6, ['ice'], [N, N, '.i....i.', '..i..i..', '..i..i..', '.i....i.', '..iiii..', N]),
  /* 10 */ clear(6, ['ice'], [N, N, 'iiiiiiii', N, N, 'iiiiiiii', N, N], [['eth', 20]], { reward: { hammer: 1, shuffle: 1 } }),
  /* 11 thick ice */ clear(6, ['ice'], [N, N, '..IIII..', '..I..I..', '..I..I..', '..IIII..', N, N], [], { reward: { plus5: 1 } }),
  /* 12 chain intro */ clear(6, ['chain'], [N, N, '...cc...', '..c..c..', '..c..c..', '...cc...', N, N], [], { intro: true, reward: { hammer: 1 } }),
  /* 13 */ clear(6, ['chain'], [N, N, '.c....c.', '..cccc..', N, '.c....c.', N, N], [['sol', 20]]),
  /* 14 */ clear(6, ['ice', 'chain'], [N, N, '..ikki..', '..i..i..', '..i..i..', '..ikki..', N, N], [], { reward: { shuffle: 1 } }),
  /* 15 */ score(22, 6, { layout: ['cc....cc', N, N, '...cc...', '...cc...', N, N, 'cc....cc'], reward: { plus5: 1 } }),
  /* 16 crate intro */ clear(6, ['crate'], [N, N, '..x..x..', '...xx...', '...xx...', '..x..x..', N, N], [], { intro: true, reward: { hammer: 1 } }),
  /* 17 */ clear(6, ['crate'], [N, '.x....x.', N, '..x..x..', N, '.x....x.', N, N], [['doge', 20]]),
  /* 18 */ clear(6, ['ice', 'crate'], [N, N, 'iiXXXXii', 'iiiiiiii', N, N, N, N], [], { reward: { shuffle: 1 } }),
  /* 19 */ clear(6, ['chain', 'crate'], [N, '..c..c..', '..x..x..', '..x..x..', '..c..c..', N, 'xx....xx', N]),
  /* 20 */ clear(6, ['crate'], [N, N, 'x.x..x.x', N, N, 'x.x..x.x', N, N], [['btc', 24], ['eth', 24]], { reward: { hammer: 2, plus5: 1 } }),
  /* 21 */ clear(6, ['ice'], [N, N, N, 'IIIIIIII', 'iiiiiiii', N, N, N]),
  /* 22 */ clear(6, ['chain'], [N, N, '..cccc..', '..c..c..', '..c..c..', '..cccc..', N, N], [], { reward: { shuffle: 1 } }),
  /* 23 */ score(22, 6, { layout: [N, N, 'xx....xx', N, '...XX...', N, 'xx....xx', N], reward: { plus5: 1 } }),
  /* 24 */ clear(6, ['crate'], [N, N, N, 'XXXXXXXX', N, N, N, N], [], { reward: { hammer: 1 } }),
  /* 25 */ clear(6, ['ice', 'chain', 'crate'], [N, '.x....x.', '..kiik..', '..iXXi..', '..iXXi..', '..kiik..', '.x....x.', N], [], { reward: { shuffle: 1, plus5: 1 } }),
  /* 26 */ clear(6, ['ice', 'chain'], [N, '.I.II.I.', N, '..k..k..', '..k..k..', N, '.I.II.I.', N]),
  /* 27 */ clear(6, ['crate'], ['x......x', '.x....x.', '..x..x..', N, N, '..x..x..', '.x....x.', 'x......x'], [['bnb', 25], ['usdt', 25]], { reward: { hammer: 1 } }),
  /* 28 */ clear(6, ['ice', 'chain', 'crate'], [N, '.kkkkkk.', N, '..IIII..', '.xxxxxx.', N, '..iiii..', N], [], { reward: { plus5: 1 } }),
  /* 29 */ clear(6, ['ice', 'crate'], [N, 'XiiiiiiX', 'X......X', 'XiiiiiiX', 'XiiiiiiX', 'X......X', 'XiiiiiiX', N], [], { reward: { hammer: 1, shuffle: 1 } }),
  /* 30 */ clear(6, ['ice', 'chain', 'crate'], [N, '.k....k.', '..XXXX..', '.iX..Xi.', '.iX..Xi.', '..XXXX..', '.k....k.', N], [], { reward: { hammer: 2, shuffle: 2, plus5: 2 } }),
];

/** Casual-bot win-rate target: 99% at level 1 easing down to ~42% at the last level. */
function targetWin(id: number, intro = false): number {
  const t = (id - 1) / (T.length - 1);
  const base = 99 - 57 * Math.pow(t, 1.1);
  return Math.round(Math.min(99, base + (intro ? 7 : 0)));
}

function withKnob(t: Template, id: number, v: number): Level {
  const level: Level = { id, moves: t.moves, colors: t.colors, goal: structuredClone(t.goal), stars: [0, 0, 0] };
  if (t.layout) level.layout = t.layout;
  if (t.knob === 'moves') level.moves = v;
  else if (level.goal.type === 'score') level.goal.target = v;
  return level;
}

function evaluate(level: Level, bot: string): { win: number; scores: number[] } {
  let wins = 0;
  const scores: number[] = [];
  for (let i = 0; i < runs; i++) {
    const r = playLevel(level, level.id * 7919 + 500000 + i, bot);
    if (r.won) {
      wins++;
      scores.push(r.score);
    }
  }
  return { win: (wins / runs) * 100, scores };
}

const round = (n: number, step = 100) => Math.round(n / step) * step;
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

const out: object[] = [];
T.forEach((t, i) => {
  const id = i + 1;
  if (only && !only.includes(id)) return;
  const want = targetWin(id, t.intro);
  // Win rate rises with moves and falls with target; binary-search the knob.
  let lo = t.knob === 'moves' ? 6 : 500;
  let hi = t.knob === 'moves' ? 60 : 30000;
  const step = t.knob === 'moves' ? 1 : 100;
  while (hi - lo > step) {
    const mid = t.knob === 'moves' ? Math.floor((lo + hi) / 2) : round((lo + hi) / 2);
    const { win } = evaluate(withKnob(t, id, mid), 'casual');
    const easierAtMid = win >= want;
    if (t.knob === 'moves') easierAtMid ? (hi = mid) : (lo = mid);
    else easierAtMid ? (lo = mid) : (hi = mid);
  }
  const knob = t.knob === 'moves' ? hi : lo;
  const level = withKnob(t, id, knob);
  // One star for any win, two for a typical win, three for a strong (greedy-level) one.
  const casual = evaluate(level, 'casual').scores.sort((a, b) => a - b);
  const strong = evaluate(level, 'greedy').scores.sort((a, b) => a - b);
  const s1 = level.goal.type === 'score' ? level.goal.target : round(pct(casual, 0.05));
  const s2 = Math.max(s1 + 500, round(pct(casual, 0.6)));
  const s3 = Math.max(s2 + 500, round(pct(strong, 0.6)));
  level.stars = [s1, s2, s3];
  const { layout, ...rest } = level;
  out.push({ ...rest, ...(t.reward ? { reward: t.reward } : {}), ...(layout ? { layout } : {}) });
  console.error(`L${id}: ${t.knob}=${knob} -> casual win ~${want}% stars ${level.stars.join('/')}`);
});

console.log(only ? out.map((l) => JSON.stringify(l)).join('\n') : '[\n' + out.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n]');
