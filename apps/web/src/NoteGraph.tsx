import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Note } from './data'
import { noteTargets } from './noteFormat'

export default function NoteGraph({ notes, selected, open }: { notes: Note[]; selected?: string; open: (id: string) => void }) {
  const [local, setLocal] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(300)
  const hasNotes = notes.length > 0

  useEffect(() => {
    const element = scroll.current
    if (!element) return
    const update = () => setViewport(element.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasNotes])
  const [zoom, setZoom] = useState(1)
  const eligible = new Set(notes.map(note => note.id))
  const links = notes.flatMap(note => noteTargets(note.body)
    .filter(target => eligible.has(target) && target !== note.id)
    .map(target => ({ from: note.id, to: target })))
  const neighbors = new Set([selected, ...links.flatMap(edge =>
    edge.from === selected ? [edge.to] : edge.to === selected ? [edge.from] : [],
  )])
  const matching = local && selected ? notes.filter(note => neighbors.has(note.id)) : notes
  const width = Math.max(180, viewport)
  const columns = Math.min(matching.length || 1, Math.max(1, Math.floor(width / 155)))
  const rows = Math.ceil(matching.length / columns)
  const height = Math.max(230, rows * 84 + 36)
  const points = matching.map((note, index) => {
    const row = Math.floor(index / columns)
    const inRow = Math.min(columns, matching.length - row * columns)
    return {
      note,
      x: width / 2 + (index % columns - (inRow - 1) / 2) * (width / columns),
      y: (row + 0.5) / rows * height,
    }
  })
  const byId = new Map(points.map(point => [point.note.id, point]))
  const edges = links.flatMap(edge => {
    const from = byId.get(edge.from)
    const to = byId.get(edge.to)
    return from && to ? [{ from, to }] : []
  })

  return <section className="panel note-graph" aria-label="Knowledge graph">
    <div className="section-title"><h2>Knowledge graph</h2>
      <div className="note-tools">
        {selected && <button className="button secondary" aria-pressed={local} onClick={() => setLocal(!local)}>Nearby notes</button>}
        <button className="icon-button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .25))}><Minus size={18} /></button>
        <button className="icon-button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + .25))}><Plus size={18} /></button>
      </div>
    </div>
    {!matching.length ? <p className="empty">Create a note to start your workspace graph.</p> : <>
      <p className="muted">{matching.length} {matching.length === 1 ? 'note' : 'notes'} · {edges.length} visible {edges.length === 1 ? 'link' : 'links'}</p>
      <div className="note-graph-scroll" ref={scroll}>
        <div className="note-graph-canvas" style={{ width: width * zoom, height: height * zoom }}>
          <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {edges.map(({ from, to }) => <line key={from.note.id + '/' + to.note.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />)}
          </svg>
          {points.map(({ note, x, y }) => <button key={note.id} className="note-node"
            aria-current={selected === note.id || undefined} title={note.title || 'Untitled note'}
            style={{ left: x / width * 100 + '%', top: y / height * 100 + '%' }}
            onClick={() => open(note.id)}>{note.title || 'Untitled note'}</button>)}
        </div>
      </div>
      <details className="note-connections">
        <summary>Connections list</summary>
        <ul>{matching.map(note => {
          const linked = links.filter(edge => edge.from === note.id || edge.to === note.id)
          const connected = new Set(linked.map(edge => edge.from === note.id ? edge.to : edge.from))
          return <li key={note.id}><button className="text-button" onClick={() => open(note.id)}>{note.title || 'Untitled note'}</button>
            <span className="muted">{connected.size ? [...connected].map(id => notes.find(item => item.id === id)?.title || 'Untitled note').join(', ') : 'No connections'}</span></li>
        })}</ul>
      </details>
    </>}
  </section>
}
