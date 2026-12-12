import { useState } from 'react'

type Theme = 'system' | 'light' | 'dark'

export default function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = document.documentElement.dataset.theme
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  })

  function change(next: Theme) {
    setTheme(next)
    if (next === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = next
    try { localStorage.setItem('studypilot-theme', next) }
    catch { /* The current choice still applies without storage. */ }
  }

  return <label className="theme-picker">Theme
    <select aria-label="Theme" value={theme} onChange={event => change(event.target.value as Theme)}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>
}
