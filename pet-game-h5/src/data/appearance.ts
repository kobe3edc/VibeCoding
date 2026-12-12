import { ANIMAL_NAMES, silhouetteOf, type AnimalName, type Silhouette } from './animals'

export type PatternId = 'plain' | 'spots' | 'stripes' | 'freckles' | 'patches'
export type AccessoryId = 'none' | 'bow' | 'flower' | 'scarf' | 'star' | 'glasses' | 'bell'

export interface Palette {
  id: string
  label: string
  flavor: string
  furTop: string
  furBot: string
  belly: string
  accent: string
  cheek: string
  eggTop: string
  eggBot: string
}

export const PALETTES: Palette[] = [
  {
    id: 'sakura',
    label: '樱粉',
    flavor: '棉花糖',
    furTop: '#FFF4FB',
    furBot: '#FFD3EA',
    belly: '#FFE9F4',
    accent: '#FF9EC8',
    cheek: '#FF9EC8',
    eggTop: '#FFE8DE',
    eggBot: '#FFB4A2',
  },
  {
    id: 'mint',
    label: '薄荷',
    flavor: '薄荷',
    furTop: '#E8FFF8',
    furBot: '#A8E8D8',
    belly: '#F0FFF8',
    accent: '#3DB9A8',
    cheek: '#7AD7C8',
    eggTop: '#E0FFF6',
    eggBot: '#8FD9C8',
  },
  {
    id: 'lemon',
    label: '柠檬',
    flavor: '柠檬布丁',
    furTop: '#FFFBE8',
    furBot: '#FFE28A',
    belly: '#FFF8D6',
    accent: '#F0B429',
    cheek: '#FFD166',
    eggTop: '#FFF6D0',
    eggBot: '#F5C84C',
  },
  {
    id: 'cocoa',
    label: '可可',
    flavor: '可可',
    furTop: '#F3E4D6',
    furBot: '#C49A6C',
    belly: '#F7EDE3',
    accent: '#8B5E3C',
    cheek: '#E0B090',
    eggTop: '#F0E0D0',
    eggBot: '#C9A07A',
  },
  {
    id: 'sky',
    label: '晴空',
    flavor: '牛奶',
    furTop: '#EAF6FF',
    furBot: '#8EC8F0',
    belly: '#F4FAFF',
    accent: '#5BB8F5',
    cheek: '#9ED0F5',
    eggTop: '#E8F4FF',
    eggBot: '#8BB8E8',
  },
  {
    id: 'grape',
    label: '葡萄',
    flavor: '葡萄冻',
    furTop: '#F6EEFF',
    furBot: '#C9A8E8',
    belly: '#FAF5FF',
    accent: '#9B6BC7',
    cheek: '#D4B4EE',
    eggTop: '#F0E6FF',
    eggBot: '#B898D8',
  },
  {
    id: 'caramel',
    label: '焦糖',
    flavor: '焦糖',
    furTop: '#FFF0E0',
    furBot: '#E8A060',
    belly: '#FFF6EC',
    accent: '#D4783A',
    cheek: '#F0B888',
    eggTop: '#FFE8D0',
    eggBot: '#E09858',
  },
  {
    id: 'matcha',
    label: '抹茶',
    flavor: '抹茶',
    furTop: '#F2F8E8',
    furBot: '#A8C878',
    belly: '#F7FAF0',
    accent: '#6B9A3E',
    cheek: '#C0D898',
    eggTop: '#EAF4D8',
    eggBot: '#98C070',
  },
  {
    id: 'coral',
    label: '珊瑚',
    flavor: '蜜糖',
    furTop: '#FFECE8',
    furBot: '#FF8A6B',
    belly: '#FFF4F0',
    accent: '#E8664F',
    cheek: '#FFB4A0',
    eggTop: '#FFE4DC',
    eggBot: '#F08068',
  },
  {
    id: 'ink',
    label: '墨灰',
    flavor: '芝麻',
    furTop: '#F0F2F4',
    furBot: '#8A929A',
    belly: '#F7F8F9',
    accent: '#4A5560',
    cheek: '#B0B8C0',
    eggTop: '#E8EAEC',
    eggBot: '#9098A0',
  },
  {
    id: 'peach',
    label: '蜜桃',
    flavor: '水蜜桃',
    furTop: '#FFF0E8',
    furBot: '#FFB08A',
    belly: '#FFF6F0',
    accent: '#F09060',
    cheek: '#FFC8A8',
    eggTop: '#FFE8DC',
    eggBot: '#F0A878',
  },
  {
    id: 'berry',
    label: '蓝莓',
    flavor: '蓝莓',
    furTop: '#EEF0FF',
    furBot: '#7A8AD8',
    belly: '#F6F7FF',
    accent: '#4A5CB8',
    cheek: '#A8B4E8',
    eggTop: '#E8ECFF',
    eggBot: '#7888D0',
  },
]

