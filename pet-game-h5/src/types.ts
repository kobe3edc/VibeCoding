export type PetStage = 'none' | 'egg' | 'baby' | 'grown' | 'evolved'
export type TabId = 'home' | 'tasks' | 'friends' | 'share'

export interface Friend {
  id: string
  name: string
  petName: string
  stage: Exclude<PetStage, 'none' | 'egg'>
  helpedToday: boolean
  visitedToday: boolean
}

export interface DailyTask {
  id: string
  title: string
  desc: string
  target: number
  progress: number
  rewardHearts: number
  rewardFood: number
  rewardPoints: number
  done: boolean
  claimed: boolean
}

export interface GameState {
  inviteCode: string
  hearts: number
  food: number
  evoStone: number
  points: number
  eggTemp: number
  eggWarmToday: number
  petStage: PetStage
  petName: string
  hunger: number
  mood: number
  exp: number
  level: number
  checkinDay: number
  lastCheckinDate: string
  checkedInToday: boolean
  tasks: DailyTask[]
  friends: Friend[]
  lastHeartCollectAt: number
  pendingHearts: number
  toastQueue: string[]
  helpReceived: number
  evolvedOnce: boolean
}
