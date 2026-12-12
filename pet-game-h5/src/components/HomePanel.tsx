import { useState } from 'react'
import {
  ACCESSORY_LABELS,
  appearanceTraits,
  evolvedDisplayName,
  getPalette,
  PATTERN_LABELS,
} from '../data/appearance'
import { COPY } from '../data/copy'
import { EVO_LEVEL_NEED, EXP_PER_LEVEL, WARM_DAILY_LIMIT } from '../data/defaults'
import { useGameStore } from '../store/useGameStore'
import { BirthCertificate } from './BirthCertificate'
import { PetVisual } from './PetVisual'

export function HomePanel() {
  const [happy, setHappy] = useState(false)
  const [hot, setHot] = useState(false)
  const state = useGameStore()
  const pal = getPalette(state.appearance.paletteId)
  const traits = appearanceTraits(state.appearance)

  const flashHappy = () => {
    setHappy(true)
    window.setTimeout(() => setHappy(false), 560)
  }

  const onWarm = () => {
    setHot(true)
    window.setTimeout(() => setHot(false), 500)
    state.warmEgg()
  }

  const onFeed = () => {
    flashHappy()
    state.feed()
  }

  const onPet = () => {
    flashHappy()
    state.pet()
  }

  const isEgg = state.petStage === 'egg' || state.petStage === 'none'
  const evolved = state.petStage === 'evolved'
  const stageLabel =
    state.petStage === 'egg'
      ? '孵化中'
      : state.petStage === 'baby'
        ? '幼年'
        : state.petStage === 'grown'
          ? '成长期'
          : evolved
            ? '进化形态'
            : '未开始'

  const titleName = isEgg
    ? '神秘蛋'
    : evolved
      ? evolvedDisplayName(state.appearance)
      : state.appearance.displayName

  return (
    <>
      <div className="scene">
        <div className="ground" />
        <div className="pet-stage">
          <PetVisual
            stage={state.petStage}
            appearance={state.appearance}
            happy={happy}
            hot={hot}
            evolvedLook={evolved}
          />
        </div>
      </div>

      <div className="status-card">
        <div className="status-title">
          <div>
            {titleName}
            <small style={{ marginLeft: 8 }}>{stageLabel}</small>
          </div>
          {!isEgg && <small>Lv.{state.level}</small>}
        </div>

        <div className="trait-row" aria-label="专属造型">
          {isEgg ? (
            <>
              <span className="trait">专属造型预告·{state.appearance.animalName}</span>
              <span className="trait">专属配色·{pal.label}</span>
              <span className="trait">专属花纹·{PATTERN_LABELS[state.appearance.pattern]}</span>
            </>
          ) : (
            <>
              <span className="trait">你的专属造型</span>
              {traits.map((t) => (
                <span className="trait" key={t}>
                  {t}
                </span>
              ))}
              {evolved && (
                <span className="trait trait-evo">觉醒光效 + 星冠强化</span>
              )}
            </>
          )}
        </div>

        <p className="user-seed">
          {isEgg ? COPY.eggHint : `专属造型已生成 · ${state.mockUserId}`}
        </p>

        {isEgg ? (
          <>
            <div className="bar">
              <span>温度</span>
              <div className="bar-track">
                <div
                  className="bar-fill temp"
                  style={{ width: `${Math.min(100, state.eggTemp)}%` }}
                />
              </div>
              <span>{Math.floor(state.eggTemp)}%</span>
            </div>
            <p className="hint">
              点「暖蛋」加速破壳；也可去「分享」喊好友助力。今日暖蛋{' '}
              {state.eggWarmToday}/{WARM_DAILY_LIMIT}
              。蛋壳配色已暗示你的专属造型。
            </p>
            <div className="actions">
              <button className="btn btn-primary" type="button" onClick={onWarm}>
                暖蛋一下
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => state.receiveHelp('路人甲')}
              >
                模拟好友助力
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="bar">
              <span>饱食</span>
              <div className="bar-track">
                <div
                  className="bar-fill hunger"
                  style={{ width: `${Math.floor(state.hunger)}%` }}
                />
              </div>
              <span>{Math.floor(state.hunger)}</span>
            </div>
            <div className="bar">
              <span>心情</span>
              <div className="bar-track">
                <div
                  className="bar-fill mood"
                  style={{ width: `${Math.floor(state.mood)}%` }}
                />
              </div>
              <span>{Math.floor(state.mood)}</span>
            </div>
            <div className="bar">
              <span>经验</span>
              <div className="bar-track">
                <div
                  className="bar-fill exp"
                  style={{
                    width: `${Math.floor((state.exp / EXP_PER_LEVEL) * 100)}%`,
                  }}
                />
              </div>
              <span>
                {state.exp}/{EXP_PER_LEVEL}
              </span>
            </div>
            {evolved && (
              <p className="evo-note">
                进化差异：名称变为「{evolvedDisplayName(state.appearance)}」；体型更大、配色更亮，并固定星冠光效（配件仍为
                {ACCESSORY_LABELS[state.appearance.accessory]}）。
              </p>
            )}
            <div className="actions">
              <button className="btn btn-primary" type="button" onClick={onFeed}>
                喂食（粮 -1）
              </button>
              <button className="btn btn-mint" type="button" onClick={onPet}>
                摸一摸
              </button>
              <button
                className="btn btn-gold"
                type="button"
                onClick={state.collectHearts}
                disabled={state.pendingHearts <= 0}
              >
                收爱心 {state.pendingHearts > 0 ? `+${state.pendingHearts}` : ''}
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={state.evolve}
                disabled={state.evolvedOnce}
              >
                {state.evolvedOnce ? '已进化' : `进化 Lv≥${EVO_LEVEL_NEED}`}
              </button>
            </div>
            <p className="hint">
              {COPY.brandTagline}。同一用户重进仍是这只专属造型；底部「换用户」可看不同结果。
            </p>
          </>
        )}
      </div>

      {!isEgg && (
        <BirthCertificate
          appearance={state.appearance}
          stage={state.petStage}
          petCode={state.petCode}
          hatchDate={state.hatchDate}
          helpers={state.hatchHelpers}
          inviteCode={state.inviteCode}
          evolved={evolved}
        />
      )}
    </>
  )
}
