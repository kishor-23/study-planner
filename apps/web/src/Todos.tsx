import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { write } from './data'
import { useStudyDb } from './StudyStorage'

export default function Todos({ workspaceId }: { workspaceId: string }) {
  const db = useStudyDb()
  const items = useLiveQuery(() => db.todos.where('workspaceId').equals(workspaceId).toArray(), [db, workspaceId])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()

  async function change(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await write(db, ['todos'], action)
      return true
    } catch {
      setError('Could not save changes. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const input = form.elements.namedItem('title') as HTMLInputElement
    const title = input.value.trim()
    if (!title) {
      setError('Enter a title.')
      input.focus()
      return
    }
    const saved = await change(() => id
      ? db.todos.update(id, { title })
      : db.todos.add({ id: crypto.randomUUID(), workspaceId, title }))
    if (saved && id) setEditing(undefined)
    if (saved && !id) {
      form.reset()
      input.focus()
    }
  }

  return <div className="todo-page">
    <div className="page-heading"><h1>To-do list</h1></div>
    <form className="todo-form" onSubmit={save}>
      <input name="title" aria-label="New to-do title" placeholder="Add a to-do" required maxLength={120} readOnly={busy} />
      <button className="button primary" disabled={busy || !items}><Plus size={17} aria-hidden="true" /> Add</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    {items && [false, true].map(completed => {
      const section = items.filter(item => Boolean(item.completedAt) === completed)
      const heading = completed ? 'todo-completed' : 'todo-pending'
      return <section className="panel" key={heading} aria-labelledby={heading}>
        <div className="section-title"><h2 id={heading}>{completed ? 'Completed' : 'To do'}</h2></div>
        {section.length ? <ul className="item-list">
          {section.map(item => <li key={item.id} className="todo-row">
            {editing === item.id ? <form className="todo-form" onSubmit={event => void save(event, item.id)}>
              <input name="title" aria-label="Edit to-do title" defaultValue={item.title} autoFocus required maxLength={120} readOnly={busy} />
              <button className="button primary" disabled={busy}>Save</button>
              <button type="button" className="button secondary" disabled={busy} onClick={() => setEditing(undefined)}>Cancel</button>
            </form> : <>
              <button type="button" className={completed ? 'task-check checked' : 'task-check'} aria-pressed={completed}
                aria-label={(completed ? 'Reopen ' : 'Complete ') + item.title} disabled={busy}
                onClick={() => void change(() => db.todos.update(item.id, current => {
                  current.completedAt = current.completedAt ? undefined : new Date().toISOString()
                }))}>{completed && <Check size={16} aria-hidden="true" />}</button>
              <span className="todo-title">{item.title}</span>
              <button type="button" className="icon-button" aria-label={'Edit ' + item.title} disabled={busy}
                onClick={() => { setDeleting(undefined); setEditing(item.id) }}><Pencil size={17} aria-hidden="true" /></button>
              <button type="button" className="icon-button" aria-label={'Delete ' + item.title} disabled={busy}
                onClick={() => setDeleting(item.id)}><Trash2 size={17} aria-hidden="true" /></button>
              {deleting === item.id && <div className="todo-confirm">
                <button type="button" className="button secondary" disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</button>
                <button type="button" className="danger" disabled={busy}
                  onClick={async () => { if (await change(() => db.todos.delete(item.id))) setDeleting(undefined) }}>Confirm delete</button>
              </div>}
            </>}
          </li>)}
        </ul> : <p className="empty">{completed ? 'No completed items.' : 'Nothing to do yet.'}</p>}
      </section>
    })}
  </div>
}
