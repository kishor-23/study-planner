import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X, Trash2 } from 'lucide-react'
import { colors, dateKey, write, type StudyEvent, type Subject, type Task } from './data'
import { useStudyDb } from './StudyStorage'

export type Draft =
  | { kind: 'task'; item?: Task; simple?: boolean }
  | { kind: 'event'; item?: StudyEvent; start?: string; allDay?: boolean }
  | { kind: 'subject' }

export default function Editor({ draft, subjects, workspaceId, close }: {
  draft: Draft; subjects: Subject[]; workspaceId: string; close: () => void
}) {
  const db = useStudyDb()
  const dialog = useRef<HTMLDialogElement>(null)
  const simpleTask = draft.kind === 'task' && draft.simple
  const item = draft.kind === 'subject' ? undefined : draft.item
  const initialStart = draft.kind === 'event' ? draft.item?.start ?? draft.start : undefined
  const time = initialStart?.slice(11, 16) || '09:00'
  const defaultEnd = new Date((initialStart?.slice(0, 10) ?? dateKey()) + 'T' + time)
  defaultEnd.setMinutes(defaultEnd.getMinutes() + 60)
  const defaultEndTime = [defaultEnd.getHours(), defaultEnd.getMinutes()].map(value => String(value).padStart(2, '0')).join(':')
  const [allDay, setAllDay] = useState(draft.kind === 'event' && (draft.item?.allDay ?? draft.allDay ?? false))
  const [title, setTitle] = useState(item?.title ?? '')
  const [subject, setSubject] = useState(item?.subjectId ?? '')
  const [due, setDue] = useState(draft.kind === 'task' ? draft.item?.due ?? '' : '')
  const [startDate, setStartDate] = useState(initialStart?.slice(0, 10) ?? dateKey())
  const [endDate, setEndDate] = useState(draft.kind === 'event' ? draft.item?.end.slice(0, 10) ?? (allDay ? startDate : dateKey(defaultEnd)) : startDate)
  const [startTime, setStartTime] = useState(time)
  const [endTime, setEndTime] = useState(draft.kind === 'event' ? draft.item?.end.slice(11, 16) || defaultEndTime : defaultEndTime)
  const [color, setColor] = useState(colors[subjects.length % colors.length])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    const name = title.trim()
    if (!name) return setError('Enter a name to continue.')
    const id = item?.id ?? crypto.randomUUID()
    setError('')
    setBusy(true)
    try {
      if (draft.kind === 'task') {
        await write(db, ['tasks'], async () => {
          if (draft.item) {
            const updated = await db.tasks.update(id, simpleTask ? { title: name } : { title: name, subjectId: subject, due })
            if (!updated) throw new Error('Task no longer exists')
          } else {
            await db.tasks.add({ id, workspaceId, title: name, subjectId: subject, due })
          }
        })
      } else if (draft.kind === 'event') {
        const start = allDay ? startDate : startDate + 'T' + startTime
        const end = allDay ? endDate : endDate + 'T' + endTime
        if (end < start || (!allDay && end === start)) {
          setError('Choose an end after the start.')
          return
        }
        await write(db, ['events'], () => db.events.put({ id, workspaceId, title: name, subjectId: subject, start, end, allDay }))
      } else {
        await write(db, ['subjects'], () => db.subjects.add({ id, workspaceId, name, color }))
      }
      close()
    } catch {
      setError('Could not save to this browser. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!item) return
    setBusy(true)
    try {
      if (draft.kind === 'task') await write(db, ['tasks'], () => db.tasks.delete(item.id))
      if (draft.kind === 'event') await write(db, ['events'], () => db.events.delete(item.id))
      close()
    } catch {
      setError('Could not delete this item. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="editor-heading" onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={save}>
      <div className="section-title">
        <h2 id="editor-heading">{item ? 'Edit' : 'New'} {draft.kind}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
      </div>
      <label>{draft.kind === 'subject' ? 'Name' : 'Title'}
        <input autoFocus value={title} onChange={event => setTitle(event.target.value)} required maxLength={120} />
      </label>
      {draft.kind === 'subject' ? <fieldset><legend>Color</legend><div className="swatches">
        {colors.map((value, index) => <label key={value} title={['Purple', 'Green', 'Orange', 'Blue', 'Pink'][index]}>
          <input type="radio" name="color" aria-label={['Purple', 'Green', 'Orange', 'Blue', 'Pink'][index]}
            checked={color === value} onChange={() => setColor(value)} style={{ accentColor: value }} />
        </label>)}
      </div></fieldset> : !simpleTask && <label>Subject
        <select value={subject} onChange={event => setSubject(event.target.value)}>
          <option value="">No subject</option>
          {subjects.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>}
      {draft.kind === 'task' && !simpleTask && <label>Due date<input type="date" value={due} onChange={event => setDue(event.target.value)} /></label>}
      {draft.kind === 'event' && <>
        <label className="check-label"><input type="checkbox" checked={allDay} onChange={event => setAllDay(event.target.checked)} /> All-day event</label>
        <div className="form-grid">
          <label>Start date<input type="date" required value={startDate} onChange={event => {
            setStartDate(event.target.value)
            if (endDate < event.target.value) setEndDate(event.target.value)
          }} /></label>
          <label>End date<input type="date" required value={endDate} onChange={event => setEndDate(event.target.value)} /></label>
          {!allDay && <>
            <label>Start time<input type="time" required value={startTime} onChange={event => setStartTime(event.target.value)} /></label>
            <label>End time<input type="time" required value={endTime} onChange={event => setEndTime(event.target.value)} /></label>
          </>}
        </div>
      </>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="form-actions">
        {item && <button type="button" className="danger" disabled={busy}
          onClick={() => deleting ? void remove() : setDeleting(true)}><Trash2 size={16} />{deleting ? 'Confirm delete' : 'Delete'}</button>}
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save ' + draft.kind}</button>
      </div>
    </form>
  </dialog>
}
