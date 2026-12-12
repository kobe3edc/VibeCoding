import { useEffect } from 'react'
import { useGameStore } from '../store/useGameStore'

export function ToastHost() {
  const toastQueue = useGameStore((s) => s.toastQueue)
  const shiftToast = useGameStore((s) => s.shiftToast)
  const current = toastQueue[0]

  useEffect(() => {
    if (!current) return
    const t = window.setTimeout(() => shiftToast(), 1800)
    return () => window.clearTimeout(t)
  }, [current, shiftToast])

  if (!current) return null
  return (
    <div className="toast-stack" aria-live="polite">
      <div className="toast">{current}</div>
    </div>
  )
}
