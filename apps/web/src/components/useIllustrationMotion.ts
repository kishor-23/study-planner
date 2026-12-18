import { useEffect, useRef, useState } from 'react'

export function useIllustrationMotion(active: boolean) {
  const banner = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const element = banner.current
    if (!active || !element) {
      setPlaying(false)
      return
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let visible = typeof IntersectionObserver === 'undefined'
    const update = () => setPlaying(visible && !document.hidden && !reduced.matches)
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    observer?.observe(element)
    document.addEventListener('visibilitychange', update)
    reduced.addEventListener('change', update)
    update()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
      reduced.removeEventListener('change', update)
    }
  }, [active])

  return { banner, motion: active ? (playing ? 'playing' : 'paused') : 'off' }
}
