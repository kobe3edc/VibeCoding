import { ACCESSORY_LABELS, getPalette, PATTERN_LABELS } from '../data/appearance'
import { useGameStore } from '../store/useGameStore'
import { PetVisual } from './PetVisual'

export function FriendsPanel() {
  const { friends, helpFriend, visitFriend, helpReceived } = useGameStore()

  return (
    <section className="panel">
      <h2>好友互访</h2>
      <p className="lead">
        每位好友也有独立种子造型。帮暖蛋、去看看他们的宠物。你已收到助力{' '}
        {helpReceived} 次。
      </p>
      {friends.map((f) => {
        const pal = getPalette(f.appearance.paletteId)
        return (
          <div className="friend-item friend-item-rich" key={f.id}>
            <div className="friend-mini-pet">
              <PetVisual stage={f.stage} appearance={f.appearance} evolvedLook={f.stage === 'evolved'} />
            </div>
            <div className="friend-body">
              <strong>
                {f.name} · {f.petName}
              </strong>
              <span>
                {f.appearance.animalName} · {pal.label} ·{' '}
                {PATTERN_LABELS[f.appearance.pattern]} ·{' '}
                {ACCESSORY_LABELS[f.appearance.accessory]}
              </span>
              <span>
                形态：
                {f.stage === 'baby' ? '幼年' : f.stage === 'grown' ? '成长' : '进化'}
                {f.helpedToday ? ' · 今日已助力' : ''}
                {f.visitedToday ? ' · 今日已拜访' : ''}
              </span>
            </div>
            <div className="friend-actions">
              <button
                className={`mini-btn ${f.visitedToday ? 'done' : 'secondary'}`}
                type="button"
                onClick={() => visitFriend(f.id)}
              >
                拜访
              </button>
              <button
                className={`mini-btn ${f.helpedToday ? 'done' : ''}`}
                type="button"
                onClick={() => helpFriend(f.id)}
                disabled={f.helpedToday}
              >
                {f.helpedToday ? '已帮' : '帮孵'}
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}
