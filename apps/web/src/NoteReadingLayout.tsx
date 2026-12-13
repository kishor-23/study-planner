import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, List } from 'lucide-react'

const wideLayout = '(min-width: 1100px)'

export default function NoteReadingLayout({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(() => matchMedia(wideLayout).matches)
  const [headings, setHeadings] = useState<HTMLHeadingElement[]>([])
  const [active, setActive] = useState<HTMLHeadingElement>()

  useEffect(() => {
    const media = matchMedia(wideLayout)
    const change = () => setOpen(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    const elements = Array.from(content.current?.querySelectorAll<HTMLHeadingElement>('h1,h2,h3,h4,h5,h6') ?? [])
      .filter(heading => heading.textContent?.trim())
    elements.forEach(heading => { heading.tabIndex = -1 })
    setHeadings(elements)
    if (!elements.length) return

    let frame = 0
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        setActive(elements.filter(heading => heading.getBoundingClientRect().top <= 110).at(-1) ?? elements[0])
      })
    }
    update()
    window.addEventListener('scroll', update, { capture: true, passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [children, open])

  function jump(heading: HTMLHeadingElement) {
    if (!matchMedia(wideLayout).matches) setOpen(false)
    requestAnimationFrame(() => {
      heading.scrollIntoView({ block: 'start' })
      heading.focus({ preventScroll: true })
      setActive(heading)
    })
  }

  const highestLevel = headings.length ? Math.min(...headings.map(heading => Number(heading.tagName.slice(1)))) : 1

  return <div className="note-reader-layout" data-outline={Boolean(headings.length && open)}>
    {!!headings.length && <nav className="note-outline" aria-label="Document outline">
      <button type="button" className="text-button note-outline-toggle" aria-controls={listId} aria-expanded={open}
        onClick={() => setOpen(!open)}><List size={17} aria-hidden="true" /> Outline <ChevronDown size={15} aria-hidden="true" /></button>
      <ul id={listId} hidden={!open}>
        {headings.map((heading, index) => <li key={index}>
          <button type="button" aria-current={active === heading ? 'location' : undefined}
            style={{ paddingInlineStart: 10 + Math.min(3, Number(heading.tagName.slice(1)) - highestLevel) * 11 }}
            onClick={() => jump(heading)}>{heading.textContent}</button>
        </li>)}
      </ul>
    </nav>}
    <div className="note-markdown" ref={content}>{children}</div>
  </div>
}
