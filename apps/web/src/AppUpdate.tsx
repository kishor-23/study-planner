import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'

export default function AppUpdate() {
  const registration = useRef<ServiceWorkerRegistration>(null)
  const reloading = useRef(false)
  const [available, setAvailable] = useState(false)
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const worker = navigator.serviceWorker
    let previous = worker.controller
    let installing: ServiceWorker | null = null
    let lastCheck = 0
    let active = true

    function onControllerChange() {
      const current = worker.controller
      if (previous && current && previous !== current) {
        if (reloading.current) location.reload()
        else setAvailable(true)
      }
      previous = current
    }

    function onInstallState() {
      if (installing?.state === 'installed' && worker.controller) setAvailable(true)
    }

    function onUpdateFound() {
      installing?.removeEventListener('statechange', onInstallState)
      installing = registration.current?.installing ?? null
      installing?.addEventListener('statechange', onInstallState)
      onInstallState()
    }

    function check() {
      const current = registration.current
      if (!current || !navigator.onLine || document.visibilityState !== 'visible') return
      if (current.waiting && worker.controller) setAvailable(true)
      const now = Date.now()
      if (now - lastCheck < 10_000) return
      lastCheck = now
      void current.update().catch(() => { lastCheck = 0 })
    }

    worker.addEventListener('controllerchange', onControllerChange)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', check)
    void worker.register('/sw.js', { updateViaCache: 'none' }).then(result => {
      if (!active) return
      registration.current = result
      result.addEventListener('updatefound', onUpdateFound)
      onUpdateFound()
      check()
    }).catch(() => {
      // StudyPilot remains usable without an offline worker.
    })

    return () => {
      active = false
      installing?.removeEventListener('statechange', onInstallState)
      registration.current?.removeEventListener('updatefound', onUpdateFound)
      registration.current = null
      worker.removeEventListener('controllerchange', onControllerChange)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  function reload() {
    const waiting = registration.current?.waiting
    if (!waiting) {
      location.reload()
      return
    }
    reloading.current = true
    setApplying(true)
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  if (!available) return null
  return <div className="app-update">
    <p role="status">A StudyPilot update is ready.</p>
    <button className="button primary" disabled={applying} onClick={reload}>
      <RefreshCw size={16} /> {applying ? 'Updating…' : 'Reload app'}
    </button>
  </div>
}
