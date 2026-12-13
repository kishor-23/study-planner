import { useEffect, useState, useSyncExternalStore } from 'react'
import { Download, Share } from 'lucide-react'

interface InstallEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const reminderKey = 'studypilot-install-reminder'
const reminderDelay = 7 * 24 * 60 * 60 * 1000
const standalone = window.matchMedia('(display-mode: standalone)')
const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const appleStandalone = (navigator as Navigator & { standalone?: boolean }).standalone
const listeners = new Set<() => void>()
let available: InstallEvent | undefined
let installed = false

function notify() {
  listeners.forEach(listener => listener())
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  available = event as InstallEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  installed = true
  available = undefined
  notify()
})
standalone.addEventListener('change', notify)

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function installMode() {
  if (standalone.matches || appleStandalone || installed) return 'hidden'
  if (available) return 'native'
  return appleMobile ? 'apple' : 'hidden'
}

export default function AppInstall() {
  const mode = useSyncExternalStore(subscribe, installMode)
  const [dismissed, setDismissed] = useState(() => {
    try { return Number(localStorage.getItem(reminderKey)) > Date.now() }
    catch { return false }
  })
  const [prompting, setPrompting] = useState(false)
  const [showSteps, setShowSteps] = useState(false)
  const [showBrowserMenu, setShowBrowserMenu] = useState(false)

  useEffect(() => {
    if (mode !== 'hidden') setShowBrowserMenu(false)
  }, [mode])

  function dismiss() {
    setDismissed(true)
    try { localStorage.setItem(reminderKey, String(Date.now() + reminderDelay)) }
    catch { /* Dismiss for this visit if storage is unavailable. */ }
  }

  async function install() {
    const prompt = available
    if (!prompt || prompting) return
    setPrompting(true)
    try {
      const result = await prompt.prompt()
      if (result.outcome === 'accepted') installed = true
      else dismiss()
    } catch {
      setShowBrowserMenu(true)
    } finally {
      if (available === prompt) available = undefined
      notify()
      setPrompting(false)
    }
  }

  if (dismissed || standalone.matches || appleStandalone || installed ||
    (mode === 'hidden' && !showBrowserMenu)) return null

  return <section className="panel install-banner" aria-label="Install StudyPilot">
    <span className="today-icon"><Download size={21} aria-hidden="true" /></span>
    <div>
      <h2>Install StudyPilot</h2>
      <p className="muted">Open your planner from your Home Screen and study offline.</p>
      {showSteps && <p role="status"><Share size={15} aria-hidden="true" /> In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong> → <strong>Add</strong>.</p>}
      {showBrowserMenu && <p role="status">Open your browser menu and look for <strong>Install StudyPilot</strong>.</p>}
    </div>
    <div className="install-actions">
      {mode === 'native' && <button className="button primary" disabled={prompting} onClick={() => void install()}>Install app</button>}
      {mode === 'apple' && !showSteps && <button className="button primary" onClick={() => setShowSteps(true)}>How to install</button>}
      <button className="button secondary" onClick={dismiss}>Not now</button>
    </div>
  </section>
}
