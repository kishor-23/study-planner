import FeatureBanner from './components/FeatureBanner'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowLeft, Bold, BookOpen, Code, Download, Heading2, Italic, Link2, List, ListChecks, Scan, Maximize2, Minimize2, Network, Pin, Plus, Search } from 'lucide-react'
import { shortDate, type Material, type Note, type Subject, type Task } from './data'
import { downloadText, noteMarkdown, noteTargets } from './noteFormat'
import NoteGraph from './NoteGraph'
import NoteReadingLayout from './NoteReadingLayout'
import { connectNotesDrive, driveClientId, syncNotesDrive } from './noteDrive'
import { useStudyDb } from './StudyStorage'

const noteTitle = (note: Note) => note.title.trim() || 'Untitled note'
const markdownPlugins = [remarkGfm]

const paperWidth = 794

function NotePrintLayout({ children, title }: { children: ReactNode; title: string }) {
  const pane = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const [scale, setScale] = useState(1)
  const [actualSize, setActualSize] = useState(false)

  useEffect(() => {
    const element = pane.current
    if (!element) return
    const fit = () => setScale(Math.min(1, Math.max(1, element.clientWidth - 24) / paperWidth))
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    fit()
    return () => observer.disconnect()
  }, [])

  async function savePdf() {
    if (!paper.current || exporting) return
    const element = paper.current
    setExporting(true)
    setExportError(false)
    try {
      const { downloadNotePdf } = await import('./notePdf')
      await downloadNotePdf(element, title, paperWidth)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  return <div className="note-print-layout">
    <div className="note-print-tools" role="group" aria-label="Print layout controls">
      <button type="button" className="text-button" aria-pressed={!actualSize}
        onClick={() => setActualSize(false)}>Fit width</button>
      <button type="button" className="text-button" aria-pressed={actualSize}
        onClick={() => setActualSize(true)}>Actual size</button>
      <button type="button" className="button primary" disabled={exporting} onClick={() => void savePdf()}>
        <Download size={16} aria-hidden="true" /> {exporting ? 'Preparing PDF…' : 'Download PDF'}
      </button>
    </div>
    {exportError && <p role="alert" className="error">Could not download this note as a PDF. Try again.</p>}
    <div className="note-print-pane" ref={pane} role="region" aria-label="Document page" tabIndex={0}>
      <div className="note-print-paper" ref={paper} style={{ width: paperWidth, zoom: actualSize ? 1 : scale }}>
        <h2>{title}</h2>
        <div className="note-markdown">{children}</div>
      </div>
    </div>
  </div>
}

function NoteEditor({ note, notes, subjects, tasks, materials, open, openTask, close, expanded, toggleExpand, showGraph }: {
  note: Note
  notes: Note[]
  subjects: Subject[]
  tasks: Task[]
  materials: Material[]
  open: (id: string) => void
  openTask: (task: Task) => void
  close: () => void
  expanded: boolean
  toggleExpand: () => void
  showGraph: () => void
}) {
  const db = useStudyDb()
  const [draft, setDraft] = useState(note)
  const [preview, setPreview] = useState(false)
  const [printLayout, setPrintLayout] = useState(false)
  const [picker, setPicker] = useState(false)
  const [connections, setConnections] = useState(false)
  const [linkSearch, setLinkSearch] = useState('')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const editVersion = useRef(0)
  const [focused, setFocused] = useState(false)
  const article = useRef<HTMLElement>(null)
  const nativeFullscreen = useRef(false)

  useEffect(() => {
    if (!focused) return
    const element = article.current
    function onFullscreenChange() {
      if (document.fullscreenElement === element) nativeFullscreen.current = true
      else if (nativeFullscreen.current) {
        nativeFullscreen.current = false
        setFocused(false)
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.fullscreenElement) {
        event.preventDefault()
        setFocused(false)
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('keydown', onKey)
    onFullscreenChange()
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('keydown', onKey)
      nativeFullscreen.current = false
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {})
    }
  }, [focused])

  function toggleFocus() {
    if (focused) {
      setFocused(false)
      return
    }
    setFocused(true)
    // The viewport layout also works when the browser declines native fullscreen.
    void article.current?.requestFullscreen?.().catch(() => {})
  }

  const tagInput = useRef<HTMLInputElement>(null)
  const textArea = useRef<HTMLTextAreaElement>(null)

  function save(changes: Partial<Note>) {
    const updatedAt = new Date().toISOString()
    const version = ++editVersion.current
    setDraft(current => ({ ...current, ...changes, updatedAt }))
    setSaveStatus('saving')
    void db.notes.update(note.id, { ...changes, updatedAt }).then(result => {
      if (version === editVersion.current) setSaveStatus(result ? 'saved' : 'error')
    }).catch(() => {
      if (version === editVersion.current) setSaveStatus('error')
    })
  }

  function format(prefix: string, suffix = '') {
    const input = textArea.current
    if (!input) return
    const from = input.selectionStart
    const to = input.selectionEnd
    const selected = draft.body.slice(from, to)
    save({ body: draft.body.slice(0, from) + prefix + selected + suffix + draft.body.slice(to) })
    requestAnimationFrame(() => { input.focus(); input.setSelectionRange(from + prefix.length, to + prefix.length) })
  }

  function insertNoteLink(target: Note) {
    const input = textArea.current
    const end = input?.selectionEnd ?? draft.body.length
    const from = input?.selectionStart ?? end
    const prefix = draft.body.slice(0, from).replace(/\[\[$/, '')
    const label = noteTitle(target).replace(/[\[\]\\]/g, '')
    save({ body: prefix + '[' + label + '](#note-' + target.id + ')' + draft.body.slice(end) })
    setPicker(false)
    setPreview(false)
  }

  function addTag() {
    const tag = tagInput.current?.value.trim().slice(0, 32)
    if (!tag || draft.tags.some(known => known.toLowerCase() === tag.toLowerCase())) return
    save({ tags: [...draft.tags, tag] })
    if (tagInput.current) tagInput.current.value = ''
  }

  async function remove() {
    setDeleting(true)
    try { await db.notes.delete(note.id); close() }
    catch { setSaveStatus('error'); setDeleting(false) }
  }

  const outline = draft.body.split('\n').flatMap((line, index) => {
    const match = /^(#{1,6})\s+(.+)$/.exec(line)
    return match ? [{ title: match[2], line: index }] : []
  })
  const backlinks = notes.filter(other => other.id !== note.id && noteTargets(other.body).includes(note.id))
  const linkedTasks = tasks.filter(task => draft.taskIds?.includes(task.id))
  const linkedMaterials = materials.filter(item => draft.materialIds?.includes(item.id))
  const linkOptions = notes.filter(other => other.id !== note.id && noteTitle(other).toLowerCase().includes(linkSearch.toLowerCase()))
  const focusLabel = focused ? 'Exit focus' : 'Focus view'

  const header = <div className="note-editor-header">
    {!focused && <div className="note-editor-navigation">
      <button className="text-button" onClick={close}><ArrowLeft size={16} /> Notes</button>
      <button type="button" className="icon-button" aria-label="Open workspace graph" title="Open workspace graph"
        onClick={showGraph}><Network size={18} aria-hidden="true" /></button>
    </div>}
    <div className="note-editor-actions">
      <div className="note-view-switch" role="group" aria-label="Note mode">
        <button type="button" aria-pressed={preview && !printLayout} onClick={() => {
          setPreview(true)
          setPrintLayout(false)
          setPicker(false)
          setConfirm(false)
        }}>View</button>
        <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Edit</button>
      </div>
      {preview && <button type="button" className="button secondary note-print-toggle" aria-pressed={printLayout}
        onClick={() => setPrintLayout(value => !value)}>Print layout</button>}
      {!focused && <button type="button" className="button secondary note-expand" onClick={toggleExpand}>
        {expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        {expanded ? 'Restore layout' : 'Expand note'}
      </button>}
      <button type="button" className="button secondary note-focus-toggle" onClick={toggleFocus}
        aria-label={focusLabel} title={focusLabel}>
        {focused ? <Minimize2 size={16} aria-hidden="true" /> : <Scan size={16} aria-hidden="true" />}
        <span>{focusLabel}</span>
      </button>
    </div>
  </div>

  const markdown = <Markdown remarkPlugins={markdownPlugins} skipHtml components={{
    table: ({ children }) => (
      <div className="note-table-scroll" role="region" aria-label="Note table" tabIndex={0}><table>{children}</table></div>
    ),
    img: ({ alt }) => <span>{alt || 'Image'}</span>,
    a: ({ href, children }) => {
      if (href?.startsWith('#note-')) {
        const target = notes.find(other => other.id === href.slice(6))
        return target
          ? <button className="note-inline-link" onClick={() => open(target.id)}>{noteTitle(target)}</button>
          : <span className="muted">{children} (unavailable)</span>
      }
      return href ? <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>
    },
  }}>{draft.body || 'This note is empty.'}</Markdown>

  if (preview) return <article ref={article} className="panel note-editor note-reader" data-focus={focused} data-print-layout={printLayout}>
    {header}
    {!printLayout && <header className="note-reader-title">
      <h2>{noteTitle(draft)}</h2>
      <p className="muted">{subjects.find(subject => subject.id === draft.subjectId)?.name ?? 'General'} · {shortDate(draft.updatedAt)}</p>
      {!!draft.tags.length && <ul className="note-tags">{draft.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
    </header>}
    {printLayout
      ? <NotePrintLayout title={noteTitle(draft)}>{markdown}</NotePrintLayout>
      : <NoteReadingLayout>{markdown}</NoteReadingLayout>}
  </article>

  return <article ref={article} className="panel note-editor" data-focus={focused}>
    {header}
    <div className="note-tools note-save-row">
      <span className="muted" role="status">{saveStatus === 'saved' ? 'Saved on this device' : saveStatus === 'saving' ? 'Saving…' : 'Could not save changes'}</span>
      {saveStatus === 'error' && <button className="text-button" onClick={() => save(draft)}>Retry save</button>}
      <button className="icon-button" aria-label="Pin note" aria-pressed={draft.pinned} onClick={() => save({ pinned: !draft.pinned })}><Pin size={18} /></button>
    </div>
    <label className="note-title-label">Title
      <input className="note-title" value={draft.title} maxLength={120} placeholder="Untitled note"
        onChange={event => save({ title: event.target.value })} />
    </label>
    <div className="note-metadata">
      <label>Topic<select value={draft.subjectId} onChange={event => save({ subjectId: event.target.value })}>
        <option value="">No topic</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
      </select></label>
      <div className="note-tools">
        <input ref={tagInput} aria-label="New tag" placeholder="New tag" maxLength={32}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addTag() } }} />
        <button className="text-button" onClick={addTag}>Add tag</button>
      </div>
    </div>
    {!!draft.tags.length && <div className="note-tags">{draft.tags.map(tag => <button key={tag} className="secondary"
      aria-label={'Remove tag ' + tag} onClick={() => save({ tags: draft.tags.filter(item => item !== tag) })}>{tag} ×</button>)}</div>}
    <div className="note-tools note-format" role="group" aria-label="Note formatting">
      {([
        ['Bold', Bold, '**', '**'],
        ['Italic', Italic, '*', '*'],
        ['Heading', Heading2, '## ', ''],
        ['Bulleted list', List, '- ', ''],
        ['Checklist', ListChecks, '- [ ] ', ''],
        ['Inline code', Code, '`', '`'],
      ] as const).map(([label, Icon, prefix, suffix]) => <button key={label} type="button"
        className="text-button" aria-label={label} data-tooltip={label} onClick={() => format(prefix, suffix)}>
        <Icon size={19} aria-hidden="true" />
      </button>)}
      <button type="button" className="text-button" aria-label="Link note" data-tooltip="Link note"
        aria-expanded={picker} onClick={() => { setPicker(!picker); setLinkSearch('') }}>
        <Link2 size={19} aria-hidden="true" />
      </button>
    </div>
    {picker && <section className="note-link-picker" aria-label="Choose a linked note">
      <input autoFocus aria-label="Find a note to link" placeholder="Find a note to link" value={linkSearch} onChange={event => setLinkSearch(event.target.value)} />
      {linkOptions.length ? <ul className="item-list">{linkOptions.map(target => <li key={target.id}>
        <button className="item-main" onClick={() => insertNoteLink(target)}>{noteTitle(target)}</button>
      </li>)}</ul> : <p className="empty">No matching notes.</p>}
    </section>}
    <textarea ref={textArea} className="note-body" aria-label="Note body" rows={13} maxLength={200_000} value={draft.body}
      placeholder="Write a thought, checklist, or study guide…"
      onChange={event => {
        const body = event.target.value
        save({ body })
        if (body.slice(0, event.target.selectionStart).endsWith('[[')) {
          setLinkSearch('')
          setPicker(true)
        }
      }} />
    <div className="note-tools">
      <button className="text-button" aria-expanded={connections} onClick={() => setConnections(!connections)}>Outline & links</button>
      <button className="text-button" onClick={() => downloadText(noteTitle(draft).replace(/[^\p{L}\p{N} _-]/gu, '') + '.md', noteMarkdown(draft), 'text/markdown;charset=utf-8')}>
        <Download size={16} /> Export Markdown
      </button>
      <button className="danger" onClick={() => setConfirm(true)}>Delete note</button>
    </div>
    {confirm && <div className="notice note-delete-confirm" role="group" aria-label="Confirm note deletion">
      <span>Delete this note from this device?</span>
      <button className="text-button" disabled={deleting} onClick={() => setConfirm(false)}>Keep note</button>
      <button className="danger" disabled={deleting} onClick={() => void remove()}>Confirm delete</button>
    </div>}
    {connections && <div className="note-inspector">
      <section><h3>Outline</h3>
        {outline.length ? outline.map(heading => <button key={heading.line} className="text-button" onClick={() => {
          setPreview(false)
          requestAnimationFrame(() => {
            const input = textArea.current
            const offset = draft.body.split('\n').slice(0, heading.line).reduce((sum, line) => sum + line.length + 1, 0)
            input?.focus()
            input?.setSelectionRange(offset, offset + heading.title.length + 3)
          })
        }}>{heading.title}</button>) : <p className="muted">Add headings to build an outline.</p>}
      </section>
      <section><h3>Backlinks</h3>
        {backlinks.length ? backlinks.map(other => <button key={other.id} className="text-button" onClick={() => open(other.id)}>{noteTitle(other)}</button>)
          : <p className="muted">No other notes link here yet.</p>}
      </section>
      <section><h3>Study links</h3>
        <label>Link a task<select value="" onChange={event => {
          if (event.target.value) save({ taskIds: [...new Set([...(draft.taskIds ?? []), event.target.value])] })
        }}><option value="">Choose a task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        {linkedTasks.map(task => <div className="note-tools" key={task.id}>
          <button className="text-button" onClick={() => openTask(task)}>{task.title}</button>
          <button className="text-button" aria-label={'Unlink task ' + task.title} onClick={() => save({ taskIds: draft.taskIds?.filter(id => id !== task.id) })}>×</button>
        </div>)}
        <label>Link a material<select value="" onChange={event => {
          if (event.target.value) save({ materialIds: [...new Set([...(draft.materialIds ?? []), event.target.value])] })
        }}><option value="">Choose a material</option>{materials.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        {linkedMaterials.map(item => <div className="note-tools" key={item.id}>
          <a className="text-button" href={'#materials/' + encodeURIComponent(item.id)}>{item.title}</a>
          <button className="text-button" aria-label={'Unlink material ' + item.title} onClick={() => save({ materialIds: draft.materialIds?.filter(id => id !== item.id) })}>×</button>
        </div>)}
      </section>
    </div>}
  </article>
}

export default function Notes({ workspaceId, subjects, tasks, openTask }: {
  workspaceId: string; subjects: Subject[]; tasks: Task[]; openTask: (task: Task) => void
}) {
  const db = useStudyDb()
  const notes = useLiveQuery(() => db.notes.where('workspaceId').equals(workspaceId).toArray(), [db, workspaceId], [])
  const materials = useLiveQuery(() => db.materials.where('workspaceId').equals(workspaceId).toArray(), [db, workspaceId], [])
  const [activeId, setActiveId] = useState<string>()
  const [graph, setGraph] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [tag, setTag] = useState('')
  const [notice, setNotice] = useState('')
  const [creating, setCreating] = useState(false)
  const [driveBusy, setDriveBusy] = useState(false)
  const [driveConnected, setDriveConnected] = useState(false)
  const [driveStatus, setDriveStatus] = useState('')
  const driveToken = useRef<string>(undefined)
  const driveRequest = useRef<AbortController>(undefined)

  useEffect(() => () => driveRequest.current?.abort(), [])

  async function syncDrive() {
    if (driveBusy) return
    const request = new AbortController()
    driveRequest.current = request
    setDriveBusy(true)
    setDriveStatus('Connecting to Google Drive…')
    try {
      driveToken.current ??= await connectNotesDrive()
      request.signal.throwIfAborted()
      setDriveConnected(true)
      setActiveId(undefined)
      setDriveStatus('Syncing notes with Google Drive…')
      const conflicts = await syncNotesDrive(db, workspaceId, driveToken.current, request.signal)
      setDriveStatus(conflicts ? 'Edits diverged. Review the Drive copies in your note list.' : 'Drive sync complete.')
    } catch (error) {
      driveToken.current = undefined
      setDriveConnected(false)
      if (!request.signal.aborted) setDriveStatus(error instanceof Error ? error.message : 'Drive sync could not finish.')
    } finally {
      if (!request.signal.aborted) setDriveBusy(false)
    }
  }
  const active = notes.find(note => note.id === activeId)
  const tags = [...new Set(notes.flatMap(note => note.tags))].sort()
  const matching = notes.filter(note => (!subject || note.subjectId === subject) && (!tag || note.tags.includes(tag)) &&
    (note.title + ' ' + note.body + ' ' + note.tags.join(' ')).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))

  function open(id: string) {
    setActiveId(id)
    setGraph(false)
  }

  async function create() {
    if (creating) return
    setCreating(true)
    setNotice('')
    const timestamp = new Date().toISOString()
    const note: Note = { id: crypto.randomUUID(), workspaceId, subjectId: subject, title: '', body: '',
      tags: tag ? [tag] : [], pinned: false, createdAt: timestamp, updatedAt: timestamp }
    try {
      await db.transaction('rw', db.workspaces, db.notes, async () => {
        if (!await db.workspaces.get(workspaceId)) throw new Error('Workspace no longer exists')
        await db.notes.add(note)
      })
      open(note.id)
    } catch { setNotice('Could not create a note. Try again.') }
    finally { setCreating(false) }
  }

  return <section className="notes-page" data-editing={Boolean(active && !graph)}>
    <div className="page-heading">
      <FeatureBanner feature="notes"><h1>Notes</h1><p>Write, organize, and connect what you learn.</p></FeatureBanner>
      <div className="note-tools notes-heading-actions">
        {driveClientId && <button className="button secondary" disabled={driveBusy} onClick={() => void syncDrive()}>
          {driveConnected ? 'Sync Drive' : 'Connect Drive'}
        </button>}
        <button className="button secondary" aria-pressed={graph} onClick={() => setGraph(!graph)}><Network size={18} /> {graph ? 'Notes list' : 'Graph'}</button>
        <button className="button primary" data-tour-target="notes" disabled={creating} onClick={() => void create()}><Plus size={18} /> New note</button>
      </div>
    </div>
    {driveStatus && <p className="notice" role="status">{driveStatus}</p>}
    {notice && <p className="notice" role="alert">{notice}</p>}
    <div className="notes-layout" data-graph={graph} data-expanded={Boolean(active && !graph && expanded)}>
      <aside className="notes-list" aria-label="Notes list">
        <div className="note-filters">
          <label className="search"><Search size={17} aria-hidden="true" />
            <input aria-label="Search notes" placeholder="Search notes" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <select aria-label="Filter notes by topic" value={subject} onChange={event => setSubject(event.target.value)}>
            <option value="">All topics</option>{subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <select aria-label="Filter notes by tag" value={tag} onChange={event => setTag(event.target.value)}>
            <option value="">All tags</option>{tags.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        {matching.length ? <ul className="note-card-list">{matching.map(note => <li key={note.id}>
          <button className="note-card" aria-current={activeId === note.id || undefined} onClick={() => open(note.id)}>
            <span className="note-card-subject">{subjects.find(item => item.id === note.subjectId)?.name ?? 'General'}{note.pinned && <Pin size={14} aria-label="Pinned" />}</span>
            <strong>{noteTitle(note)}</strong>
            {note.body && <span className="note-excerpt">{note.body}</span>}
            <small>{shortDate(note.updatedAt)}</small>
          </button>
        </li>)}</ul> : <p className="empty">{notes.length ? 'No matching notes.' : 'Create your first note.'}</p>}
      </aside>
      {graph ? <NoteGraph notes={notes} subjects={subjects} selected={activeId} open={open} />
        : active ? <NoteEditor key={active.id} note={active} notes={notes} subjects={subjects} tasks={tasks} materials={materials}
          open={open} openTask={openTask} expanded={expanded} toggleExpand={() => setExpanded(value => !value)} showGraph={() => setGraph(true)}
          close={() => { setActiveId(undefined); setExpanded(false) }} />
        : <div className="panel note-placeholder"><BookOpen size={29} aria-hidden="true" />
          <h2>{notes.length ? 'Open a note' : 'Your study notebook'}</h2>
          <p className="muted">{notes.length ? 'Choose a note from the list.' : 'Collect ideas, study checklists, and linked concepts.'}</p>
        </div>}
    </div>
  </section>
}
