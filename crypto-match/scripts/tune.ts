// Searches one knob per level (moves for collect goals, score target for score goals) so the
// chosen bot hits a target win rate, then derives star thresholds from winning scores.
// Usage: node scripts/tune.ts [--runs=150] > src/data/levels.json
import { playLevel, type Level } from './sim-lib.ts';

const runs = Number(process.argv.find((a) => a.startsWith('--runs='))?.split('=')[1] ?? 150);

type Template = Omit<Level, 'stars'> & {
  knob: 'moves' | 'target';
  bot: 'random' | 'casual' | 'greedy';
  win: number;
  reward: Record<string, number>;
};

const T: Template[] = [
  { id: 1, moves: 20, colors: 5, goal: { type: 'score', target: 0 }, knob: 'target', bot: 'casual', win: 99, reward: { hammer: 1 } },
  { id: 2, moves: 0, colors: 5, goal: { type: 'collect', items: [{ coin: 'btc', count: 20 }] }, knob: 'moves', bot: 'casual', win: 98, reward: { shuffle: 1 } },
  { id: 3, moves: 18, colors: 5, goal: { type: 'score', target: 0 }, knob: 'target', bot: 'casual', win: 96, reward: { plus5: 1 } },
  { id: 4, moves: 0, colors: 5, goal: { type: 'collect', items: [{ coin: 'eth', count: 24 }, { coin: 'sol', count: 24 }] }, knob: 'moves', bot: 'casual', win: 88, reward: { hammer: 1 } },
  { id: 5, moves: 20, colors: 6, goal: { type: 'score', target: 0 }, knob: 'target', bot: 'casual', win: 80, reward: { shuffle: 1, plus5: 1 } },
  { id: 6, moves: 0, colors: 6, goal: { type: 'collect', items: [{ coin: 'doge', count: 30 }] }, knob: 'moves', bot: 'casual', win: 73, reward: { hammer: 1 } },
  { id: 7, moves: 0, colors: 6, goal: { type: 'collect', items: [{ coin: 'bnb', count: 25 }, { coin: 'usdt', count: 25 }] }, knob: 'moves', bot: 'casual', win: 65, reward: { plus5: 1 } },
  { id: 8, moves: 22, colors: 6, goal: { type: 'score', target: 0 }, knob: 'target', bot: 'casual', win: 58, reward: { hammer: 1, shuffle: 1 } },
  { id: 9, moves: 0, colors: 6, goal: { type: 'collect', items: [{ coin: 'btc', count: 30 }, { coin: 'eth', count: 30 }] }, knob: 'moves', bot: 'casual', win: 51, reward: { plus5: 1, hammer: 1 } },
  { id: 10, moves: 0, colors: 6, goal: { type: 'collect', items: [{ coin: 'btc', count: 28 }, { coin: 'sol', count: 28 }, { coin: 'doge', count: 28 }] }, knob: 'moves', bot: 'casual', win: 44, reward: { hammer: 2, shuffle: 2, plus5: 2 } },
];

function withKnob(t: Template, v: number): Level {
  const level: Level = { id: t.id, moves: t.moves, colors: t.colors, goal: structuredClone(t.goal), stars: [0, 0, 0] };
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
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];

const out = [];
for (const t of T) {
  // Win rate rises with moves and falls with target; binary-search the knob.
  let lo = t.knob === 'moves' ? 6 : 500;
  let hi = t.knob === 'moves' ? 45 : 30000;
  const step = t.knob === 'moves' ? 1 : 100;
  while (hi - lo > step) {
    const mid = t.knob === 'moves' ? Math.floor((lo + hi) / 2) : round((lo + hi) / 2);
    const { win } = evaluate(withKnob(t, mid), t.bot);
    const easierAtMid = win >= t.win;
    if (t.knob === 'moves') easierAtMid ? (hi = mid) : (lo = mid);
    else easierAtMid ? (lo = mid) : (hi = mid);
  }
  const knob = t.knob === 'moves' ? hi : lo;
  const level = withKnob(t, knob);
  // Two stars for a typical win, three for a strong (greedy-level) one.
  const casual = evaluate(level, 'casual').scores.sort((a, b) => a - b);
  const strong = evaluate(level, 'greedy').scores.sort((a, b) => a - b);
  const s1 = level.goal.type === 'score' ? level.goal.target : round(pct(casual, 0.05));
  const s2 = Math.max(s1 + 500, round(pct(casual, 0.6)));
  const s3 = Math.max(s2 + 500, round(pct(strong, 0.6)));
  level.stars = [s1, s2, s3];
  const final = { ...level, reward: t.reward };
  out.push(final);
  console.error(`L${t.id}: ${t.knob}=${knob} -> ${t.bot} win ~${t.win}% stars ${level.stars.join('/')}`);
}

console.log('[\n' + out.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n]');
