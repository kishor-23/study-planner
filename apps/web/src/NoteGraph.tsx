import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { FileText, Maximize2, Minus, Plus, X } from 'lucide-react'
import type { Note, Subject } from './data'
import { noteTargets } from './noteFormat'

const title = (note: Note) => note.title.trim() || 'Untitled note'
const formatCount = (count: number, noun: string) => count + ' ' + noun + (count === 1 ? '' : 's')

function connections(notes: Note[]) {
  const neighbors = new Map(notes.map(note => [note.id, new Set<string>()]))
  const links: { from: string; to: string }[] = []
  for (const note of notes) {
    const adjacent = neighbors.get(note.id)!
    for (const target of noteTargets(note.body)) {
      if (target === note.id || !neighbors.has(target) || adjacent.has(target)) continue
      adjacent.add(target)
      neighbors.get(target)!.add(note.id)
      links.push({ from: note.id, to: target })
    }
  }
  return { neighbors, links }
}

function bubbleLayout(ids: string[], neighbors: Map<string, Set<string>>, viewport: { width: number; height: number }) {
  const ordered = [...ids].sort((a, b) => neighbors.get(b)!.size - neighbors.get(a)!.size)
  const remaining = new Set(ordered)
  const groups: string[][] = []
  for (const root of ordered) {
    if (!remaining.delete(root)) continue
    const group = [root]
    for (const id of group) {
      for (const neighbor of neighbors.get(id)!) {
        if (remaining.delete(neighbor)) group.push(neighbor)
      }
    }
    groups.push(group)
  }

  const step = viewport.width < 480 ? 72 : 100
  const clusters = groups.map(group => {
    const rings = Math.ceil((Math.sqrt(1 + 4 * (group.length - 1) / 3) - 1) / 2)
    const radius = rings * step
    return { group, width: radius * 2 + 132, height: radius * 2 + 108 }
  })
  const width = Math.max(viewport.width, ...clusters.map(cluster => cluster.width))
  const rows: (typeof clusters)[] = []
  let rowWidth = 0
  for (const cluster of clusters) {
    if (!rows.length || rowWidth + cluster.width > width) {
      rows.push([])
      rowWidth = 0
    }
    rows[rows.length - 1].push(cluster)
    rowWidth += cluster.width
  }

  const rowHeights = rows.map(row => Math.max(...row.map(cluster => cluster.height)))
  const contentHeight = rowHeights.reduce((total, height) => total + height, 0)
  const height = Math.max(viewport.height, contentHeight)
  const points = new Map<string, { x: number; y: number }>()
  let top = (height - contentHeight) / 2
  rows.forEach((row, rowIndex) => {
    let left = (width - row.reduce((sum, cluster) => sum + cluster.width, 0)) / 2
    const y = top + rowHeights[rowIndex] / 2 - 8
    for (const { group, width: clusterWidth } of row) {
      const x = left + clusterWidth / 2
      points.set(group[0], { x, y })
      let index = 1
      for (let ring = 1; index < group.length; ring++) {
        const count = Math.min(ring * 6, group.length - index)
        for (let slot = 0; slot < count; slot++) {
          const angle = slot * 2 * Math.PI / count - Math.PI * (ring % 2 ? .72 : .42)
          points.set(group[index++], { x: x + Math.cos(angle) * step * ring, y: y + Math.sin(angle) * step * ring })
        }
      }
      left += clusterWidth
    }
    top += rowHeights[rowIndex]
  })
  return { points, width, height }
}

