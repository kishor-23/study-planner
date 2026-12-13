import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { deleteWorkspace, write, type Workspace } from './data'
import { useStudyDb } from './StudyStorage'

export default function WorkspacePicker({ workspaces, active, select }: {
  workspaces: Workspace[]
  active: Workspace
  select: (id: string) => void
}) {
  const db = useStudyDb()
  const dialog = useRef<HTMLDialogElement>(null)
  const labelId = useId()
  const valueId = useId()
  const [menuContainer, setMenuContainer] = useState<HTMLDialogElement | null>(null)
  const setPicker = useCallback((node: HTMLDivElement | null) => {
    if (node) setMenuContainer(node.closest('dialog'))
  }, [])
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function open(edit: boolean) {
    setEditing(edit)
    setConfirmDelete(false)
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

  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const nextId = await deleteWorkspace(db, active.id)
      if (!nextId) {
        setError('Create another workspace before deleting this one.')
        return
      }
      dialog.current?.close()
      select(nextId)
    } catch {
      setError('Could not delete the workspace. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="workspace-picker" ref={setPicker}>
    <span id={labelId} className="workspace-label">Workspace</span>
    <div className="workspace-picker-row">
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger className="button secondary workspace-trigger" aria-labelledby={labelId + ' ' + valueId}>
          <span id={valueId} title={active.name}>{active.name}</span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal container={menuContainer}>
          <DropdownMenu.Content className="workspace-menu" align="start" sideOffset={5} collisionPadding={10}>
            <DropdownMenu.RadioGroup value={active.id} onValueChange={select}>
              {workspaces.map(workspace => <DropdownMenu.RadioItem className="workspace-menu-item" key={workspace.id} value={workspace.id}>
                <span>{workspace.name}</span>
                <DropdownMenu.ItemIndicator><Check size={16} aria-hidden="true" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>)}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <button type="button" className="icon-button workspace-action" aria-label="New workspace" onClick={() => open(false)}><Plus size={18} /></button>
      <button type="button" className="text-button workspace-action" aria-label="Edit workspace" onClick={() => open(true)}>Edit</button>
    </div>
    <dialog ref={dialog} aria-labelledby="workspace-heading" onCancel={event => { if (busy) event.preventDefault() }}>
      {confirmDelete ? <div className="workspace-delete">
        <h2 id="workspace-heading">Delete {active.name}?</h2>
        <p>This permanently deletes this workspace and its subjects, tasks, events, materials, quizzes, flashcards, and local notes. You can export notes from the Account panel before deleting. Signed-in study records sync to your other devices.</p>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button secondary" autoFocus disabled={busy} onClick={() => {
            setConfirmDelete(false)
            setError('')
          }}>Keep workspace</button>
          <button type="button" className="button danger workspace-delete-button" disabled={busy} onClick={() => void remove()}>
            {busy ? 'Deleting…' : 'Delete workspace'}
          </button>
        </div>
      </div> : <form onSubmit={save}>
        <h2 id="workspace-heading">{editing ? 'Edit workspace' : 'New workspace'}</h2>
        <label>Name<input autoFocus required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
        <label>Category (optional)<input maxLength={80} value={category} onChange={event => setCategory(event.target.value)} placeholder="Exam preparation, interview, or your own category" /></label>
        {error && <p role="alert" className="error">{error}</p>}
        {editing && (workspaces.length > 1
          ? <button type="button" className="danger" disabled={busy} onClick={() => {
            setError('')
            setConfirmDelete(true)
          }}>Delete workspace</button>
          : <p className="muted">Create another workspace to delete this one.</p>)}
        <div className="form-actions">
          <button type="button" className="text-button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="button primary" disabled={busy}>Save workspace</button>
        </div>
      </form>}
    </dialog>
  </div>
}
