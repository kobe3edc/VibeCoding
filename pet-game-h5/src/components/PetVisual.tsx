import type { PetStage } from '../types'

type Props = {
  stage: PetStage
  happy?: boolean
  hot?: boolean
}

export function PetVisual({ stage, happy, hot }: Props) {
  if (stage === 'egg' || stage === 'none') {
    return (
      <svg
        className={`egg ${hot ? 'hot' : ''}`}
        viewBox="0 0 160 200"
        aria-label="孵化中的蛋"
      >
        <defs>
          <linearGradient id="eggBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFE8DE" />
            <stop offset="55%" stopColor="#FFB4A2" />
            <stop offset="100%" stopColor="#F08A78" />
          </linearGradient>
        </defs>
        <ellipse cx="80" cy="108" rx="52" ry="68" fill="url(#eggBody)" />
        <ellipse cx="62" cy="78" rx="14" ry="20" fill="#fff8" />
        <path
          d="M48 100c8-10 16-8 24 0M72 118c10-12 20-10 28 2"
          stroke="#E8897A"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <circle className="spark" cx="118" cy="70" r="4" fill="#fff9" />
      </svg>
    )
  }

  const grown = stage === 'grown' || stage === 'evolved'
  const evolved = stage === 'evolved'
  const bodyScale = grown ? 1.08 : 0.92
  const earTilt = evolved ? 8 : 0

  return (
    <svg
      className={`pet ${happy ? 'happy' : 'idle'}`}
      viewBox="0 0 200 220"
      aria-label="棉花糖兔"
    >
      <defs>
        <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={evolved ? '#FFE4F2' : '#FFF4FB'} />
          <stop offset="100%" stopColor={evolved ? '#FFB7D9' : '#FFD3EA'} />
        </linearGradient>
        <linearGradient id="belly" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF" />
          <stop offset="100%" stopColor="#FFE9F4" />
        </linearGradient>
      </defs>
      <g transform={`translate(100 120) scale(${bodyScale}) translate(-100 -120)`}>
        {/* ears */}
        <g transform={`rotate(${-earTilt} 70 70)`}>
          <ellipse cx="68" cy="48" rx="16" ry="42" fill="url(#fur)" />
          <ellipse cx="68" cy="52" rx="8" ry="28" fill="#FF9EC8" />
        </g>
        <g transform={`rotate(${earTilt} 132 70)`}>
          <ellipse cx="132" cy="48" rx="16" ry="42" fill="url(#fur)" />
          <ellipse cx="132" cy="52" rx="8" ry="28" fill="#FF9EC8" />
        </g>
        {/* body */}
        <ellipse cx="100" cy="138" rx="48" ry="44" fill="url(#fur)" />
        <ellipse cx="100" cy="146" rx="28" ry="24" fill="url(#belly)" />
        {/* head */}
        <circle cx="100" cy="92" r="42" fill="url(#fur)" />
        <ellipse cx="100" cy="104" rx="16" ry="10" fill="#FFB7D5" opacity="0.55" />
        {/* eyes */}
        <circle cx="84" cy="90" r="6.5" fill="#3A2F2C" />
        <circle cx="116" cy="90" r="6.5" fill="#3A2F2C" />
        <circle cx="82" cy="88" r="2" fill="#fff" />
        <circle cx="114" cy="88" r="2" fill="#fff" />
        {/* nose & smile */}
        <ellipse cx="100" cy="100" rx="4" ry="3" fill="#F0789A" />
        <path
          d="M92 108c4 5 12 5 16 0"
          stroke="#C45F7C"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        {/* cheeks */}
        <ellipse cx="72" cy="102" rx="7" ry="4" fill="#FF9EC8" opacity="0.7" />
        <ellipse cx="128" cy="102" rx="7" ry="4" fill="#FF9EC8" opacity="0.7" />
        {/* feet */}
        <ellipse cx="78" cy="178" rx="14" ry="9" fill="#FFD3EA" />
        <ellipse cx="122" cy="178" rx="14" ry="9" fill="#FFD3EA" />
        {evolved && (
          <>
            <path
              d="M100 58l4 10 11 1-8 7 3 11-10-6-10 6 3-11-8-7 11-1z"
              fill="#FFD166"
            />
            <path
              d="M48 150c-12 4-20 16-14 24 8 2 18-6 22-16"
              fill="#A8F0E4"
              opacity="0.9"
            />
            <path
              d="M152 150c12 4 20 16 14 24-8 2-18-6-22-16"
              fill="#A8F0E4"
              opacity="0.9"
            />
          </>
        )}
      </g>
    </svg>
  )
}
