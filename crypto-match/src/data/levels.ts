import raw from './levels.json';
import type { Layout, ObstacleKind } from '../core/board';

export const COINS = ['btc', 'eth', 'sol', 'bnb', 'doge', 'usdt'] as const;
export type CoinId = (typeof COINS)[number];

export const COIN_NAMES: Record<CoinId, string> = {
  btc: 'BTC',
  eth: 'ETH',
  sol: 'SOL',
  bnb: 'BNB',
  doge: 'DOGE',
  usdt: 'USDT',
};

export const COIN_COLORS: Record<CoinId, number> = {
  btc: 0xff9a1f,
  eth: 0x8a6bff,
  sol: 0x2de2e6,
  bnb: 0xffd400,
  doge: 0xff3d7f,
  usdt: 0x27e07a,
};

export type PropId = 'hammer' | 'shuffle' | 'plus5';

export const PROP_NAMES: Record<PropId, string> = {
  hammer: '锤子',
  shuffle: '洗牌',
  plus5: '+5步',
};

export const OBSTACLE_NAMES: Record<ObstacleKind, string> = {
  ice: '冰块',
  chain: '锁链',
  crate: '木箱',
};

const CLEAR_VERB: Record<ObstacleKind, string> = {
  ice: '打碎所有冰块',
  chain: '解开所有锁链',
  crate: '砸开所有木箱',
};

export interface CollectItem {
  coin: CoinId;
  count: number;
}

export type Goal =
  | { type: 'score'; target: number }
  | { type: 'collect'; items: CollectItem[] }
  /** Remove every obstacle of the listed kinds (and optionally collect coins too). */
  | { type: 'clear'; kinds: ObstacleKind[]; items?: CollectItem[] };

export interface LevelConfig {
  id: number;
  moves: number;
  colors: number;
  goal: Goal;
  stars: [number, number, number];
  reward?: Partial<Record<PropId, number>>;
  layout?: Layout;
}

export const LEVELS = raw as LevelConfig[];

const collectText = (items: CollectItem[]) => '收集 ' + items.map((i) => `${COIN_NAMES[i.coin]}×${i.count}`).join('、');

export function goalText(goal: Goal): string {
  if (goal.type === 'score') return `达到 ${goal.target} 分`;
  if (goal.type === 'collect') return collectText(goal.items);
  const parts = goal.kinds.map((k) => CLEAR_VERB[k]);
  if (goal.items?.length) parts.push(collectText(goal.items));
  return parts.join('，');
}

/** Obstacle kinds present in a level's layout, in introduction order. */
export function obstaclesIn(level: LevelConfig): ObstacleKind[] {
  const s = (level.layout ?? []).join('');
  const kinds: ObstacleKind[] = [];
  if (/[iIk]/.test(s)) kinds.push('ice');
  if (/[ck]/.test(s)) kinds.push('chain');
  if (/[xX]/.test(s)) kinds.push('crate');
  return kinds;
}
