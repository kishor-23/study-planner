import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

const stops = [
  { route: 'dashboard', target: 'today', title: 'See what’s due today', body: 'These two totals show tasks due and flashcards ready to review. Select either total to open its list.' },
  { route: 'dashboard', target: 'workspace', title: 'Choose a workspace', body: 'Switch between courses or projects here. Load the CS sample on Today to explore a workspace with example content.' },
  { route: 'dashboard', target: 'focus', title: 'Start a focus session', body: 'Use this button to start a study timer. You can minimize it and continue working in the app.' },
  { route: 'topics', target: 'topics', title: 'Organize by topic', body: 'Create a topic for each subject, then use it to group related tasks, notes, and study materials.' },
  { route: 'tasks', target: 'tasks', title: 'Track deadlines', body: 'Give an assignment a due date and mark it complete when you finish.' },
  { route: 'todos', target: 'todos', title: 'Break work into steps', body: 'Create a checklist for a project. Pin it to keep the next steps visible on Today.' },
  { route: 'calendar', target: 'calendar', title: 'Plan your study time', body: 'See deadlines and scheduled sessions together. Use New event to set aside time to study.' },
  { route: 'materials', target: 'materials', title: 'Save study resources', body: 'Bookmark videos, websites, and Google Drive PDFs so you can find them again by topic.' },
  { route: 'notes', target: 'notes', title: 'Capture what you learn', body: 'Write Markdown notes, tag them, and link related ideas as you study.' },
  { route: 'quizzes', target: 'quizzes', title: 'Check your understanding', body: 'Use New quiz to create a practice quiz. Check each answer as you go for feedback.' },
  { route: 'flashcards', target: 'flashcards', title: 'Review over time', body: 'Start with New deck to group your cards. During review, reveal each answer and rate your recall to schedule the next review.' },
] as const

export default function QuickTour({ page, close }: { page: string; close: () => void }) {
  const [index, setIndex] = useState(0)
  const [spotlight, setSpotlight] = useState<{ bounds: DOMRect; radius: string }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const stop = stops[index]
  const last = index === stops.length - 1

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [index])

  useEffect(() => {
    setSpotlight(undefined)
    if (page !== stop.route) return

    let frame = 0
    let target: HTMLElement | undefined
    const resize = new ResizeObserver(queueMeasure)

    function measure() {
      const next = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour-target="${stop.target}"]`))
        .find(element => element.getClientRects().length > 0)
      if (next !== target) {
        if (target) resize.unobserve(target)
        target = next
        if (target) {
          resize.observe(target)
          target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
        }
      }
      const bounds = target?.getBoundingClientRect()
      setSpotlight(target && bounds && bounds.bottom > 0 && bounds.top < innerHeight &&
        bounds.right > 0 && bounds.left < innerWidth
        ? { bounds, radius: getComputedStyle(target).borderRadius }
        : undefined)
    }

    function queueMeasure() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }

    const changes = new MutationObserver(queueMeasure)
    const main = document.getElementById('content')
    if (main) {
      changes.observe(main, { childList: true, subtree: true })
      resize.observe(main)
    }
    window.addEventListener('scroll', queueMeasure, true)
    window.addEventListener('resize', queueMeasure)
    queueMeasure()
    return () => {
      changes.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queueMeasure, true)
      window.removeEventListener('resize', queueMeasure)
    }
  }, [page, stop])

  function move(next: number) {
    window.location.hash = stops[next].route
    setIndex(next)
  }

  return <>
    {spotlight && <div aria-hidden="true" className="quick-tour-spotlight" style={{
      borderRadius: spotlight.radius,
      top: Math.max(0, spotlight.bounds.top),
      left: Math.max(0, spotlight.bounds.left),
      width: Math.min(innerWidth, spotlight.bounds.right) - Math.max(0, spotlight.bounds.left),
      height: Math.min(innerHeight, spotlight.bounds.bottom) - Math.max(0, spotlight.bounds.top),
    }} />}
    <aside className="quick-tour" data-placement={spotlight && spotlight.bounds.bottom > innerHeight / 2 ? 'top' : 'bottom'} aria-label="Quick guided tour" onKeyDown={event => {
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
        {!last && <button type="button" className="button secondary quick-tour-skip" onClick={close}>Skip tour</button>}
        <button type="button" className="button secondary" disabled={index === 0} onClick={() => move(index - 1)}>Back</button>
        <button type="button" className="button primary" onClick={() => last ? close() : move(index + 1)}>{last ? 'Finish' : 'Next'}</button>
      </div>
    </aside>
  </>
}
