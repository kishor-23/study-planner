export type SeasonalThemeId = 'sunrise' | 'hearts' | 'blossoms' | 'garden' | 'summer' | 'monsoon'
  | 'greenery' | 'exploration' | 'stationery' | 'lanterns' | 'leaves' | 'winter'

export type SeasonalTheme = {
  id: SeasonalThemeId
  greeting: string
  light: readonly [background: string, text: string]
  dark: readonly [background: string, text: string]
  art: readonly [primary: string, secondary: string]
}

const monthlyThemes: readonly SeasonalTheme[] = [
  { id: 'sunrise', greeting: 'A fresh start for learning', light: ['#e6f0fc', '#213952'], dark: ['#182636', '#d9e9fa'], art: ['#70a0cf', '#f4bd78'] },
  { id: 'hearts', greeting: 'Love what you learn', light: ['#fae7f0', '#553149'], dark: ['#332331', '#ffe0ee'], art: ['#d47e9d', '#a686ce'] },
  { id: 'blossoms', greeting: 'Let your knowledge bloom', light: ['#e8f3e5', '#2a4634'], dark: ['#1d3027', '#e0f3df'], art: ['#6caa80', '#ed9fb6'] },
  { id: 'garden', greeting: 'Grow your curiosity', light: ['#fbeadd', '#53382f'], dark: ['#342722', '#ffe5d5'], art: ['#83ad7d', '#e89772'] },
  { id: 'summer', greeting: 'Make time to shine', light: ['#fff1cb', '#513c24'], dark: ['#342c1d', '#fff1cd'], art: ['#e9aa50', '#85ab73'] },
  { id: 'monsoon', greeting: 'A rainy day to learn', light: ['#e4effa', '#243d59'], dark: ['#1a283b', '#e0efff'], art: ['#739cce', '#a791ce'] },
  { id: 'greenery', greeting: 'Let good habits grow', light: ['#e0f3eb', '#24483a'], dark: ['#1b3028', '#d8f4e6'], art: ['#66ab91', '#dab285'] },
  { id: 'exploration', greeting: 'Explore something new', light: ['#e5f2fc', '#243d57'], dark: ['#192a3a', '#e0effc'], art: ['#78a8d9', '#a992d7'] },
  { id: 'stationery', greeting: 'Back to the books', light: ['#eee8fa', '#423258'], dark: ['#2b233c', '#eee5fb'], art: ['#a68acd', '#edb583'] },
  { id: 'lanterns', greeting: 'Light up your learning', light: ['#fcebd9', '#553926'], dark: ['#36271e', '#ffe9d5'], art: ['#e69365', '#f1bd71'] },
  { id: 'leaves', greeting: 'Settle in and study', light: ['#f3e9df', '#503b31'], dark: ['#332823', '#fae8db'], art: ['#cc8c65', '#a68171'] },
  { id: 'winter', greeting: '🎄 Merry christmas Sweet Heart ✨', light: ['#a9d8e5', '#213e51'], dark: ['#171f38', '#f2f5ff'], art: ['#7ca9c7', '#a496cd'] },
]

// Calendar dates are local. Moving festivals need dated entries for a specific year.
const fixedDateGreetings: Record<string, string> = {
  '1-1': 'Happy New Year',
  '2-14': 'Happy Valentine’s Day',
}

export function seasonalThemeFor(date: Date, override?: SeasonalTheme): SeasonalTheme {
  if (override) return override
  const month = date.getMonth()
  const theme = monthlyThemes[month]
  const greeting = fixedDateGreetings[`${month + 1}-${date.getDate()}`]
  return greeting ? { ...theme, greeting } : theme
}
