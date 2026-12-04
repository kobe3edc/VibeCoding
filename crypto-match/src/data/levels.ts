import raw from './levels.json';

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

export type Goal =
  | { type: 'score'; target: number }
  | { type: 'collect'; items: { coin: CoinId; count: number }[] };

export interface LevelConfig {
  id: number;
  moves: number;
  colors: number;
  goal: Goal;
  stars: [number, number, number];
  reward?: Partial<Record<PropId, number>>;
}

export const LEVELS = raw as LevelConfig[];

export function goalText(goal: Goal): string {
  if (goal.type === 'score') return `达到 ${goal.target} 分`;
  return '收集 ' + goal.items.map((i) => `${COIN_NAMES[i.coin]}×${i.count}`).join('、');
}
