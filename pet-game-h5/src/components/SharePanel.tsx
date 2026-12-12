import { useState } from 'react'
import { COPY } from '../data/copy'
import { useGameStore } from '../store/useGameStore'

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}

export function SharePanel() {
  const {
    inviteCode,
    markShare,
    applyInviteCode,
    points,
    petStage,
    appearance,
    evolvedOnce,
  } = useGameStore()
  const [code, setCode] = useState('')

  const hatched = petStage !== 'egg' && petStage !== 'none'
  const helpCard = `${COPY.shareHelpHatch}\n邀请码：${inviteCode}`
  const showCard = hatched
    ? `${COPY.shareShowPet}\n${appearance.displayName}\n邀请码：${inviteCode}`
    : null
  const evoCard = evolvedOnce
    ? `${COPY.shareEvolve}\n${appearance.displayName}·觉醒\n邀请码：${inviteCode}`
    : null

  const share = async (text: string) => {
    await copyText(text)
    markShare()
  }

  return (
    <>
      <section className="panel">
        <h2>帮我孵蛋</h2>
        <p className="lead">
          {COPY.brandTagline}。把邀请码发给朋友暖蛋（当前积分 {points}）。
        </p>
        <div className="share-card-preview">
          <p className="share-card-label">分享卡文案</p>
          <p className="share-card-body">{COPY.shareHelpHatch}</p>
          <p className="birth-invite">邀请码 {inviteCode}</p>
        </div>
        <div className="invite-box">
          <div className="invite-code">{inviteCode}</div>
        </div>
        <button
          className="btn btn-primary"
          type="button"
          style={{ width: '100%' }}
          onClick={() => share(helpCard)}
        >
          复制「帮我孵蛋」分享卡
        </button>
        <p className="hint">原型不接真实分享 SDK；口径按策划 2.6.9「专属造型」。</p>
      </section>

      {showCard && (
        <section className="panel">
          <h2>晒专属造型</h2>
          <div className="share-card-preview">
            <p className="share-card-label">破壳分享卡</p>
            <p className="share-card-body">{COPY.shareShowPet}</p>
          </div>
          <button
            className="btn btn-mint"
            type="button"
            style={{ width: '100%' }}
            onClick={() => share(showCard)}
          >
            复制晒宠分享卡
          </button>
        </section>
      )}

      {evoCard && (
        <section className="panel">
          <h2>进化分享</h2>
          <div className="share-card-preview">
            <p className="share-card-label">进化分享卡</p>
            <p className="share-card-body">{COPY.shareEvolve}</p>
          </div>
          <button
            className="btn btn-gold"
            type="button"
            style={{ width: '100%' }}
            onClick={() => share(evoCard)}
          >
            复制进化分享卡
          </button>
        </section>
      )}

      <section className="panel">
        <h2>填写好友邀请码</h2>
        <p className="lead">模拟落地页助力：输入任意非自己的码，立刻帮当前蛋加温。</p>
        <input
          className="input"
          placeholder="输入邀请码，如 NUANABCD"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={12}
        />
        <button
          className="btn btn-mint"
          type="button"
          style={{ width: '100%' }}
          onClick={() => {
            applyInviteCode(code)
            setCode('')
          }}
        >
          帮 TA 暖蛋
        </button>
        <p className="hint">{COPY.collideFaq}</p>
      </section>
    </>
  )
}
