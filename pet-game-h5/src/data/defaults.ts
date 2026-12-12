import {
  DEFAULT_MOCK_USER_ID,
  petCodeOf,
  rollAppearance,
} from './appearance'
import type { DailyTask, Friend, GameState } from '../types'

export const EGG_TEMP_MAX = 100
export const WARM_PER_TAP = 12
export const WARM_DAILY_LIMIT = 8
export const HELP_WARM = 18
export const FEED_COST = 1
export const FEED_HUNGER = 28
export const FEED_EXP = 18
export const PET_MOOD = 16
export const PET_EXP = 10
export const EXP_PER_LEVEL = 60
export const EVO_LEVEL_NEED = 3
export const HEART_CAP = 30
export const HEART_INTERVAL_MS = 20_000 // prototype: faster than real 2–4h

function makeFriends(): Friend[] {
  const specs = [
    { id: 'f1', name: '小桃', stage: 'grown' as const },
    { id: 'f2', name: '阿柠', stage: 'baby' as const },
    { id: 'f3', name: '北北', stage: 'evolved' as const },
  ]
  return specs.map((s) => {
    const appearance = rollAppearance(`friend-${s.id}`)
    return {
      ...s,
      petName: appearance.displayName,
      helpedToday: false,
      visitedToday: false,
      appearance,
    }
  })
}

export function makeDailyTasks(): DailyTask[] {
  return [
    {
      id: 'feed',
      title: '喂食 1 次',
      desc: '给宠物喂一点粮',
      target: 1,
      progress: 0,
      rewardHearts: 8,
      rewardFood: 1,
      rewardPoints: 2,
      done: false,
      claimed: false,
    },
    {
      id: 'help',
      title: '帮好友孵蛋 1 次',
      desc: '去好友家暖一下蛋',
      target: 1,
      progress: 0,
      rewardHearts: 10,
      rewardFood: 1,
      rewardPoints: 3,
      done: false,
      claimed: false,
    },
    {
      id: 'share',
      title: '分享邀请码',
      desc: '复制邀请码，喊朋友来帮忙',
      target: 1,
      progress: 0,
      rewardHearts: 12,
      rewardFood: 2,
      rewardPoints: 5,
      done: false,
      claimed: false,
    },
    {
      id: 'platform',
      title: '逛主站 1 次（模拟）',
      desc: '原型：点一下即完成主平台任务',
      target: 1,
      progress: 0,
      rewardHearts: 6,
      rewardFood: 2,
      rewardPoints: 8,
      done: false,
      claimed: false,
    },
  ]
}

export function createInitialState(mockUserId = DEFAULT_MOCK_USER_ID): GameState {
  const appearance = rollAppearance(mockUserId)
  // invite code derived from userId so same user keeps same code
  const inviteCode =
    'NUAN' +
    (appearance.animalIndex.toString(36) + mockUserId.replace(/\D/g, '').slice(-2))
      .toUpperCase()
      .slice(0, 4)
      .padEnd(4, 'X')

  return {
    mockUserId,
    inviteCode,
    hearts: 20,
    food: 5,
    evoStone: 1,
    points: 0,
    eggTemp: 8,
    eggWarmToday: 0,
    petStage: 'egg',
    petName: appearance.displayName,
    appearance,
    hunger: 70,
    mood: 70,
    exp: 0,
    level: 1,
    checkinDay: 0,
    lastCheckinDate: '',
    checkedInToday: false,
    tasks: makeDailyTasks(),
    friends: makeFriends(),
    lastHeartCollectAt: Date.now(),
    pendingHearts: 0,
    toastQueue: [],
    helpReceived: 0,
    evolvedOnce: false,
    hatchDate: '',
    hatchHelpers: [],
    petCode: petCodeOf(appearance),
  }
}

export const CHECKIN_REWARDS = [
  { hearts: 5, food: 1, points: 1 },
  { hearts: 8, food: 1, points: 2 },
  { hearts: 10, food: 2, points: 2 },
  { hearts: 12, food: 2, points: 3 },
  { hearts: 15, food: 2, points: 3 },
  { hearts: 18, food: 3, points: 4 },
  { hearts: 25, food: 3, points: 8, evoStone: 1 },
] as const
