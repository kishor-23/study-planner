import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Download, FileText, Plus, Search } from 'lucide-react'
import { write, shortDate, type Material, type Subject } from './data'
import { useStudyDb } from './StudyStorage'
import { extractText } from './extract'

export default function Materials({ workspaceId, subjects, addSubject }: { workspaceId: string; subjects: Subject[]; addSubject: () => void }) {
  const db = useStudyDb()
  const materials = useLiveQuery(() => db.materials.where('workspaceId').equals(workspaceId).toArray())
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [editing, setEditing] = useState<Material>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const matching = materials?.filter(material =>
    (!subjectFilter || material.subjectId === subjectFilter) &&
    (material.title + ' ' + material.text).toLowerCase().includes(query.trim().toLowerCase()),
  ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  function open(item?: Material) {
    setNotice('')
    setConfirm(false)
    setEditing(item ?? { id: crypto.randomUUID(), workspaceId, title: '', text: '', subjectId: '', updatedAt: '' })
  }

  async function importFile(file: File) {
    if (!editing) return
    setNotice('')
    if (file.size > 20 * 1024 * 1024) return setNotice('Choose a file smaller than 20 MB.')
    setBusy(true)
    try {
      const extracted = (await extractText(file)).trim()
      setEditing({ ...editing, title: editing.title || file.name.replace(/\.[^.]+$/, ''), text: [editing.text.trimEnd(), extracted].filter(Boolean).join('\n\n'), file })
      if (!extracted) setNotice('No text was found. You can keep the original file and add notes manually.')
    } catch (error) {
      setNotice(error instanceof Error ? 'Could not import the file. ' + error.message : 'Could not import the file.')
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || busy) return
    const title = editing.title.trim()
    if (!title || (!editing.text.trim() && !editing.file)) {
      setNotice('Enter a title and add some notes or a file.')
      return
    }
    setBusy(true)
    try {
      await write(db, ['materials'], () => db.materials.put({ ...editing, title, updatedAt: new Date().toISOString() }))
      setEditing(undefined)
      setNotice('Material saved.')
    } catch {
      setNotice('Could not save this material. Check your available browser storage.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing) return
    setBusy(true)
    try {
      await write(db, ['materials', 'quizzes'], async () => {
        await db.materials.delete(editing.id)
        await db.quizzes.filter(quiz => quiz.materialId === editing.id).modify({ materialId: '' })
      })
      setEditing(undefined)
      setNotice('Material deleted.')
    } catch {
      setNotice('Could not delete this material.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="page-heading"><h1>Study materials</h1><p>Organize notes and study files by subject.</p></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {editing ? <form className="panel study-form" onSubmit={save}>
      <div className="section-title"><h2>{editing.updatedAt ? 'Edit material' : 'New material'}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={() => { setEditing(undefined); setNotice('') }}>Back to materials</button>
      </div>
      <fieldset disabled={busy}>
        <label>Title<input required maxLength={120} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} /></label>
        <label>Subject<select value={editing.subjectId} onChange={event => setEditing({ ...editing, subjectId: event.target.value })}>
          <option value="">No subject</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select></label>
        <button type="button" className="text-button" onClick={addSubject}><Plus size={16} /> Subject</button>
        <label>Import PDF, DOCX, TXT, or Markdown<input type="file" accept=".pdf,.docx,.txt,.md" onChange={event => {
          const file = event.target.files?.[0]
          if (file) void importFile(file)
          event.target.value = ''
        }} /></label>
        {editing.file && <div className="attachment">
          <span>{editing.file.name}</span><button type="button" className="text-button" onClick={() => {
            if (!editing.file) return
            const url = URL.createObjectURL(editing.file)
            const link = document.createElement('a')
            link.href = url
            link.download = editing.file.name
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}><Download size={16} /> Download original</button>
          <button type="button" className="text-button" onClick={() => setEditing({ ...editing, file: undefined })}>Remove file</button>
        </div>}
        <label>Notes<textarea rows={12} value={editing.text} onChange={event => setEditing({ ...editing, text: event.target.value })} /></label>
      </fieldset>
      <div className="form-actions">
        {editing.updatedAt && <button type="button" className="danger" disabled={busy} onClick={() => confirm ? void remove() : setConfirm(true)}>
          {confirm ? 'Confirm delete' : 'Delete material'}
        </button>}
        <button className="button primary" disabled={busy}>{busy ? 'Working…' : 'Save material'}</button>
      </div>
    </form> : <>
      <div className="study-toolbar">
        <label className="search"><Search size={17} /><input aria-label="Search materials" placeholder="Search materials" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Filter materials by subject" value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}>
          <option value="">All subjects</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
        <button className="button primary" onClick={() => open()}><Plus size={18} /> New material</button>
      </div>
      {matching?.length ? <div className="study-grid">{matching.map(material => <article className="panel study-card" key={material.id}>
        <div className="card-icon"><FileText size={21} /></div>
        <h2><button className="item-main" onClick={() => open(material)}>{material.title}</button></h2>
        <p className="muted">{subjects.find(subject => subject.id === material.subjectId)?.name ?? 'No subject'} · {shortDate(material.updatedAt)}</p>
        <p className="material-excerpt">{material.text || material.file?.name}</p>
      </article>)}</div> : <div className="panel study-empty"><BookOpen size={28} /><h2>{materials?.length ? 'No matching materials' : 'No materials yet'}</h2>
        <p>{materials?.length ? 'Try a different search or subject.' : 'Create a note or import a study file.'}</p></div>}
    </>}
  </>
}
