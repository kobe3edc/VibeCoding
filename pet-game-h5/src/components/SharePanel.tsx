import { useState } from 'react'
import { useGameStore } from '../store/useGameStore'

export function SharePanel() {
  const { inviteCode, markShare, applyInviteCode, points } = useGameStore()
  const [code, setCode] = useState('')

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode)
    } catch {
      // fallback for insecure contexts
      const ta = document.createElement('textarea')
      ta.value = inviteCode
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    markShare()
  }

  return (
    <>
      <section className="panel">
        <h2>帮我孵蛋</h2>
        <p className="lead">
          核心转化：把邀请码发给朋友。朋友填写后会帮你暖蛋，你也会拿到模拟平台积分（当前{' '}
          {points}）。
        </p>
        <div className="invite-box">
          <div className="invite-code">{inviteCode}</div>
        </div>
        <button className="btn btn-primary" type="button" style={{ width: '100%' }} onClick={copyInvite}>
          复制邀请码并分享
        </button>
        <p className="hint">原型不接真实分享 SDK，复制即视为完成分享任务。</p>
      </section>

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
      </section>
    </>
  )
}