export default function NoteGraph({ notes, subjects, selected, open }: {
  notes: Note[]
  subjects: Subject[]
  selected?: string
  open: (id: string) => void
}) {
  const [local, setLocal] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [hovered, setHovered] = useState<string>()
  const [focused, setFocused] = useState<string>()
  const [viewport, setViewport] = useState({ width: 300, height: 360 })
  const scroll = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const pan = useRef<{ x: number; y: number; left: number; top: number }>(null)
  const zoomCenter = useRef<{ x: number; y: number }>(null)

  const byId = useMemo(() => new Map(notes.map(note => [note.id, note])), [notes])
  const { neighbors, links } = useMemo(() => connections(notes), [notes])
  const nearby = selected ? neighbors.get(selected) : undefined
  const matching = useMemo(() => local && selected && nearby ? [selected, ...nearby] : [...byId.keys()],
    [local, selected, nearby, byId])
  const layout = useMemo(() => bubbleLayout(matching, neighbors, viewport), [matching, neighbors, viewport])
  const visibleLinks = links.filter(({ from, to }) => layout.points.has(from) && layout.points.has(to))
  const active = hovered ?? focused
  const hasNotes = matching.length > 0

  useLayoutEffect(() => {
    if (fullscreen && dialog.current && !dialog.current.open) dialog.current.showModal()
    const element = scroll.current
    if (!element) return
    const update = () => setViewport({ width: element.clientWidth, height: element.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fullscreen, hasNotes])

  useLayoutEffect(() => {
    const element = scroll.current
    const center = zoomCenter.current
    if (!element || !center) return
    element.scrollLeft = center.x * element.scrollWidth - element.clientWidth / 2
    element.scrollTop = center.y * element.scrollHeight - element.clientHeight / 2
    zoomCenter.current = null
  }, [zoom])

  function changeZoom(value: number) {
    const next = Math.min(2.5, Math.max(1, value))
    const element = scroll.current
    if (element && next !== zoom) {
      zoomCenter.current = {
        x: (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth,
        y: (element.scrollTop + element.clientHeight / 2) / element.scrollHeight,
      }
    }
    setZoom(next)
  }

  function toggleFullscreen() {
    setHovered(undefined)
    setFocused(undefined)
    setFullscreen(!fullscreen)
    if (fullscreen) requestAnimationFrame(() => expand.current?.focus())
  }

  const content = <>
    <header className="note-graph-header">
      <div>
        <h2 id="note-graph-heading">Knowledge graph</h2>
        <p className="muted">{formatCount(matching.length, 'note')} · {formatCount(visibleLinks.length, 'connection')}</p>
      </div>
      <div className="note-tools">
        {nearby && <button type="button" className="button secondary note-graph-filter" aria-pressed={local}
          onClick={() => setLocal(!local)}>Nearby notes</button>}
        <button type="button" className="button secondary" ref={expand} autoFocus={fullscreen} onClick={toggleFullscreen}>
          {fullscreen ? <X size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
          {fullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>
    </header>
    {hasNotes ? <>
      <div className="note-graph-surface">
        <div className="note-graph-scroll" ref={scroll} role="region" aria-label="Graph canvas" tabIndex={0}
          onKeyDown={event => {
            if (event.key !== '+' && event.key !== '=' && event.key !== '-') return
            event.preventDefault()
            changeZoom(zoom + (event.key === '-' ? -.25 : .25))
          }}
          onPointerDown={event => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as HTMLElement).closest('button')) return
            const element = event.currentTarget
            if (element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight) return
            event.preventDefault()
            element.setPointerCapture(event.pointerId)
            pan.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
          }}
          onPointerMove={event => {
            if (!pan.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            event.currentTarget.scrollLeft = pan.current.left + pan.current.x - event.clientX
            event.currentTarget.scrollTop = pan.current.top + pan.current.y - event.clientY
          }}
          onLostPointerCapture={() => { pan.current = null }}>
          <div className="note-graph-canvas" style={{ width: layout.width * zoom, height: layout.height * zoom }}>
            <svg viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true">
              {visibleLinks.map(({ from, to }) => {
                const a = layout.points.get(from)!
                const b = layout.points.get(to)!
                const connected = active === from || active === to
                return <line key={from + '/' + to} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  data-lit={connected || undefined} data-dim={Boolean(active && !connected) || undefined} />
              })}
            </svg>
            {matching.map(id => {
              const note = byId.get(id)!
              const point = layout.points.get(id)!
              const adjacent = neighbors.get(id)!
              const topic = subjects.find(item => item.id === note.subjectId)
              const style = {
                left: point.x / layout.width * 100 + '%', top: point.y / layout.height * 100 + '%',
                '--bubble-size': Math.min(58, 30 + 7 * Math.sqrt(adjacent.size)) + 'px',
                '--bubble-color': topic?.color ?? 'var(--accent)',
              } as CSSProperties
              return <button key={id} type="button" className="note-node" style={style}
                data-dim={Boolean(active && active !== id && !adjacent.has(active)) || undefined}
                aria-current={selected === id || undefined} title={title(note)}
                onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(id) }}
                onPointerLeave={() => setHovered(undefined)} onFocus={() => setFocused(id)} onBlur={() => setFocused(undefined)}
                onClick={() => open(id)}>
                <span className="note-node-bubble"><FileText size={15} aria-hidden="true" /></span>
                <span className="note-node-label">{title(note)}</span>
              </button>
            })}
          </div>
        </div>
        <div className="note-graph-zoom" role="group" aria-label="Graph zoom">
          <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= 1}
            onClick={() => changeZoom(zoom - .25)}><Minus size={17} /></button>
          <button type="button" className="text-button" aria-label="Reset zoom" onClick={() => changeZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom >= 2.5}
            onClick={() => changeZoom(zoom + .25)}><Plus size={17} /></button>
        </div>
      </div>
      <details className="note-connections">
        <summary>Connections list</summary>
        <ul>{matching.map(id => {
          const connected = [...neighbors.get(id)!]
          return <li key={id}><button type="button" className="text-button" title={title(byId.get(id)!)}
            onClick={() => open(id)}>{title(byId.get(id)!)}</button>
            <span className="muted">{connected.length ? connected.map(target => title(byId.get(target)!)).join(', ') : 'No connections'}</span>
          </li>
        })}</ul>
      </details>
    </> : <p className="empty">Create a note to start your workspace graph.</p>}
  </>

  return fullscreen
    ? <dialog className="note-graph-fullscreen" ref={dialog} aria-labelledby="note-graph-heading"
      onCancel={event => { event.preventDefault(); toggleFullscreen() }}>
      <section className="note-graph">{content}</section>
    </dialog>
    : <section className="panel note-graph" aria-labelledby="note-graph-heading">{content}</section>
}
