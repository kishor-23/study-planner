import { useEffect, useSyncExternalStore } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { appearanceEvent, setSeasonalPreference, subscribeAppearance, useSeasonalPreference } from './appearancePreferences'

const themes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const

type Theme = typeof themes[number]['value']

const defaultAccent = '#5548cf'

function getTheme(): Theme {
  const theme = document.documentElement.dataset.theme
  return theme === 'light' || theme === 'dark' ? theme : 'system'
}

function getAccent() {
  return document.documentElement.style.getPropertyValue('--picked-accent')
}

export default function ThemePicker() {
  const theme = useSyncExternalStore(subscribeAppearance, getTheme)
  const accent = useSyncExternalStore(subscribeAppearance, getAccent)
  const seasonalBanners = useSeasonalPreference('banners')
  const seasonalAnimations = useSeasonalPreference('animations')

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const updateChrome = () => {
      const canvas = getComputedStyle(document.documentElement).backgroundColor
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas)
    }
    updateChrome()
    if (theme !== 'system') return
    media.addEventListener('change', updateChrome)
    return () => media.removeEventListener('change', updateChrome)
  }, [theme])

  function change(next: Theme) {
    if (next === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = next
    try { localStorage.setItem('studypilot-theme', next) }
    catch { /* The current choice still applies without storage. */ }
    window.dispatchEvent(new Event(appearanceEvent))
  }

  function changeAccent(next: string) {
    const root = document.documentElement
    root.toggleAttribute('data-custom-accent', Boolean(next))
    if (next) root.style.setProperty('--picked-accent', next)
    else root.style.removeProperty('--picked-accent')

    try {
      if (next) localStorage.setItem('studypilot-accent', next)
      else localStorage.removeItem('studypilot-accent')
    } catch { /* The current choice still applies without storage. */ }
    window.dispatchEvent(new Event(appearanceEvent))
  }

  return <div className="theme-picker">
    <span>Theme</span>
    <div className="theme-options" role="group" aria-label="Theme">
      {themes.map(({ value, label, icon: Icon }) => <button key={value} type="button"
        aria-pressed={theme === value} onClick={() => change(value)}>
        <Icon size={15} aria-hidden="true" />{label}
      </button>)}
    </div>
    <div className="theme-accent">
      <label>
        Accent color
        <input type="color" value={accent || defaultAccent} onChange={event => changeAccent(event.currentTarget.value)} />
      </label>
      {accent && <button type="button" onClick={() => changeAccent('')}>Reset</button>}
    </div>
    <fieldset className="seasonal-preferences">
      <legend>Seasonal appearance</legend>
      <label><input type="checkbox" checked={seasonalBanners}
        onChange={event => setSeasonalPreference('banners', event.currentTarget.checked)} /> Show seasonal banners</label>
      <label><input type="checkbox" checked={seasonalAnimations}
        onChange={event => setSeasonalPreference('animations', event.currentTarget.checked)} /> Animate seasonal banners</label>
    </fieldset>
  </div>
}
