import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'

const themes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const

type Theme = typeof themes[number]['value']

export default function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = document.documentElement.dataset.theme
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  })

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
    setTheme(next)
    if (next === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = next
    try { localStorage.setItem('studypilot-theme', next) }
    catch { /* The current choice still applies without storage. */ }
  }

  return <div className="theme-picker">
    <span>Theme</span>
    <div className="theme-options" role="group" aria-label="Theme">
      {themes.map(({ value, label, icon: Icon }) => <button key={value} type="button"
        aria-pressed={theme === value} onClick={() => change(value)}>
        <Icon size={15} aria-hidden="true" />{label}
      </button>)}
    </div>
  </div>
}
