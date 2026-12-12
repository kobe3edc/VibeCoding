import {
  ACCESSORY_LABELS,
  getPalette,
  PATTERN_LABELS,
  type PetAppearance,
} from '../data/appearance'
import { COPY } from '../data/copy'
import { PetVisual } from './PetVisual'
import type { PetStage } from '../types'

type Props = {
  appearance: PetAppearance
  stage: PetStage
  petCode: string
  hatchDate: string
  helpers: string[]
  inviteCode: string
  evolved?: boolean
}

export function BirthCertificate({
  appearance,
  stage,
  petCode,
  hatchDate,
  helpers,
  inviteCode,
  evolved,
}: Props) {
  const pal = getPalette(appearance.paletteId)
  const name = evolved ? `${appearance.displayName}·觉醒` : appearance.displayName

  return (
    <section className="panel birth-card" aria-label={COPY.birthTitle}>
      <h2>{COPY.birthTitle}</h2>
      <div className="birth-layout">
        <div className="birth-pet">
          <PetVisual
            stage={stage === 'egg' || stage === 'none' ? 'baby' : stage}
            appearance={appearance}
            evolvedLook={evolved}
          />
        </div>
        <div className="birth-meta">
          <p className="birth-name">{name}</p>
          <ul className="birth-list">
            <li>动物：{appearance.animalName}</li>
            <li>专属配色：{pal.label}</li>
            <li>专属花纹：{PATTERN_LABELS[appearance.pattern]}</li>
            <li>配件：{ACCESSORY_LABELS[appearance.accessory]}</li>
            <li>编号：{petCode}</li>
            <li>破壳日期：{hatchDate || '—'}</li>
            <li>
              孵化助力：
              {helpers.length ? helpers.join('、') : '暂无（可喊好友来暖）'}
            </li>
          </ul>
          <p className="birth-invite">邀请码 {inviteCode}</p>
        </div>
      </div>
      <p className="hint">{COPY.shareShowPet}</p>
    </section>
  )
}
