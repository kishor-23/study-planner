import { useEffect, useRef, useState } from 'react'
import { Headphones, Maximize2, Minimize2, Timer, X } from 'lucide-react'

const durations = [15, 25, 45]

export default function FocusSession({ title, subject, close }: { title: string; subject?: string; close: () => void }) {
  const [minimized, setMinimized] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const restoreButton = useRef<HTMLButtonElement>(null)
  const [duration, setDuration] = useState(25)
  const [remaining, setRemaining] = useState(25 * 60)
  const [deadline, setDeadline] = useState<number>()
  const [started, setStarted] = useState(false)
  const [track, setTrack] = useState<{ url: string; name: string }>()
  const [audioError, setAudioError] = useState(false)
  const trackUrl = track?.url

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (minimized) {
      element.close()
      restoreButton.current?.focus()
    } else if (!element.open) {
      element.showModal()
    }
  }, [minimized])

  useEffect(() => () => {
    if (trackUrl) URL.revokeObjectURL(trackUrl)
  }, [trackUrl])

  useEffect(() => {
    if (!deadline) return
    const endsAt = deadline
    function tick() {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setRemaining(left)
      if (!left) setDeadline(undefined)
    }
    const interval = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [deadline])

  function toggleTimer() {
    if (deadline) {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
      setDeadline(undefined)
    } else if (remaining) {
      setStarted(true)
      setDeadline(Date.now() + remaining * 1000)
    }
  }

  const display = [Math.floor(remaining / 60), remaining % 60]
    .map(value => String(value).padStart(2, '0')).join(':')

  return <>
    {minimized && <aside className="focus-island" aria-label="Focus session">
      <button ref={restoreButton} type="button" className="focus-island-toggle"
        aria-label="Restore focus session" aria-controls="focus-session" onClick={() => setMinimized(false)}>
        <Timer size={18} aria-hidden="true" />
        <span role="status">{!remaining ? 'Session complete' : deadline ? 'Focusing' : started ? 'Paused' : 'Focus session'}</span>
        <span className="focus-island-time" role="timer" aria-label="Time remaining">{display}</span>
        <Maximize2 size={16} aria-hidden="true" />
      </button>
    </aside>}
    <dialog ref={dialog} className="focus-session" id="focus-session" aria-labelledby="focus-title"
      onCancel={event => { event.preventDefault(); setMinimized(true) }}>
      <div className="focus-content">
        <header className="focus-header">
          <div className="focus-topline">
            <button type="button" className="icon-button focus-close" aria-label="End focus session" onClick={close}><X size={20} /></button>
            <p>Focus session</p>
            <button type="button" className="button secondary focus-minimize" onClick={() => setMinimized(true)}>
              <Minimize2 size={16} aria-hidden="true" /> Minimize
            </button>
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
          {remaining === 0 && <p role="status">Focus time is complete.</p>}
          {!started && <div className="focus-durations" role="group" aria-label="Session length">
            {durations.map(minutes => <button type="button" key={minutes} className="button secondary"
              aria-pressed={duration === minutes} onClick={() => { setDuration(minutes); setRemaining(minutes * 60) }}>
              {minutes} min
            </button>)}
          </div>}
          <div className="focus-island-music">
            <label><Headphones size={16} aria-hidden="true" /> Choose a music file
              <input type="file" accept="audio/*" onChange={event => {
                const file = event.currentTarget.files?.[0]
                if (!file) return
                setAudioError(false)
                setTrack({ url: URL.createObjectURL(file), name: file.name })
                event.currentTarget.value = ''
              }} />
            </label>
            {track && <><p>{track.name}</p><audio key={track.url} src={track.url} controls loop
              aria-label="Focus music" onError={() => setAudioError(true)} /></>}
            {audioError && <p role="status">This audio file couldn’t be played. Choose another file.</p>}
          </div>
          <div className="focus-actions">
            {remaining > 0 && <button type="button" className="button primary" onClick={toggleTimer}>
              {deadline ? 'Pause' : started ? 'Resume' : 'Start timer'}
            </button>}
            <button type="button" className="button secondary" onClick={close}>Done</button>
          </div>
        </div>
      </div>
    </dialog>
  </>
}
