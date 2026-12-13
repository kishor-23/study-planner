import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Note } from './data'
import { noteTargets } from './noteFormat'

export default function NoteGraph({ notes, selected, open }: { notes: Note[]; selected?: string; open: (id: string) => void }) {
  const [local, setLocal] = useState(Boolean(selected))
  const [zoom, setZoom] = useState(1)
  const eligible = new Set(notes.map(note => note.id))
  const links = notes.flatMap(note => noteTargets(note.body)
    .filter(target => eligible.has(target) && target !== note.id)
    .map(target => ({ from: note.id, to: target })))
  const neighbors = new Set([selected, ...links.flatMap(edge =>
    edge.from === selected ? [edge.to] : edge.to === selected ? [edge.from] : [],
  )])
  const matching = local && selected ? notes.filter(note => neighbors.has(note.id)) : notes
  const visible = matching.slice(0, 36)
  const width = Math.max(420, Math.min(880, visible.length * 34))
  const height = Math.max(310, Math.min(720, visible.length * 26))
  const points = visible.map((note, index) => {
    const angle = (index / visible.length) * Math.PI * 2 - Math.PI / 2
    const center = visible.length === 1 || (local && note.id === selected)
    return { note, x: width / 2 + (center ? 0 : Math.cos(angle) * (width / 2 - 77)),
      y: height / 2 + (center ? 0 : Math.sin(angle) * (height / 2 - 42)) }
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
    {!matching.length ? <p className="empty">No notes match the current filters.</p> : <>
      <p className="muted">{matching.length > visible.length ? 'Showing 36 of ' : ''}{matching.length} {matching.length === 1 ? 'note' : 'notes'} · {edges.length} visible {edges.length === 1 ? 'link' : 'links'}</p>
      <div className="note-graph-scroll">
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
