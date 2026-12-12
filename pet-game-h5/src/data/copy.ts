/**
 * 对外话术口径（策划 2.6.9）：统一用「专属造型」
 * 禁用：全世界只有这一只 / 独一无二 / 绝无仅有 / 全服唯一 / 不会撞款 / 限量唯一
 */

export const COPY = {
  brandTagline: '孵一只专属造型的小宠物',
  eggHint: '每颗蛋都会孵出你的专属造型',
  hatchReveal: (name: string) => `破壳啦！这是你的专属造型：${name}`,
  hatchWithHelp: (from: string, name: string) =>
    `${from} 帮你暖破壳了！这是你的专属造型：${name}`,
  birthTitle: '专属造型 · 出生证明',
  shareHelpHatch:
    '我的蛋快破壳了，帮我暖一下，一起看看会孵出什么专属造型',
  shareShowPet: '我的专属造型宠物破壳了，来看看它吧',
  shareEvolve: '我的专属造型宠物长大了',
  collideFaq:
    '每只宠物都是按你的蛋随机生成的专属造型，好友之间的宠物会尽量保持明显不同',
} as const
