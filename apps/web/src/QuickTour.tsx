import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

const stops = [
  { route: 'dashboard', title: 'Today and focus', body: 'See what’s due, check your flashcard reviews, and start a focus session from Today. Load the CS sample to explore with example content.' },
  { route: 'topics', title: 'Organize by topic', body: 'Create a topic for each subject, then use it to group related tasks, notes, and study materials.' },
  { route: 'tasks', title: 'Track deadlines', body: 'Give an assignment a due date and mark it complete when you finish.' },
  { route: 'todos', title: 'Break work into steps', body: 'Create a checklist for a project. Pin it to keep the next steps visible on Today.' },
  { route: 'calendar', title: 'Plan your study time', body: 'See deadlines and scheduled sessions together. Use New event to set aside time to study.' },
  { route: 'materials', title: 'Save study resources', body: 'Bookmark videos, websites, and Google Drive PDFs so you can find them again by topic.' },
  { route: 'notes', title: 'Capture what you learn', body: 'Write Markdown notes, tag them, and link related ideas as you study.' },
  { route: 'quizzes', title: 'Check your understanding', body: 'Try a practice quiz and check each answer for feedback.' },
  { route: 'flashcards', title: 'Review over time', body: 'Reveal each answer and rate your recall to schedule the next review.' },
] as const

export default function QuickTour({ close }: { close: () => void }) {
  const [index, setIndex] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const stop = stops[index]
  const last = index === stops.length - 1

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [index])

  function move(next: number) {
    window.location.hash = stops[next].route
    setIndex(next)
  }

  return <aside className="quick-tour" aria-label="Quick guided tour" onKeyDown={event => {
    if (event.key === 'Escape') close()
  }}>
    <div className="quick-tour-top">
      <label>Step {index + 1} of {stops.length}
        <progress value={index + 1} max={stops.length} aria-label="Tour progress" />
      </label>
      <button type="button" className="icon-button" aria-label="Close quick guided tour" onClick={close}><X size={20} /></button>
    </div>
    <div key={index} className="quick-tour-step">
      <h2 ref={heading} tabIndex={-1}>{stop.title}</h2>
      <p>{stop.body}</p>
    </div>
    <div className="quick-tour-actions">
      <button type="button" className="button secondary" disabled={index === 0} onClick={() => move(index - 1)}>Back</button>
      <button type="button" className="button primary" onClick={() => last ? close() : move(index + 1)}>{last ? 'Finish' : 'Next'}</button>
    </div>
  </aside>
}
