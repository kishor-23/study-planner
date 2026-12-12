import { useEffect, useRef, useState } from 'react'
import { Check, Pause, Play, X } from 'lucide-react'

const durations = [15, 25, 45]

export default function FocusSession({ title, subject, close }: { title: string; subject?: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [duration, setDuration] = useState(25)
  const [remaining, setRemaining] = useState(25 * 60)
  const [deadline, setDeadline] = useState<number>()
  const [started, setStarted] = useState(false)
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
      if (!left) setDeadline(undefined)
    }
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [deadline])

  function toggle() {
    if (deadline) {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
      setDeadline(undefined)
    } else if (remaining) {
      setStarted(true)
      setDeadline(Date.now() + remaining * 1000)
    }
  }

  return <dialog className="focus-session" ref={dialog} aria-labelledby="focus-title" onCancel={event => { event.preventDefault(); close() }}>
    <div className="focus-content">
      <div className="section-title">
        <p>Focus session</p>
        <button className="icon-button" aria-label="Close focus session" onClick={close}><X size={20} /></button>
      </div>
      <h1 id="focus-title">{title}</h1>
      {subject && <p className="muted">{subject}</p>}
      <div className="focus-timer">
        <div className="focus-ring" style={{ background: `conic-gradient(var(--focus-progress) ${remaining / (duration * 60) * 100}%, var(--focus-track) 0)` }}>
          <span role="timer" aria-label="Time remaining">{display}</span>
        </div>
        {!started && <div className="focus-durations" role="group" aria-label="Session length">
          {durations.map(minutes => <button key={minutes} className="button secondary" aria-pressed={duration === minutes}
            onClick={() => { setDuration(minutes); setRemaining(minutes * 60) }}>{minutes} min</button>)}
        </div>}
        {remaining === 0 && <p role="status">Focus time is complete.</p>}
        <div className="focus-actions">
          {remaining > 0 && <button className="button primary" onClick={toggle}>
            {deadline ? <Pause size={18} /> : <Play size={18} />}
            {deadline ? 'Pause' : started ? 'Resume' : 'Start timer'}
          </button>}
          <button className="button secondary" onClick={close}><Check size={18} /> Finish</button>
        </div>
      </div>
    </div>
  </dialog>
}
