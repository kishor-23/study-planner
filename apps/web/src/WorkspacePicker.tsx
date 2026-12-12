import { useRef, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { write, type Workspace } from './data'
import { useStudyDb } from './StudyStorage'

export default function WorkspacePicker({ workspaces, active, select }: {
  workspaces: Workspace[]
  active: Workspace
  select: (id: string) => void
}) {
  const db = useStudyDb()
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function open(edit: boolean) {
    setEditing(edit)
    setName(edit ? active.name : '')
    setCategory(edit ? active.category : '')
    setError('')
    dialog.current?.showModal()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!name.trim()) return setError('Enter a workspace name.')
    setBusy(true)
    try {
      const id = editing ? active.id : crypto.randomUUID()
      await write(db, ['workspaces'], () => db.workspaces.put({ id, name: name.trim(), category: category.trim() }))
      select(id)
      dialog.current?.close()
    } catch {
      setError('Could not save the workspace. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="workspace-picker">
    <label>Workspace
      <select aria-label="Workspace" value={active.id} onChange={event => select(event.target.value)}>
        {workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
      </select>
    </label>
    <button className="icon-button" aria-label="New workspace" onClick={() => open(false)}><Plus size={18} /></button>
    <button className="text-button" aria-label="Edit workspace" onClick={() => open(true)}>Edit</button>
    <dialog ref={dialog} aria-labelledby="workspace-heading" onCancel={event => { if (busy) event.preventDefault() }}>
      <form onSubmit={save}>
        <h2 id="workspace-heading">{editing ? 'Edit workspace' : 'New workspace'}</h2>
        <label>Name<input autoFocus required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
        <label>Category (optional)<input maxLength={80} value={category} onChange={event => setCategory(event.target.value)} placeholder="Exam preparation, interview, or your own category" /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="text-button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="button primary" disabled={busy}>Save workspace</button>
        </div>
      </form>
    </dialog>
  </div>
}
