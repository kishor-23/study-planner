import FeatureBanner from './components/FeatureBanner'
import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Download, ExternalLink, FileText, Link2, Play, Plus, Search } from 'lucide-react'
import { write, shortDate, type Material, type Subject } from './data'
import { useStudyDb } from './StudyStorage'
import { materialUrl } from '../shared/sync'

function youtubeVideoId(url: string) {
  const { hostname, pathname, searchParams } = new URL(url)
  const [, route, slug] = pathname.split('/')
  let id: string | null | undefined
  if (hostname === 'youtu.be') id = route
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(hostname)) {
    if (route === 'watch') id = searchParams.get('v')
    else if (['shorts', 'live', 'embed'].includes(route)) id = slug
  }
  return id && /^[\w-]{11}$/.test(id) ? id : undefined
}

function drivePreviewUrl(url: URL) {
  if (url.hostname !== 'drive.google.com') return
  const id = /^\/file\/d\/([\w-]+)(?:\/|$)/.exec(url.pathname)?.[1] ??
    (url.pathname === '/open' ? url.searchParams.get('id') : null)
  if (!id || !/^[\w-]+$/.test(id)) return
  const preview = new URL('https://drive.google.com/file/d/' + id + '/preview')
  const resourceKey = url.searchParams.get('resourcekey')
  if (resourceKey) preview.searchParams.set('resourcekey', resourceKey)
  return preview.href
}

function MaterialLink({ url, title }: { url: string; title: string }) {
  const [showPreview, setShowPreview] = useState(false)
  const source = new URL(url)
  const video = youtubeVideoId(url)
  const drive = drivePreviewUrl(source)
  const preview = video ? 'https://www.youtube-nocookie.com/embed/' + video + '?autoplay=1&playsinline=1' : drive

  return <>
    {preview && <div className="material-player">
      {showPreview ? <iframe src={preview}
        title={title + (video ? ' YouTube player' : ' Google Drive preview')} referrerPolicy="strict-origin-when-cross-origin"
        allow={video ? 'autoplay; encrypted-media; picture-in-picture; fullscreen' : undefined} allowFullScreen />
        : <button type="button" onClick={() => setShowPreview(true)} aria-label={(video ? 'Play ' : 'Preview ') + title}>
          {video && <img className="material-thumbnail" src={'https://i.ytimg.com/vi/' + video + '/mqdefault.jpg'}
            alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
            onError={event => { event.currentTarget.hidden = true }} />}
          <span data-provider={video ? 'youtube' : 'drive'}>
            {video ? <Play size={24} fill="currentColor" aria-hidden="true" /> : <FileText size={23} aria-hidden="true" />}
          </span>
          <span className="material-player-label">{video ? 'Play on YouTube' : 'Preview Drive file'}</span>
        </button>}
    </div>}
    <a className="text-button material-link" href={url} title={url} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={16} aria-hidden="true" /><span>{video ? 'Open in YouTube' : drive ? 'Open in Drive' : source.hostname}</span>
    </a>
  </>
}

export default function Materials({ workspaceId, subjects, addSubject }: { workspaceId: string; subjects: Subject[]; addSubject: () => void }) {
  const db = useStudyDb()
  const materials = useLiveQuery(() => db.materials.where('workspaceId').equals(workspaceId).toArray(), [db, workspaceId])
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [editing, setEditing] = useState<Material>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [requested, setRequested] = useState(() => location.hash)

  useEffect(() => {
    const update = () => setRequested(location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    if (!materials || !requested.startsWith('#materials/')) return
    const item = materials.find(material => '#materials/' + encodeURIComponent(material.id) === requested)
    if (item) {
      setEditing(item)
      setNotice('')
      setConfirm(false)
    }
    history.replaceState(history.state, '', '#materials')
    setRequested('#materials')
  }, [materials, requested])
  const matching = materials?.filter(material =>
    (!subjectFilter || material.subjectId === subjectFilter) &&
    (material.title + ' ' + material.text + ' ' + (material.url ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  function open(item?: Material) {
    setNotice('')
    setConfirm(false)
    setEditing(item ?? { id: crypto.randomUUID(), workspaceId, title: '', text: '', subjectId: '', updatedAt: '' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || busy) return
    const title = editing.title.trim()
    const url = editing.url?.trim() || undefined
    if ((!url && !editing.text.trim() && !editing.file) || (url && !materialUrl.safeParse(url).success)) {
      setNotice('Enter a valid YouTube, website, or Google Drive link starting with https:// or http://.')
      return
    }
    if (!title) {
      setNotice('Enter a title.')
      return
    }
    setBusy(true)
    try {
      await write(db, ['materials'], () => db.materials.put({ ...editing, title, url, updatedAt: new Date().toISOString() }))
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
    <div className="page-heading"><FeatureBanner feature="materials"><h1>Study materials</h1><p>Bookmark YouTube videos, websites, and Google Drive PDFs by topic.</p></FeatureBanner></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {editing ? <form className="panel study-form" onSubmit={save}>
      <div className="section-title"><h2>{editing.updatedAt ? 'Edit material' : 'New material'}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={() => { setEditing(undefined); setNotice('') }}>Back to materials</button>
      </div>
      <fieldset disabled={busy}>
        <label>Title<input required maxLength={120} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} /></label>
        <label>Topic<select value={editing.subjectId} onChange={event => setEditing({ ...editing, subjectId: event.target.value })}>
          <option value="">No topic</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select></label>
        <button type="button" className="text-button" onClick={addSubject}><Plus size={16} /> Topic</button>
        <label>Resource link<input type="url" inputMode="url" maxLength={2048} placeholder="https://"
          required={!editing.file && !editing.text.trim()}
          value={editing.url ?? ''} onChange={event => setEditing({ ...editing, url: event.target.value })} /></label>
        <p className="muted">For a PDF, paste its Google Drive share link. Drive controls who can open it.</p>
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
        </div>}
        {editing.text && <label>Previously saved text<textarea rows={10} value={editing.text} readOnly /></label>}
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
        <select aria-label="Filter materials by topic" value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}>
          <option value="">All topics</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
        <button className="button primary" data-tour-target="materials" onClick={() => open()}><Plus size={18} /> New material</button>
      </div>
      {matching?.length ? <div className="study-grid">{matching.map(material => {
        const url = materialUrl.safeParse(material.url)
        return <article className="panel study-card" key={material.id}>
          <div className="card-icon">{url.success ? <Link2 size={21} /> : <FileText size={21} />}</div>
          <h2><button className="item-main" onClick={() => open(material)}>{material.title}</button></h2>
          <p className="muted">{subjects.find(subject => subject.id === material.subjectId)?.name ?? 'No topic'} · {shortDate(material.updatedAt)}</p>
          {(material.text || material.file) && <p className="material-excerpt">{material.text || material.file?.name}</p>}
          {url.success && <MaterialLink key={url.data} url={url.data} title={material.title} />}
        </article>
      })}</div> : <div className="panel study-empty"><BookOpen size={28} /><h2>{materials?.length ? 'No matching materials' : 'No materials yet'}</h2>
        <p>{materials?.length ? 'Try a different search or subject.' : 'Add a YouTube, website, or Google Drive link.'}</p></div>}
    </>}
  </>
}
