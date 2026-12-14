import { useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Plus } from 'lucide-react'
import { write, type Todo } from './data'
import { useStudyDb } from './StudyStorage'

export default function Todos({ workspaceId }: { workspaceId: string }) {
  const db = useStudyDb()
  const items = useLiveQuery(() => db.todos.where('workspaceId').equals(workspaceId).toArray(), [db, workspaceId])
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<{ id?: string; title: string }>({ title: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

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

  function open(item?: Todo) {
    setDraft({ id: item?.id, title: item?.title ?? '' })
    setDeleting(false)
    setError('')
    dialog.current?.showModal()
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const { id } = draft
    const title = draft.title.trim()
    if (!title) {
      setError('Enter a title.')
      return
    }
    const saved = await change(() => id
      ? db.todos.update(id, { title })
      : db.todos.add({ id: crypto.randomUUID(), workspaceId, title }))
    if (saved) dialog.current?.close()
  }

  async function remove(id: string) {
    if (!deleting) {
      setDeleting(true)
      return
    }
    if (await change(() => db.todos.delete(id))) dialog.current?.close()
  }

  return <div className="todo-page">
    <div className="page-heading dashboard-heading">
      <h1>To-do list</h1>
      <button type="button" className="button primary" disabled={busy || !items} onClick={() => open()}>
        <Plus size={17} aria-hidden="true" /> Add to-do
      </button>
    </div>
    {error && !dialog.current?.open && <p role="alert" className="error">{error}</p>}
    {items && <section className="panel" aria-label="To-do items">
      {items.length ? <ul className="item-list">
        {items.map(item => <li key={item.id} className="todo-row" data-completed={item.completedAt ? '' : undefined}>
          <button type="button" className={item.completedAt ? 'task-check checked' : 'task-check'}
            aria-pressed={Boolean(item.completedAt)}
            aria-label={(item.completedAt ? 'Reopen ' : 'Complete ') + item.title} disabled={busy}
            onClick={() => void change(() => db.todos.update(item.id, current => {
              current.completedAt = current.completedAt ? undefined : new Date().toISOString()
            }))}>{item.completedAt && <Check size={16} aria-hidden="true" />}</button>
          <button type="button" className="item-main todo-title" aria-label={'Edit ' + item.title}
            disabled={busy} onClick={() => open(item)}>{item.title}</button>
        </li>)}
      </ul> : <p className="empty">Nothing to do yet.</p>}
    </section>}
    <dialog ref={dialog} aria-labelledby="todo-editor-heading" onCancel={event => {
      if (busy) event.preventDefault()
      else setError('')
    }}>
      <form onSubmit={save}>
        <h2 id="todo-editor-heading">{draft.id ? 'Edit to-do' : 'Add to-do'}</h2>
        <label>Title
          <input autoFocus required maxLength={120} value={draft.title} readOnly={busy}
            onChange={event => setDraft({ ...draft, title: event.target.value })} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="form-actions">
          {draft.id && <button type="button" className="danger" disabled={busy}
            onClick={() => void remove(draft.id!)}>{deleting ? 'Confirm delete' : 'Delete'}</button>}
          <button type="button" className="button secondary" disabled={busy}
            onClick={() => { setError(''); dialog.current?.close() }}>Cancel</button>
          <button className="button primary" disabled={busy}>{draft.id ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </dialog>
  </div>
}
