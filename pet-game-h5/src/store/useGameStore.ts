import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  evolvedDisplayName,
  nextMockUserId,
} from '../data/appearance'
import { COPY } from '../data/copy'
import {
  CHECKIN_REWARDS,
  createInitialState,
  EGG_TEMP_MAX,
  EVO_LEVEL_NEED,
  EXP_PER_LEVEL,
  FEED_COST,
  FEED_EXP,
  FEED_HUNGER,
  HEART_CAP,
  HEART_INTERVAL_MS,
  HELP_WARM,
  makeDailyTasks,
  PET_EXP,
  PET_MOOD,
  WARM_DAILY_LIMIT,
  WARM_PER_TAP,
} from '../data/defaults'
import type { Friend, GameState } from '../types'

type Actions = {
  pushToast: (msg: string) => void
  shiftToast: () => void
  tick: () => void
  warmEgg: () => void
  receiveHelp: (fromName: string) => void
  feed: () => void
  pet: () => void
  collectHearts: () => void
  evolve: () => void
  checkin: () => void
  bumpTask: (id: string, by?: number) => void
  claimTask: (id: string) => void
  mockPlatformTask: () => void
  markShare: () => void
  helpFriend: (friendId: string) => void
  visitFriend: (friendId: string) => void
  applyInviteCode: (code: string) => void
  resetDemo: () => void
  switchMockUser: () => void
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function bumpTaskInState(state: GameState, id: string, by = 1): Partial<GameState> {
  const tasks = state.tasks.map((t) => {
    if (t.id !== id || t.claimed) return t
    const progress = Math.min(t.target, t.progress + by)
    return { ...t, progress, done: progress >= t.target }
  })
  return { tasks }
}

function hatchPatch(s: GameState, helper?: string): Partial<GameState> {
  const helpers = helper
    ? [...new Set([...s.hatchHelpers, helper])]
    : s.hatchHelpers
  const d = new Date()
  const hatchDate =
    s.hatchDate ||
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return {
    petStage: 'baby',
    eggTemp: EGG_TEMP_MAX,
    petName: s.appearance.displayName,
    hatchDate,
    hatchHelpers: helpers,
  }
}

export const useGameStore = create<GameState & Actions>()(
  persist(
    (set, get) => ({
      ...createInitialState(),

      pushToast: (msg) =>
        set((s) => ({ toastQueue: [...s.toastQueue.slice(-4), msg] })),

      shiftToast: () =>
        set((s) => ({ toastQueue: s.toastQueue.slice(1) })),

      tick: () => {
        const s = get()
        const now = Date.now()
        let pending = s.pendingHearts
        if (s.petStage !== 'none' && s.petStage !== 'egg') {
          const elapsed = now - s.lastHeartCollectAt
          const gained = Math.floor(elapsed / HEART_INTERVAL_MS)
          if (gained > 0) {
            pending = Math.min(HEART_CAP, pending + gained)
          }
        }
        let hunger = s.hunger
        let mood = s.mood
        if (s.petStage === 'baby' || s.petStage === 'grown' || s.petStage === 'evolved') {
          hunger = Math.max(12, hunger - 0.15)
          mood = Math.max(12, mood - 0.08)
        }
        let eggTemp = s.eggTemp
        if (s.petStage === 'egg' && eggTemp < EGG_TEMP_MAX) {
          eggTemp = Math.min(EGG_TEMP_MAX, eggTemp + 0.35)
        }
        const patch: Partial<GameState> = { pendingHearts: pending, hunger, mood, eggTemp }
        if (s.petStage === 'egg' && eggTemp >= EGG_TEMP_MAX) {
          Object.assign(patch, hatchPatch(s))
          get().pushToast(COPY.hatchReveal(s.appearance.displayName))
        }
        set(patch)
      },

      warmEgg: () => {
        const s = get()
        if (s.petStage !== 'egg') {
          get().pushToast('现在没有在孵的蛋')
          return
        }
        if (s.eggWarmToday >= WARM_DAILY_LIMIT) {
          get().pushToast('今日暖蛋次数用完了，喊好友帮忙吧')
          return
        }
        const eggTemp = Math.min(EGG_TEMP_MAX, s.eggTemp + WARM_PER_TAP)
        const patch: Partial<GameState> = {
          eggTemp,
          eggWarmToday: s.eggWarmToday + 1,
        }
        if (eggTemp >= EGG_TEMP_MAX) {
          Object.assign(patch, hatchPatch(s))
          get().pushToast(COPY.hatchReveal(s.appearance.displayName))
        } else {
          get().pushToast(`暖蛋 +${WARM_PER_TAP}，温度 ${Math.floor(eggTemp)}%`)
        }
        set(patch)
      },

      receiveHelp: (fromName) => {
        const s = get()
        if (s.petStage !== 'egg') return
        const eggTemp = Math.min(EGG_TEMP_MAX, s.eggTemp + HELP_WARM)
        const helpers = [...new Set([...s.hatchHelpers, fromName])]
        const patch: Partial<GameState> = {
          eggTemp,
          helpReceived: s.helpReceived + 1,
          points: s.points + 1,
          hatchHelpers: helpers,
        }
        if (eggTemp >= EGG_TEMP_MAX) {
          Object.assign(patch, hatchPatch({ ...s, hatchHelpers: helpers }, fromName))
          get().pushToast(COPY.hatchWithHelp(fromName, s.appearance.displayName))
        } else {
          get().pushToast(`${fromName} 帮你暖蛋 +${HELP_WARM}`)
        }
        set(patch)
      },

      feed: () => {
        const s = get()
        if (s.petStage === 'none' || s.petStage === 'egg') {
          get().pushToast('先把蛋孵出来再喂哦')
          return
        }
        if (s.food < FEED_COST) {
          get().pushToast('粮不够了，去做任务领一点')
          return
        }
        let exp = s.exp + FEED_EXP
        let level = s.level
        while (exp >= EXP_PER_LEVEL) {
          exp -= EXP_PER_LEVEL
          level += 1
          get().pushToast(`升级啦！Lv.${level}`)
        }
        let petStage = s.petStage
        if (petStage === 'baby' && level >= 2) petStage = 'grown'
        set({
          food: s.food - FEED_COST,
          hunger: Math.min(100, s.hunger + FEED_HUNGER),
          mood: Math.min(100, s.mood + 6),
          exp,
          level,
          petStage,
          ...bumpTaskInState(s, 'feed'),
        })
        get().pushToast('吃得香香的～')
      },

      pet: () => {
        const s = get()
        if (s.petStage === 'none' || s.petStage === 'egg') {
          get().pushToast('摸摸蛋也可以，但更推荐暖蛋')
          return
        }
        let exp = s.exp + PET_EXP
        let level = s.level
        while (exp >= EXP_PER_LEVEL) {
          exp -= EXP_PER_LEVEL
          level += 1
          get().pushToast(`升级啦！Lv.${level}`)
        }
        let petStage = s.petStage
        if (petStage === 'baby' && level >= 2) petStage = 'grown'
        set({
          mood: Math.min(100, s.mood + PET_MOOD),
          exp,
          level,
          petStage,
        })
        get().pushToast('呼噜呼噜，心情变好了')
      },

      collectHearts: () => {
        const s = get()
        if (s.pendingHearts <= 0) {
          get().pushToast('还没有产出，稍后再来')
          return
        }
        set({
          hearts: s.hearts + s.pendingHearts,
          pendingHearts: 0,
          lastHeartCollectAt: Date.now(),
        })
        get().pushToast(`收获爱心币 +${s.pendingHearts}`)
      },

      evolve: () => {
        const s = get()
        if (s.evolvedOnce || s.petStage === 'evolved') {
          get().pushToast('已经进化过啦（MVP 一次进化）')
          return
        }
        if (s.petStage === 'none' || s.petStage === 'egg') {
          get().pushToast('还没有宠物')
          return
        }
        if (s.level < EVO_LEVEL_NEED) {
          get().pushToast(`还差等级：需要 Lv.${EVO_LEVEL_NEED}`)
          return
        }
        if (s.evoStone < 1) {
          get().pushToast('需要 1 颗进化石（签到第 7 天或任务可得）')
          return
        }
        const evoName = evolvedDisplayName(s.appearance)
        set({
          evoStone: s.evoStone - 1,
          petStage: 'evolved',
          evolvedOnce: true,
          mood: 100,
          points: s.points + 15,
          petName: evoName,
        })
        get().pushToast(`${COPY.shareEvolve}：${evoName} +15 积分`)
      },

      checkin: () => {
        const s = get()
        const today = todayStr()
        if (s.checkedInToday && s.lastCheckinDate === today) {
          get().pushToast('今天已经签过到了')
          return
        }
        const day = s.lastCheckinDate === today ? s.checkinDay : (s.checkinDay % 7) + 1
        const reward = CHECKIN_REWARDS[day - 1]
        set({
          checkinDay: day,
          lastCheckinDate: today,
          checkedInToday: true,
          hearts: s.hearts + reward.hearts,
          food: s.food + reward.food,
          points: s.points + reward.points,
          evoStone: s.evoStone + ('evoStone' in reward ? reward.evoStone ?? 0 : 0),
        })
        get().pushToast(
          `签到第 ${day} 天：爱心+${reward.hearts} 粮+${reward.food} 积分+${reward.points}`,
        )
      },

      bumpTask: (id, by = 1) => set((s) => bumpTaskInState(s, id, by)),

      claimTask: (id) => {
        const s = get()
        const task = s.tasks.find((t) => t.id === id)
        if (!task || !task.done || task.claimed) return
        set({
          hearts: s.hearts + task.rewardHearts,
          food: s.food + task.rewardFood,
          points: s.points + task.rewardPoints,
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, claimed: true } : t)),
        })
        get().pushToast(
          `任务奖励：爱心+${task.rewardHearts} 粮+${task.rewardFood} 积分+${task.rewardPoints}`,
        )
      },

      mockPlatformTask: () => {
        const s = get()
        set(bumpTaskInState(s, 'platform'))
        get().pushToast('已模拟完成主站浏览（无真实跳转）')
      },

      markShare: () => {
        const s = get()
        set(bumpTaskInState(s, 'share'))
        get().pushToast('邀请码已复制，去喊朋友帮忙孵蛋吧')
      },

      helpFriend: (friendId) => {
        const s = get()
        const friend = s.friends.find((f) => f.id === friendId)
        if (!friend) return
        if (friend.helpedToday) {
          get().pushToast(`今天已经帮过 ${friend.name} 了`)
          return
        }
        const friends = s.friends.map((f) =>
          f.id === friendId ? { ...f, helpedToday: true } : f,
        )
        set({
          friends,
          hearts: s.hearts + 5,
          points: s.points + 2,
          ...bumpTaskInState({ ...s, friends }, 'help'),
        })
        get().pushToast(`帮 ${friend.name} 暖蛋成功！爱心+5 积分+2`)
      },

      visitFriend: (friendId) => {
        const s = get()
        const friend = s.friends.find((f) => f.id === friendId)
        if (!friend) return
        const friends: Friend[] = s.friends.map((f) =>
          f.id === friendId ? { ...f, visitedToday: true } : f,
        )
        const bonus = friend.visitedToday ? 0 : 3
        set({
          friends,
          hearts: s.hearts + bonus,
          mood: Math.min(100, s.mood + 4),
        })
        get().pushToast(
          bonus
            ? `拜访 ${friend.name} 的 ${friend.petName}，爱心+${bonus}`
            : `又来看了看 ${friend.petName}`,
        )
      },

      applyInviteCode: (code) => {
        const trimmed = code.trim().toUpperCase()
        if (!trimmed) {
          get().pushToast('请输入邀请码')
          return
        }
        if (trimmed === get().inviteCode) {
          get().pushToast('不能填自己的邀请码')
          return
        }
        get().receiveHelp('新朋友')
        set((s) => ({
          food: s.food + 1,
          points: s.points + 3,
        }))
        get().pushToast('邀请码生效：帮暖一次 + 粮+1 积分+3')
      },

      resetDemo: () => {
        const fresh = createInitialState(get().mockUserId)
        set({ ...fresh, tasks: makeDailyTasks() })
        get().pushToast(`已重置（用户 ${fresh.mockUserId}，造型不变）`)
      },

      switchMockUser: () => {
        const next = nextMockUserId(get().mockUserId)
        const fresh = createInitialState(next)
        set({ ...fresh, tasks: makeDailyTasks() })
        get().pushToast(
          `切换用户 ${next} → 将孵出 ${fresh.appearance.displayName}`,
        )
      },
    }),
    {
      name: 'nuan-pet-game-v3',
      partialize: (s) => {
        const { toastQueue: _t, ...rest } = s
        return rest
      },
    },
  ),
)
