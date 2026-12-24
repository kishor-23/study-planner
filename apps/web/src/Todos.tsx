import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Pencil, Pin, Plus, X } from 'lucide-react'
import { todoColors, todoTags, todoItemLimit, type TodoCard, type TodoItem } from '../shared/sync'
import { dateKey, write, type Todo } from './data'
import { useStudyDb } from './StudyStorage'

const tagIcons = { Study: '✏️', Revision: '📚', Health: '💪', Work: '💼', Ideas: '💡', General: '' }
const emptyDraft = { title: '', color: 'pink', tag: 'Study', items: [] } satisfies Omit<TodoCard, 'id' | 'workspaceId'>
type CardDraft = Omit<TodoCard, 'id' | 'workspaceId'> & { id?: string; legacy?: boolean }

function legacyCard(todo: Todo): TodoCard & { legacy: true } {
  const { id, title, completedAt } = todo
  return { id, workspaceId: todo.workspaceId, title, legacy: true, color: 'lavender', tag: 'General',
    items: [{ id, title, completedAt }] }
}

function ChecklistItem({ item, disabled, toggle }: { item: TodoItem; disabled: boolean; toggle: () => void }) {
  return <label className="todo-check-row" data-done={Boolean(item.completedAt)}>
    <input type="checkbox" checked={Boolean(item.completedAt)} onChange={toggle} disabled={disabled} />
    <span className="todo-check-mark" aria-hidden="true">
      <svg viewBox="0 0 16 16"><path d="m3.5 8 3 3 6-6" pathLength="1" /></svg>
    </span>
    <span className="todo-item-title">{item.title}
      {item.completedAt && <svg className="todo-strike" viewBox="0 0 180 8" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1 5 Q23 1 45 4 T91 4 T137 4 T179 4" pathLength="1" />
      </svg>}
    </span>
  </label>
}

