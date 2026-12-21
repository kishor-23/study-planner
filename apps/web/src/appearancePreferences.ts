import { useSyncExternalStore } from 'react'

export const appearanceEvent = 'studypilot:appearance'

type SeasonalPreference = 'banners' | 'animations'
const keys: Record<SeasonalPreference, string> = {
  banners: 'studypilot-seasonal-banners',
  animations: 'studypilot-seasonal-animations',
}
const sessionValues: Partial<Record<SeasonalPreference, boolean>> = {}

export function subscribeAppearance(onChange: () => void) {
  window.addEventListener(appearanceEvent, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(appearanceEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useSeasonalPreference(preference: SeasonalPreference) {
  return useSyncExternalStore(subscribeAppearance, () => {
    if (sessionValues[preference] !== undefined) return sessionValues[preference]
    try {
      return localStorage.getItem(keys[preference]) !== 'off'
    } catch {
      return true
    }
  })
}

export function setSeasonalPreference(enabled: boolean) {
  for (const preference of ['banners', 'animations'] as const) {
    try {
      localStorage.setItem(keys[preference], enabled ? 'on' : 'off')
      delete sessionValues[preference]
    } catch {
      sessionValues[preference] = enabled
    }
  }
  window.dispatchEvent(new Event(appearanceEvent))
}