export const PATTERN_LABELS: Record<PatternId, string> = {
  plain: '素色',
  spots: '圆斑',
  stripes: '条纹',
  freckles: '雀斑',
  patches: '色块',
}

export const ACCESSORY_LABELS: Record<AccessoryId, string> = {
  none: '无配件',
  bow: '蝴蝶结',
  flower: '小花',
  scarf: '围巾',
  star: '星星冠',
  glasses: '圆眼镜',
  bell: '小铃铛',
}

export const PATTERNS: PatternId[] = ['plain', 'spots', 'stripes', 'freckles', 'patches']
export const ACCESSORIES: AccessoryId[] = [
  'none',
  'bow',
  'flower',
  'scarf',
  'star',
  'glasses',
  'bell',
]

export interface PetAppearance {
  userId: string
  animalIndex: number
  animalName: AnimalName
  silhouette: Silhouette
  displayName: string
  paletteId: string
  pattern: PatternId
  accessory: AccessoryId
  /** 0–2 微调：胖瘦 */
  bodyBias: number
  /** 0–2 眼睛大小 */
  eyeBias: number
}

/** 稳定字符串哈希 → 无符号 32 位 */
export function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function pick<T>(seed: number, list: readonly T[], salt: number): T {
  return list[((seed + Math.imul(salt, 2654435761)) >>> 0) % list.length]!
}

export function rollAppearance(userId: string): PetAppearance {
  const seed = hashSeed(`pet-v1:${userId}`)
  const animalIndex = seed % ANIMAL_NAMES.length
  const animalName = ANIMAL_NAMES[animalIndex]!
  const palette = pick(seed, PALETTES, 3)
  const pattern = pick(seed, PATTERNS, 7)
  const accessory = pick(seed, ACCESSORIES, 11)
  const bodyBias = (seed >>> 8) % 3
  const eyeBias = (seed >>> 12) % 3

  return {
    userId,
    animalIndex,
    animalName,
    silhouette: silhouetteOf(animalName),
    displayName: `${palette.flavor}${animalName}`,
    paletteId: palette.id,
    pattern,
    accessory,
    bodyBias,
    eyeBias,
  }
}

export function getPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]!
}

export function appearanceTraits(a: PetAppearance): string[] {
  const pal = getPalette(a.paletteId)
  return [
    `造型·${a.animalName}`,
    `配色·${pal.label}`,
    `花纹·${PATTERN_LABELS[a.pattern]}`,
    `配件·${ACCESSORY_LABELS[a.accessory]}`,
  ]
}

export function evolvedDisplayName(a: PetAppearance): string {
  return `${a.displayName}·觉醒`
}

/** 展示用编号（身份标识，不作稀缺承诺） */
export function petCodeOf(a: PetAppearance): string {
  const seed = hashSeed(`code:${a.userId}:${a.animalIndex}:${a.paletteId}`)
  return `NZ-${String(seed % 1_000_000).padStart(6, '0')}`
}

/** 默认 mock 用户；换用户可演示不同造型 */
export const DEFAULT_MOCK_USER_ID = 'mock-user-nuan-001'

export function nextMockUserId(current: string): string {
  const m = /^mock-user-nuan-(\d+)$/.exec(current)
  const n = m ? Number(m[1]) + 1 : 2
  return `mock-user-nuan-${String(n).padStart(3, '0')}`
}
