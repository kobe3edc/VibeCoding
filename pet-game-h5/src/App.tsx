import { useEffect, useState } from 'react'
import { FriendsPanel } from './components/FriendsPanel'
import { HomePanel } from './components/HomePanel'
import { SharePanel } from './components/SharePanel'
import { TasksPanel } from './components/TasksPanel'
import { ToastHost } from './components/ToastHost'
import { useGameStore } from './store/useGameStore'
import type { TabId } from './types'
import './styles/app.css'

const tabs: { id: TabId; label: string; ico: string }[] = [
  { id: 'home', label: '家园', ico: '宠' },
  { id: 'tasks', label: '任务', ico: '事' },
  { id: 'friends', label: '好友', ico: '友' },
  { id: 'share', label: '分享', ico: '邀' },
]

export default function App() {
  const [tab, setTab] = useState<TabId>('home')
  const hearts = useGameStore((s) => s.hearts)
  const food = useGameStore((s) => s.food)
  const evoStone = useGameStore((s) => s.evoStone)
  const points = useGameStore((s) => s.points)
  const tick = useGameStore((s) => s.tick)
  const resetDemo = useGameStore((s) => s.resetDemo)
  const switchMockUser = useGameStore((s) => s.switchMockUser)
  const mockUserId = useGameStore((s) => s.mockUserId)
  const petLabel = useGameStore((s) => s.appearance.displayName)

  useEffect(() => {
    tick()
    const id = window.setInterval(() => tick(), 1000)
    return () => window.clearInterval(id)
  }, [tick])

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          暖暖孵宠
          <span>H5 原型 · 50 造型 · {mockUserId}</span>
        </div>
        <div className="res-row">
          <span className="chip">❤ {hearts}</span>
          <span className="chip">粮 {food}</span>
          <span className="chip">石 {evoStone}</span>
          <span className="chip">积分 {points}</span>
        </div>
      </header>

      <ToastHost />

      <main className="main">
        {tab === 'home' && <HomePanel />}
        {tab === 'tasks' && <TasksPanel />}
        {tab === 'friends' && <FriendsPanel />}
        {tab === 'share' && <SharePanel />}
        <div className="demo-links">
          <button className="reset-link" type="button" onClick={resetDemo}>
            重置进度（同用户）
          </button>
          <button className="reset-link" type="button" onClick={switchMockUser}>
            换用户看造型（当前将孵 {petLabel}）
          </button>
        </div>
      </main>

      <nav className="nav" aria-label="主导航">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`nav-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <span className="nav-ico">{t.ico}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
