import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Headphones, Timer } from 'lucide-react'

const durations = [15, 25, 45]

export default function FocusSession({ title, subject, close }: { title: string; subject?: string; close: () => void }) {
  const [expanded, setExpanded] = useState(true)
  const [duration, setDuration] = useState(25)
  const [remaining, setRemaining] = useState(25 * 60)
  const [deadline, setDeadline] = useState<number>()
  const [started, setStarted] = useState(false)
  const [track, setTrack] = useState<{ url: string; name: string }>()
  const [audioError, setAudioError] = useState(false)
  const trackUrl = track?.url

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
      setExpanded(false)
    }
  }

  const display = [Math.floor(remaining / 60), remaining % 60]
    .map(value => String(value).padStart(2, '0')).join(':')

  return <aside className="focus-island" aria-label="Focus session" data-expanded={expanded}>
    <button type="button" className="focus-island-toggle" aria-expanded={expanded}
      aria-controls="focus-island-controls" onClick={() => setExpanded(value => !value)}>
      <Timer size={18} aria-hidden="true" />
      <span role="status">{!remaining ? 'Session complete' : deadline ? 'Focusing' : started ? 'Paused' : 'Focus session'}</span>
      <span className="focus-island-time" role="timer" aria-label="Time remaining">{display}</span>
      {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
    </button>
    <div className="focus-island-controls" id="focus-island-controls" hidden={!expanded}>
      <h2>{title}</h2>
      {subject && <p className="muted">{subject}</p>}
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
  </aside>
}
