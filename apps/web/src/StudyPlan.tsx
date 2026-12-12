import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { dateKey, shiftDate, shortDate } from './data'

export default function StudyPlan({ selected, select, agenda, hasItems, add }: {
  selected: string
  select: (date: string) => void
  agenda: ReactNode
  hasItems: (date: string) => boolean
  add: () => void
}) {
  const [month, setMonth] = useState(() => new Date(selected.slice(0, 7) + '-01T00:00'))
  const monday = shiftDate(month, -((month.getDay() + 6) % 7))
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cellCount = Math.ceil((days + (month.getDay() + 6) % 7) / 7) * 7

  function choose(day: Date) {
    if (day.getMonth() !== month.getMonth()) setMonth(new Date(day.getFullYear(), day.getMonth(), 1))
    select(dateKey(day))
  }

  return <>
    <section className="plan-month" aria-label="Month calendar">
      <div className="section-title">
        <h2 aria-live="polite">{shortDate(dateKey(month), { month: 'long', year: 'numeric' })}</h2>
        <div className="plan-month-actions">
          <button className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={18} /></button>
          <button className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="plan-grid">
        {Array.from({ length: 7 }, (_, index) => <span key={index} className="plan-weekday">
          {shortDate(dateKey(shiftDate(monday, index)), { weekday: 'short' })}
        </span>)}
        {Array.from({ length: cellCount }, (_, index) => {
          const day = shiftDate(monday, index)
          const key = dateKey(day)
          const populated = hasItems(key)
          return <button key={key} aria-label={shortDate(key, { dateStyle: 'full' }) + (populated ? ', scheduled items' : '')}
            aria-pressed={selected === key} aria-current={key === dateKey() ? 'date' : undefined}
            className="plan-day" data-outside={day.getMonth() !== month.getMonth() || undefined}
            data-populated={populated || undefined} onClick={() => choose(day)}>{day.getDate()}</button>
        })}
      </div>
    </section>
    <section className="panel day-agenda">
      <div className="section-title">
        <h2>{shortDate(selected, { dateStyle: 'medium' })}</h2>
        <button className="text-button" onClick={add}><Plus size={16} /> New event</button>
      </div>
      {agenda}
    </section>
  </>
}