export default function Todos({ workspaceId, dashboard = false }: { workspaceId: string; dashboard?: boolean }) {
  const db = useStudyDb()
  const cards = useLiveQuery(() => db.transaction('r', db.todos, db.todoCards, async () => [
    ...await db.todoCards.where('workspaceId').equals(workspaceId).toArray(),
    ...(await db.todos.where('workspaceId').equals(workspaceId).toArray()).map(legacyCard),
  ]), [db, workspaceId])
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<CardDraft>(emptyDraft)
  const [itemTitle, setItemTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const pinKey = db.name + ':pinned-todo:' + workspaceId
  const [pinnedId, setPinnedId] = useState<string | null>(() => {
    try { return localStorage.getItem(pinKey) } catch { return null }
  })
  const pinned = cards?.find(card => card.id === pinnedId)

  function pin(id: string | null) {
    setPinnedId(id)
    try {
      if (id) localStorage.setItem(pinKey, id)
      else localStorage.removeItem(pinKey)
    } catch {
      setError('This browser could not remember the pinned card.')
    }
  }

  const items = (cards ?? []).flatMap(card => card.items)
  const today = dateKey()
  const openCount = items.filter(item => !item.completedAt).length
  const doneToday = items.filter(item => item.completedAt && dateKey(new Date(item.completedAt)) === today).length

  async function change(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await write(db, ['todos', 'todoCards'], action)
      return true
    } catch {
      setError('Could not save changes. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function open(card?: TodoCard & { legacy?: boolean }) {
    setDraft(card ?? emptyDraft)
    setItemTitle('')
    setError('')
    setDeleting(false)
    dialog.current?.showModal()
    dialog.current?.querySelector<HTMLInputElement>('input')?.focus()
  }

  function append(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const title = itemTitle.trim()
    if (!title || draft.items.length >= todoItemLimit) return
    const item = { id: crypto.randomUUID(), title }
    setDraft(current => ({ ...current, items: [...current.items, item] }))
    setItemTitle('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const title = draft.title.trim()
    if (!title) {
      setError('Enter a card title.')
      return
    }
    const checklist = draft.items.map(item => ({ ...item, title: item.title.trim() }))
    if (checklist.some(item => !item.title)) {
      setError('Enter a name for each item or remove the empty row.')
      return
    }
    const pending = itemTitle.trim()
    if (pending && checklist.length < todoItemLimit) checklist.push({ id: crypto.randomUUID(), title: pending })
    const card: TodoCard = { id: draft.legacy ? crypto.randomUUID() : draft.id ?? crypto.randomUUID(),
      workspaceId, title, items: checklist, color: draft.color, tag: draft.tag }
    const saved = await change(async () => {
      if (draft.legacy && draft.id) {
        const old = await db.todos.get(draft.id)
        if (!old) throw new Error('To-do was removed')
        card.items = card.items.map(item => item.id === old.id ? { ...item, completedAt: old.completedAt } : item)
        await db.todoCards.add(card)
        await db.todos.delete(old.id)
      } else if (draft.id) {
        const updated = await db.todoCards.update(draft.id, current => {
          const completed = new Map(current.items.map(item => [item.id, item.completedAt]))
          Object.assign(current, card, { items: card.items.map(item => ({ ...item, completedAt: completed.get(item.id) })) })
        })
        if (!updated) throw new Error('Card was removed')
      } else await db.todoCards.add(card)
    })
    if (saved) {
      if (draft.legacy && draft.id === pinnedId) pin(card.id)
      dialog.current?.close()
    }
  }

  function toggle(card: TodoCard & { legacy?: boolean }, id: string) {
    void change(async () => {
      const next = (completedAt?: string) => completedAt ? undefined : new Date().toISOString()
      if (card.legacy) {
        await db.todos.update(card.id, item => { item.completedAt = next(item.completedAt) })
      } else {
        await db.todoCards.update(card.id, current => {
          current.items = current.items.map(item => item.id === id ? { ...item, completedAt: next(item.completedAt) } : item)
        })
      }
    })
  }

  async function remove() {
    if (!draft.id) return
    if (!deleting) {
      setDeleting(true)
      return
    }
    const id = draft.id
    if (await change(() => draft.legacy ? db.todos.delete(id) : db.todoCards.delete(id))) {
      if (id === pinnedId) pin(null)
      dialog.current?.close()
    }
  }

  function renderCard(card: TodoCard & { legacy?: boolean }) {
    return <article className="todo-card" data-color={card.color} key={card.id}>
      <div className="todo-card-meta">
        <span className="todo-tag">{tagIcons[card.tag] && <span aria-hidden="true">{tagIcons[card.tag]} </span>}{card.tag}</span>
        <div className="todo-card-actions">
          <span>{card.items.filter(item => item.completedAt).length}/{card.items.length} done</span>
          <button type="button" className="icon-button todo-pin" aria-label={'Pin card ' + card.title}
            aria-pressed={pinnedId === card.id} title={pinnedId === card.id ? 'Unpin from Dashboard' : 'Pin to Dashboard'}
            disabled={busy} onClick={() => pin(pinnedId === card.id ? null : card.id)}>
            <Pin size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <h2>{dashboard ? card.title : <button type="button" className="todo-card-title"
        aria-label={'Edit card ' + card.title} onClick={() => open(card)}>
        <span>{card.title}</span><Pencil size={15} aria-hidden="true" />
      </button>}</h2>
      {card.items.map(item => <ChecklistItem key={item.id} item={item} disabled={busy} toggle={() => toggle(card, item.id)} />)}
    </article>
  }

  if (dashboard) return <section className="panel todo-dashboard" aria-labelledby="dashboard-todo-heading">
    <div className="section-title">
      <h2 id="dashboard-todo-heading">To-do list</h2>
      <a href="#todos" className="text-button">Open board <ArrowRight size={16} aria-hidden="true" /></a>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {pinned ? renderCard(pinned) : cards && <p className="muted">Pin a card from your to-do board to see it here.</p>}
  </section>

  return <div className="todo-board">
    <div className="page-heading dashboard-heading">
      <div><h1>To-do list</h1>{cards && <p>{openCount} open · {doneToday} done today</p>}</div>
      <button type="button" className="button primary" data-tour-target="todos" disabled={busy || !cards} onClick={() => open()}>
        <Plus size={17} aria-hidden="true" /> Add card
      </button>
    </div>
    {error && !dialog.current?.open && <p role="alert" className="error">{error}</p>}
    {cards && (cards.length ? <div className="todo-card-grid">
      {cards.map(renderCard)}
    </div> : <p className="panel empty">Add a card to start your list.</p>)}

    <dialog className="todo-composer" data-color={draft.color} ref={dialog} aria-labelledby="todo-editor-heading"
      onCancel={event => { if (busy) event.preventDefault(); else setError('') }}>
      <form onSubmit={save}>
        <div className="section-title">
          <h2 id="todo-editor-heading">{draft.id ? 'Edit card' : 'New card'}</h2>
          <button type="button" className="icon-button todo-close" aria-label="Close card" disabled={busy}
            onClick={() => { setError(''); dialog.current?.close() }}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="todo-title-field">
          <input aria-label="Card title" placeholder="Card title" autoFocus required maxLength={120}
            value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} readOnly={busy} />
          {draft.title && <svg viewBox="0 0 500 10" preserveAspectRatio="none" aria-hidden="true">
            <path d="M1 6 Q27 1 54 5 T109 6 M210 7 Q258 1 313 6 M417 5 Q449 10 499 5" pathLength="1" />
          </svg>}
        </div>
        <fieldset className="todo-fieldset">
          <legend>To-do list</legend>
          {draft.items.map((item, index) => <div key={item.id} className="todo-draft-row">
            <span className="todo-draft-square" aria-hidden="true" />
            <input aria-label={'Item ' + (index + 1)} value={item.title} required maxLength={120} readOnly={busy}
              onChange={event => setDraft({ ...draft, items: draft.items.map(row =>
                row.id === item.id ? { ...row, title: event.target.value } : row) })} />
            <button type="button" className="icon-button" aria-label={'Remove item ' + (index + 1)} disabled={busy}
              onClick={() => setDraft({ ...draft, items: draft.items.filter(row => row.id !== item.id) })}><X size={17} aria-hidden="true" /></button>
          </div>)}
          {draft.items.length < todoItemLimit && <div className="todo-draft-row">
            <span className="todo-draft-square" aria-hidden="true" />
            <input aria-label="New to-do item" placeholder="Add a to-do and press Enter" maxLength={120}
              value={itemTitle} readOnly={busy} onChange={event => setItemTitle(event.target.value)} onKeyDown={append} />
          </div>}
        </fieldset>
        <div className="todo-composer-options">
          <fieldset className="todo-fieldset">
            <legend>Color</legend>
            <div className="todo-swatches">
              {todoColors.map(color => <label key={color} data-color={color}>
                <input type="radio" name="card-color" aria-label={color} checked={draft.color === color} disabled={busy}
                  onChange={() => setDraft({ ...draft, color })} />
              </label>)}
            </div>
          </fieldset>
          <label>Tag<select aria-label="Tag" value={draft.tag} disabled={busy}
            onChange={event => setDraft({ ...draft, tag: event.target.value as TodoCard['tag'] })}>
            {todoTags.map(tag => <option key={tag}>{tag}</option>)}
          </select></label>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="form-actions">
          {draft.id && <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>
            {deleting ? 'Confirm delete' : 'Delete card'}
          </button>}
          <button type="button" className="button secondary" disabled={busy}
            onClick={() => { setError(''); dialog.current?.close() }}>Cancel</button>
          <button className="button primary" disabled={busy}>{draft.id ? 'Save' : 'Add card'}</button>
        </div>
      </form>
    </dialog>
  </div>
}
