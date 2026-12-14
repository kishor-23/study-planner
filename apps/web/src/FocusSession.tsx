import { useEffect, useRef, useState } from 'react'
import { Bell, X } from 'lucide-react'

const durations = [15, 25, 45]

export default function FocusSession({ title, subject, close }: { title: string; subject?: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [duration, setDuration] = useState(25)
  const [remaining, setRemaining] = useState(25 * 60)
  const [deadline, setDeadline] = useState<number>()
  const [started, setStarted] = useState(false)
  const [alerts, setAlerts] = useState(false)
  const [enabling, setEnabling] = useState(false)
  const [alertStatus, setAlertStatus] = useState('')
  const subscription = useRef<PushSubscription>(null)
  const pending = useRef(Promise.resolve(false))
  const activeTimer = useRef<string>(undefined)
  const supported = 'Notification' in window && 'serviceWorker' in navigator

  async function enableAlerts() {
    setEnabling(true)
    try {
      if (await Notification.requestPermission() !== 'granted') {
        setAlertStatus('Allow notifications in your browser settings to receive alerts.')
        return
      }
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration?.active) {
        setAlertStatus('Reload StudyPilot after its app update to enable notifications.')
        return
      }
      setAlerts(true)
      const response = await fetch('/api/focus-notification', { signal: AbortSignal.timeout(5000) })
      if (!response.ok) {
        setAlertStatus(response.status === 401 ? 'Alerts enabled while StudyPilot is open. Sign in for alerts when it is closed.'
          : 'Alerts enabled while StudyPilot is open.')
        return
      }
      const { publicKey } = await response.json() as { publicKey: string }
      if (!registration.pushManager) throw new Error('Web Push unavailable')
      subscription.current = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
      setAlertStatus('Background alerts enabled. Delivery may take about a minute.')
    } catch {
      setAlertStatus('Background alerts are unavailable on this device. Keep StudyPilot open for timer alerts.')
    } finally {
      setEnabling(false)
    }
  }

  function cancelAlert() {
    const timer = activeTimer.current
    activeTimer.current = undefined
    if (!timer) return
    pending.current = pending.current.then(async scheduled => {
      if (scheduled) {
        const response = await fetch('/api/focus-notification?timer=' + timer, { method: 'DELETE', keepalive: true })
        if (!response.ok) throw new Error('Cancellation failed')
      }
      return false
    }).catch(() => {
      setAlertStatus('Could not cancel the background alert. It may still arrive.')
      return false
    })
  }

  function dismiss() {
    cancelAlert()
    close()
  }
  const seconds = String(remaining % 60).padStart(2, '0')
  const display = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + seconds

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    if (!deadline) return
    const endsAt = deadline
    function tick() {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setRemaining(left)
      if (!left) {
        const timer = activeTimer.current
        activeTimer.current = undefined
        setDeadline(undefined)
        if (timer && alerts) void pending.current.then(async scheduled => {
          if (scheduled) return
          const registration = await navigator.serviceWorker.getRegistration()
          await registration?.showNotification('Focus timer complete', {
            body: 'Your study session is finished.',
            icon: '/icon-192.png',
            tag: 'focus-' + timer,
            data: { focusTimer: true },
          })
        }).catch(() => {})
      }
    }
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [deadline, alerts])

  function toggle() {
    if (deadline) {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
      setDeadline(undefined)
      cancelAlert()
    } else if (remaining) {
      setStarted(true)
      const due = Date.now() + remaining * 1000
      const timer = crypto.randomUUID()
      activeTimer.current = timer
      setDeadline(due)
      const push = subscription.current
      pending.current = pending.current.then(async () => {
        if (!push || activeTimer.current !== timer) return false
        const response = await fetch('/api/focus-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timer, due, subscription: push.toJSON() }),
          signal: AbortSignal.timeout(8000),
        })
        if (!response.ok) throw new Error('Could not schedule')
        return true
      }).catch(() => {
        setAlertStatus('Background alert could not be scheduled. Keep StudyPilot open for the timer alert.')
        return false
      })
    }
  }

  return <dialog className="focus-session" ref={dialog} aria-labelledby="focus-title" onCancel={event => { event.preventDefault(); dismiss() }}>
    <div className="focus-content">
      <header className="focus-header">
        <div className="focus-topline">
          <button className="icon-button focus-close" aria-label="Close focus session" onClick={dismiss}><X size={20} /></button>
          <p>Focus session</p>
        </div>
        <h1 id="focus-title">{title}</h1>
        {subject && <p className="muted">{subject}</p>}
      </header>
      <div className="focus-timer">
        <div className="focus-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="56" className="focus-track" />
            {remaining > 0 && <circle cx="60" cy="60" r="56" className="focus-progress"
              pathLength="100" strokeDasharray={`${remaining / (duration * 60) * 100} 100`}
              transform="rotate(-90 60 60)" />}
          </svg>
          <div className="focus-readout">
            <span role="timer" aria-label="Time remaining">{display}</span>
            <span className="muted">of {duration}:00</span>
          </div>
        </div>
        {!started && <div className="focus-durations" role="group" aria-label="Session length">
          {durations.map(minutes => <button key={minutes} className="button secondary" aria-pressed={duration === minutes}
            onClick={() => { setDuration(minutes); setRemaining(minutes * 60) }}>{minutes} min</button>)}
        </div>}
        {supported && !started && !alerts && <button type="button" className="button secondary" disabled={enabling}
          onClick={() => void enableAlerts()}><Bell size={16} aria-hidden="true" /> Enable timer alerts</button>}
        {alertStatus && <p className="muted" role="status">{alertStatus}</p>}
        {remaining === 0 && <p role="status">Focus time is complete.</p>}
        <div className="focus-actions">
          {remaining > 0 && <button className="button primary" disabled={enabling} onClick={toggle}>
            {deadline ? 'Pause' : started ? 'Resume' : 'Start timer'}
          </button>}
          <button className="button secondary" onClick={dismiss}>Done</button>
        </div>
      </div>
    </div>
  </dialog>
}
