import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useSeasonalPreference } from '../../appearancePreferences'
import { SeasonalIllustration } from './SeasonalIllustration'
import { seasonalThemeFor } from './seasonalThemes'
import './seasonal.css'

type Props = {
  date: Date
  variant: 'dashboard' | 'calendar'
  animated?: boolean
  compact?: boolean
  greeting?: string
}

export default function SeasonalBanner({ date, variant, animated = true, compact = false, greeting }: Props) {
  const enabled = useSeasonalPreference('banners')
  const animate = useSeasonalPreference('animations') && animated
  const banner = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const element = banner.current
    if (!enabled || !animate || !element) {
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
  }, [enabled, animate])

  if (!enabled) return null

  const theme = seasonalThemeFor(date)
  const palette = {
    '--season-bg': `light-dark(${theme.light[0]}, ${theme.dark[0]})`,
    '--season-ink': `light-dark(${theme.light[1]}, ${theme.dark[1]})`,
    '--season-art': theme.art[0],
    '--season-detail': theme.art[1],
  } as CSSProperties

  return <div className={`seasonal-banner seasonal-banner--${variant}`} data-season={theme.id}
    data-motion={animate ? (playing ? 'playing' : 'paused') : 'off'} data-compact={compact || undefined}
    style={palette} ref={banner}>
    <div className="seasonal-layout">
      <SeasonalIllustration key={theme.id} theme={theme.id} />
      <p className="seasonal-greeting">{greeting ?? theme.greeting}</p>
    </div>
  </div>
}
