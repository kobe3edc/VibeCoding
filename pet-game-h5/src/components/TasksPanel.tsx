import { CHECKIN_REWARDS } from '../data/defaults'
import { useGameStore } from '../store/useGameStore'

export function TasksPanel() {
  const {
    tasks,
    checkinDay,
    checkedInToday,
    checkin,
    claimTask,
    mockPlatformTask,
  } = useGameStore()

  return (
    <>
      <section className="panel">
        <h2>每日签到</h2>
        <p className="lead">7 日循环，第 7 天有进化石。断签不清零累计天数（原型简化）。</p>
        <div className="checkin-row">
          {CHECKIN_REWARDS.map((_, i) => {
            const day = i + 1
            return (
              <div
                key={day}
                className={`checkin-day ${checkinDay >= day ? 'done' : ''} ${
                  checkinDay + (checkedInToday ? 0 : 1) === day ? 'today' : ''
                }`}
              >
                D{day}
              </div>
            )
          })}
        </div>
        <button
          className="btn btn-mint"
          type="button"
          style={{ width: '100%' }}
          onClick={checkin}
          disabled={checkedInToday}
        >
          {checkedInToday ? '今日已签到' : '点我签到'}
        </button>
      </section>

      <section className="panel">
        <h2>今日任务</h2>
        <p className="lead">都是一分钟内能做完的小事，领爱心币 / 粮 / 平台积分。</p>
        {tasks.map((t) => (
          <div className="task-item" key={t.id}>
            <div className="task-body">
              <strong>{t.title}</strong>
              <span>
                {t.desc} · {t.progress}/{t.target} · 爱心+{t.rewardHearts} 粮+
                {t.rewardFood} 积分+{t.rewardPoints}
              </span>
            </div>
            {t.id === 'platform' && !t.done ? (
              <button className="mini-btn secondary" type="button" onClick={mockPlatformTask}>
                去逛逛
              </button>
            ) : t.claimed ? (
              <button className="mini-btn done" type="button" disabled>
                已领
              </button>
            ) : t.done ? (
              <button className="mini-btn" type="button" onClick={() => claimTask(t.id)}>
                领取
              </button>
            ) : (
              <button className="mini-btn done" type="button" disabled>
                进行中
              </button>
            )}
          </div>
        ))}
      </section>
    </>
  )
}
