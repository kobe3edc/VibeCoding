import {
  getPalette,
  type PetAppearance,
} from '../data/appearance'
import type { PetStage } from '../types'

type Props = {
  stage: PetStage
  appearance: PetAppearance
  happy?: boolean
  hot?: boolean
  evolvedLook?: boolean
}

export function PetVisual({ stage, appearance, happy, hot, evolvedLook }: Props) {
  const pal = getPalette(appearance.paletteId)
  const uid = appearance.userId.replace(/[^a-zA-Z0-9]/g, '')
  const furId = `fur-${uid}`
  const bellyId = `belly-${uid}`
  const eggId = `egg-${uid}`

  if (stage === 'egg' || stage === 'none') {
    return (
      <svg
        className={`egg ${hot ? 'hot' : ''}`}
        viewBox="0 0 160 200"
        aria-label="孵化中的蛋"
      >
        <defs>
          <linearGradient id={eggId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pal.eggTop} />
            <stop offset="55%" stopColor={pal.eggBot} />
            <stop offset="100%" stopColor={pal.accent} />
          </linearGradient>
        </defs>
        <ellipse cx="80" cy="108" rx="52" ry="68" fill={`url(#${eggId})`} />
        <ellipse cx="62" cy="78" rx="14" ry="20" fill="#fff8" />
        {appearance.pattern === 'spots' && (
          <>
            <circle cx="55" cy="120" r="6" fill={pal.accent} opacity="0.35" />
            <circle cx="98" cy="135" r="5" fill={pal.accent} opacity="0.3" />
            <circle cx="75" cy="148" r="4" fill={pal.accent} opacity="0.28" />
          </>
        )}
        {appearance.pattern === 'stripes' && (
          <>
            <path d="M42 100c18-8 40-8 58 0" stroke={pal.accent} strokeWidth="4" opacity="0.35" fill="none" />
            <path d="M40 120c20-8 42-8 62 0" stroke={pal.accent} strokeWidth="4" opacity="0.3" fill="none" />
          </>
        )}
        <path
          d="M48 100c8-10 16-8 24 0M72 118c10-12 20-10 28 2"
          stroke={pal.accent}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          opacity="0.7"
        />
        <circle className="spark" cx="118" cy="70" r="4" fill="#fff9" />
      </svg>
    )
  }

  const grown = stage === 'grown' || stage === 'evolved'
  const evolved = evolvedLook || stage === 'evolved'
  const bodyScale = (grown ? 1.08 : 0.92) * (0.94 + appearance.bodyBias * 0.05)
  const eyeR = 5.2 + appearance.eyeBias * 1.1
  const earTilt = evolved ? 8 : 0

  return (
    <svg
      className={`pet ${happy ? 'happy' : 'idle'}`}
      viewBox="0 0 200 220"
      aria-label={appearance.displayName}
    >
      <defs>
        <linearGradient id={furId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={evolved ? lighten(pal.furTop) : pal.furTop} />
          <stop offset="100%" stopColor={evolved ? pal.accent : pal.furBot} />
        </linearGradient>
        <linearGradient id={bellyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF" />
          <stop offset="100%" stopColor={pal.belly} />
        </linearGradient>
        <pattern id={`pat-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
          {appearance.pattern === 'spots' && (
            <circle cx="4" cy="4" r="2.2" fill={pal.accent} opacity="0.35" />
          )}
          {appearance.pattern === 'stripes' && (
            <rect x="0" y="0" width="4" height="14" fill={pal.accent} opacity="0.22" />
          )}
          {appearance.pattern === 'freckles' && (
            <>
              <circle cx="3" cy="3" r="1" fill={pal.accent} opacity="0.4" />
              <circle cx="9" cy="8" r="0.9" fill={pal.accent} opacity="0.35" />
            </>
          )}
          {appearance.pattern === 'patches' && (
            <rect x="1" y="1" width="6" height="6" rx="2" fill={pal.accent} opacity="0.25" />
          )}
        </pattern>
      </defs>
      <g transform={`translate(100 120) scale(${bodyScale}) translate(-100 -120)`}>
        <Ears silhouette={appearance.silhouette} furId={furId} accent={pal.accent} earTilt={earTilt} />

        <ellipse cx="100" cy="138" rx="48" ry="44" fill={`url(#${furId})`} />
        {appearance.pattern !== 'plain' && (
          <ellipse cx="100" cy="138" rx="48" ry="44" fill={`url(#pat-${uid})`} />
        )}
        <ellipse cx="100" cy="146" rx="28" ry="24" fill={`url(#${bellyId})`} />

        <circle cx="100" cy="92" r="42" fill={`url(#${furId})`} />
        {appearance.pattern !== 'plain' && (
          <circle cx="100" cy="92" r="42" fill={`url(#pat-${uid})`} opacity="0.85" />
        )}
        <ellipse cx="100" cy="104" rx="16" ry="10" fill={pal.accent} opacity="0.45" />

        <circle cx="84" cy="90" r={eyeR} fill="#3A2F2C" />
        <circle cx="116" cy="90" r={eyeR} fill="#3A2F2C" />
        <circle cx="82" cy="88" r="2" fill="#fff" />
        <circle cx="114" cy="88" r="2" fill="#fff" />

        <Snout silhouette={appearance.silhouette} accent={pal.accent} />

        <ellipse cx="72" cy="102" rx="7" ry="4" fill={pal.cheek} opacity="0.75" />
        <ellipse cx="128" cy="102" rx="7" ry="4" fill={pal.cheek} opacity="0.75" />

        <ellipse cx="78" cy="178" rx="14" ry="9" fill={pal.furBot} />
        <ellipse cx="122" cy="178" rx="14" ry="9" fill={pal.furBot} />

        <Accessory kind={appearance.accessory} accent={pal.accent} evolved={evolved} />

        {evolved && (
          <>
            <path
              d="M100 52l4 10 11 1-8 7 3 11-10-6-10 6 3-11-8-7 11-1z"
              fill="#FFD166"
            />
            <path
              d="M48 150c-12 4-20 16-14 24 8 2 18-6 22-16"
              fill={pal.belly}
              opacity="0.95"
            />
            <path
              d="M152 150c12 4 20 16 14 24-8 2-18-6-22-16"
              fill={pal.belly}
              opacity="0.95"
            />
          </>
        )}
      </g>
    </svg>
  )
}

function lighten(hex: string): string {
  return hex
}

function Ears({
  silhouette,
  furId,
  accent,
  earTilt,
}: {
  silhouette: PetAppearance['silhouette']
  furId: string
  accent: string
  earTilt: number
}) {
  if (silhouette === 'longEar') {
    return (
      <>
        <g transform={`rotate(${-earTilt} 70 70)`}>
          <ellipse cx="68" cy="48" rx="16" ry="42" fill={`url(#${furId})`} />
          <ellipse cx="68" cy="52" rx="8" ry="28" fill={accent} />
        </g>
        <g transform={`rotate(${earTilt} 132 70)`}>
          <ellipse cx="132" cy="48" rx="16" ry="42" fill={`url(#${furId})`} />
          <ellipse cx="132" cy="52" rx="8" ry="28" fill={accent} />
        </g>
      </>
    )
  }
  if (silhouette === 'pointed') {
    return (
      <>
        <path d="M62 78 L70 28 L88 72 Z" fill={`url(#${furId})`} />
        <path d="M68 72 L72 42 L82 70 Z" fill={accent} opacity="0.7" />
        <path d="M138 78 L130 28 L112 72 Z" fill={`url(#${furId})`} />
        <path d="M132 72 L128 42 L118 70 Z" fill={accent} opacity="0.7" />
      </>
    )
  }
  if (silhouette === 'floppy') {
    return (
      <>
        <ellipse cx="58" cy="96" rx="22" ry="14" fill={`url(#${furId})`} transform="rotate(-25 58 96)" />
        <ellipse cx="142" cy="96" rx="22" ry="14" fill={`url(#${furId})`} transform="rotate(25 142 96)" />
      </>
    )
  }
  if (silhouette === 'horn') {
    return (
      <>
        <ellipse cx="72" cy="58" rx="10" ry="18" fill={`url(#${furId})`} />
        <ellipse cx="128" cy="58" rx="10" ry="18" fill={`url(#${furId})`} />
        <path d="M86 48 L94 18 L102 48" fill={accent} opacity="0.85" />
        <path d="M98 48 L106 14 L114 48" fill={accent} opacity="0.85" />
      </>
    )
  }
  if (silhouette === 'beak') {
    return (
      <>
        <ellipse cx="70" cy="62" rx="14" ry="20" fill={`url(#${furId})`} />
        <ellipse cx="130" cy="62" rx="14" ry="20" fill={`url(#${furId})`} />
      </>
    )
  }
  if (silhouette === 'fin') {
    return (
      <>
        <path d="M55 90 Q40 70 58 55 Q70 75 62 92 Z" fill={`url(#${furId})`} />
        <path d="M145 90 Q160 70 142 55 Q130 75 138 92 Z" fill={`url(#${furId})`} />
      </>
    )
  }
  // round
  return (
    <>
      <ellipse cx="70" cy="62" rx="14" ry="16" fill={`url(#${furId})`} />
      <ellipse cx="130" cy="62" rx="14" ry="16" fill={`url(#${furId})`} />
    </>
  )
}

function Snout({
  silhouette,
  accent,
}: {
  silhouette: PetAppearance['silhouette']
  accent: string
}) {
  if (silhouette === 'beak') {
    return (
      <path d="M92 100 L100 114 L108 100 Z" fill="#F5A623" stroke={accent} strokeWidth="1" />
    )
  }
  return (
    <>
      <ellipse cx="100" cy="100" rx="4" ry="3" fill="#F0789A" />
      <path
        d="M92 108c4 5 12 5 16 0"
        stroke="#C45F7C"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
    </>
  )
}

function Accessory({
  kind,
  accent,
  evolved,
}: {
  kind: PetAppearance['accessory']
  accent: string
  evolved: boolean
}) {
  if (kind === 'none' && !evolved) return null
  if (kind === 'bow') {
    return (
      <g>
        <ellipse cx="70" cy="118" rx="10" ry="7" fill={accent} />
        <ellipse cx="88" cy="118" rx="10" ry="7" fill={accent} />
        <circle cx="79" cy="118" r="4" fill="#fff8" />
      </g>
    )
  }
  if (kind === 'flower') {
    return (
      <g transform="translate(128 58)">
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-7"
            rx="4"
            ry="6"
            fill={accent}
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r="3.5" fill="#FFD166" />
      </g>
    )
  }
  if (kind === 'scarf') {
    return (
      <path
        d="M70 128 Q100 148 130 128 L128 138 Q100 158 72 138 Z"
        fill={accent}
        opacity="0.85"
      />
    )
  }
  if (kind === 'star' || (kind === 'none' && evolved)) {
    return (
      <path
        d="M100 42l3 8 9 1-7 5 2 9-7-4-7 4 2-9-7-5 9-1z"
        fill="#FFD166"
      />
    )
  }
  if (kind === 'glasses') {
    return (
      <g stroke="#3A2F2C" strokeWidth="2.5" fill="none">
        <circle cx="84" cy="90" r="10" />
        <circle cx="116" cy="90" r="10" />
        <path d="M94 90 H106" />
      </g>
    )
  }
  if (kind === 'bell') {
    return (
      <g>
        <path d="M92 130 Q100 150 108 130" fill="#FFD166" stroke={accent} strokeWidth="1" />
        <circle cx="100" cy="148" r="4" fill="#F0B429" />
      </g>
    )
  }
  return null
}
