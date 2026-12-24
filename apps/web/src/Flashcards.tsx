import FeatureBanner from './components/FeatureBanner'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Layers, Plus, RotateCw, Shuffle } from 'lucide-react'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { write, shortDate, type Deck, type Flashcard, type Subject } from './data'
import { useStudyDb } from './StudyStorage'

const scheduler = fsrs()
const ratings = [
  { value: Rating.Again, label: 'Again' },
  { value: Rating.Hard, label: 'Hard' },
  { value: Rating.Good, label: 'Good' },
  { value: Rating.Easy, label: 'Easy' },
] as const

type Edit = { kind: 'deck'; value: Deck } | { kind: 'card'; value: Flashcard }

export default function Flashcards({ workspaceId, subjects }: { workspaceId: string; subjects: Subject[] }) {
  const db = useStudyDb()
  const [deckId, setDeckId] = useState('')
  const [editing, setEditing] = useState<Edit>()
  const [session, setSession] = useState<{ cards: Flashcard[]; index: number; mode: 'study' | 'review' }>()
  const [revealed, setRevealed] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const data = useLiveQuery(() => db.transaction('r', db.decks, db.flashcards, async () => {
    const decks = await db.decks.where('workspaceId').equals(workspaceId).toArray()
    const cards = await db.flashcards.where('deckId').anyOf(decks.map(deck => deck.id)).toArray()
    return { decks, cards }
  }), [workspaceId])
  const deck = data?.decks.find(item => item.id === deckId)
  const deckCards = data?.cards.filter(card => card.deckId === deckId) ?? []
  const current = session?.cards[session.index]
  const flipButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (current) flipButton.current?.focus({ preventScroll: true })
  }, [current])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  function open(edit: Edit) {
    setEditing(edit)
    setConfirm(false)
    setMessage('')
  }

  function start(cards: Flashcard[], mode: 'study' | 'review' = 'review') {
    const queue = mode === 'study' ? cards : cards.filter(card => card.schedule.due.getTime() <= Date.now())
      .sort((a, b) => a.schedule.due.getTime() - b.schedule.due.getTime())
    setSession({ cards: queue, index: 0, mode })
    setRevealed(false)
    setMessage('')
  }

  function move(index: number) {
    setSession(previous => previous && { ...previous, index })
    setRevealed(false)
  }

  function shuffle() {
    if (!session) return
    const cards = [...session.cards]
    for (let index = cards.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1))
      const card = cards[index]
      cards[index] = cards[other]
      cards[other] = card
    }
    start(cards, 'study')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || busy) return
    const value = editing.value
    if (editing.kind === 'deck' ? !editing.value.title.trim() : !editing.value.front.trim() || !editing.value.back.trim()) {
      setMessage('Fill in all required fields.')
      return
    }
    setBusy(true)
    try {
      if ('title' in value) {
        await write(db, ['decks'], () => db.decks.put({ ...value, title: value.title.trim() }))
        setDeckId(value.id)
      } else {
        await write(db, ['decks', 'flashcards'], async () => {
          if (!await db.decks.get(value.deckId)) throw new Error('Deck no longer exists')
          const saved = await db.flashcards.get(value.id)
          await db.flashcards.put({ ...value, front: value.front.trim(), back: value.back.trim(),
            schedule: saved?.schedule ?? value.schedule })
        })
        setNow(Date.now())
      }
      setEditing(undefined)
      setMessage('')
    } catch {
      setMessage('Could not save. Check your browser storage and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing || busy) return
    setBusy(true)
    try {
      const id = editing.value.id
      if (editing.kind === 'deck') {
        await write(db, ['decks', 'flashcards'], async () => {
          await db.flashcards.where('deckId').equals(id).delete()
          await db.decks.delete(id)
        })
        setDeckId('')
      } else {
        await write(db, ['flashcards'], () => db.flashcards.delete(id))
      }
      setEditing(undefined)
      setMessage('')
    } catch {
      setMessage('Could not delete. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function grade(rating: typeof ratings[number]['value']) {
    if (!session || !current || !revealed || busy) return
    setBusy(true)
    try {
      const reviewedAt = new Date()
      const saved = await write(db, ['flashcards'], async () => {
        const latest = await db.flashcards.get(current.id)
        if (!latest || latest.schedule.reps !== current.schedule.reps ||
          latest.schedule.due.getTime() !== current.schedule.due.getTime() ||
          latest.front !== current.front || latest.back !== current.back) return false
        const { card } = scheduler.next(latest.schedule, reviewedAt, rating)
        await db.flashcards.update(current.id, { schedule: card })
        return true
      })
      setSession({ ...session, index: session.index + 1 })
      setRevealed(false)
      setNow(Date.now())
      setMessage(saved ? '' : 'This card changed in another tab and was skipped.')
    } catch {
      setMessage('Could not save your rating. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function newDeck() {
    open({ kind: 'deck', value: { id: crypto.randomUUID(), workspaceId, title: '', subjectId: '' } })
  }

  function newCard(id: string) {
    open({ kind: 'card', value: {
      id: crypto.randomUUID(), deckId: id, front: '', back: '', schedule: createEmptyCard(),
    } })
  }

  const existing = editing?.kind === 'deck'
    ? data?.decks.some(item => item.id === editing.value.id)
    : data?.cards.some(item => item.id === editing?.value.id)

  return <>
    <div className="page-heading"><FeatureBanner feature="flashcards"><h1>Flashcards</h1><p>Practice recall and review cards when they’re due.</p></FeatureBanner></div>
    {message && <p className="notice" role="status">{message}</p>}
    {!data ? <p role="status">Loading decks…</p> : editing ? <form className="panel study-form" onSubmit={save}>
      <div className="section-title"><h2>{existing ? 'Edit' : 'New'} {editing.kind}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={() => { setEditing(undefined); setMessage('') }}>Cancel</button>
      </div>
      <fieldset disabled={busy}>
        {editing.kind === 'deck' ? <>
          <label>Deck name<input autoFocus required maxLength={120} value={editing.value.title}
            onChange={event => setEditing({ ...editing, value: { ...editing.value, title: event.target.value } })} /></label>
          <label>Topic<select value={editing.value.subjectId}
            onChange={event => setEditing({ ...editing, value: { ...editing.value, subjectId: event.target.value } })}>
            <option value="">No topic</option>
            {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select></label>
        </> : <>
          <label>Front<textarea autoFocus required rows={4} value={editing.value.front}
            onChange={event => setEditing({ ...editing, value: { ...editing.value, front: event.target.value } })} /></label>
          <label>Back<textarea required rows={4} value={editing.value.back}
            onChange={event => setEditing({ ...editing, value: { ...editing.value, back: event.target.value } })} /></label>
        </>}
      </fieldset>
      <div className="form-actions">
        {existing && <button type="button" className="danger" disabled={busy}
          onClick={() => confirm ? void remove() : setConfirm(true)}>
          {confirm ? (editing.kind === 'deck' ? 'Delete deck and all cards?' : 'Confirm delete card') : 'Delete ' + editing.kind}
        </button>}
        <button className="button primary" disabled={busy}>Save {editing.kind}</button>
      </div>
    </form> : session ? <section className="panel review-panel">
      <div className="section-title"><h2>{session.mode === 'study' ? deck?.title ?? 'Study cards' : current ? 'Review cards' : 'Review complete'}</h2>
        <button className="text-button" disabled={busy} onClick={() => { setSession(undefined); setMessage('') }}>{session.mode === 'study' ? 'Back to deck' : 'End review'}</button></div>
      {current ? <>
        <p className="muted">Card {session.index + 1} of {session.cards.length}</p>
        <progress value={session.index} max={session.cards.length} aria-label="Review progress" />
        <button className="review-card" ref={flipButton} data-revealed={revealed} disabled={busy}
          onClick={() => setRevealed(!revealed)}
          onKeyDown={event => {
            if (session.mode !== 'study') return
            if (event.key === 'ArrowLeft' && session.index > 0) {
              event.preventDefault()
              move(session.index - 1)
            }
            if (event.key === 'ArrowRight' && session.index + 1 < session.cards.length) {
              event.preventDefault()
              move(session.index + 1)
            }
          }}>
          <span className="review-card-inner">
            <span className="review-face" aria-hidden={revealed}>
              <span className="review-side">Front</span>
              <span className="review-copy">{current.front}</span>
              <span className="review-hint"><RotateCw size={16} aria-hidden="true" /> Show answer</span>
            </span>
            <span className="review-face answer-face" aria-hidden={!revealed}>
              <span className="review-side">Back</span>
              <span className="review-copy">{current.back}</span>
              <span className="review-hint"><RotateCw size={16} aria-hidden="true" /> Show question</span>
            </span>
          </span>
        </button>
        {session.mode === 'study' && <div className="study-card-controls">
          <button className="button secondary" disabled={session.index === 0}
            onClick={() => move(session.index - 1)}><ChevronLeft size={17} /> Previous</button>
          <button className="icon-button" aria-label="Shuffle cards" title="Shuffle cards" disabled={session.cards.length < 2}
            onClick={shuffle}><Shuffle size={18} /></button>
          <button className="button secondary" disabled={session.index + 1 === session.cards.length}
            onClick={() => move(session.index + 1)}>Next <ChevronRight size={17} /></button>
        </div>}
        {session.mode === 'review' && revealed && <div className="review-ratings" role="group" aria-label="How well did you remember?">
          {ratings.map(rating => <button key={rating.value} className={rating.value === Rating.Good ? 'button primary' : 'button secondary'}
            disabled={busy} onClick={() => void grade(rating.value)}>{rating.label}</button>)}
        </div>}
      </> : <>
        <p>{session.cards.length ? 'You reached the end of this review session.' : 'No cards are due right now.'}</p>
        <button className="button primary" onClick={() => { setSession(undefined); setMessage('') }}>Done</button>
      </>}
    </section> : deck ? <>
      <div className="study-toolbar">
        <button className="text-button" onClick={() => setDeckId('')}><ChevronLeft size={17} /> All decks</button>
        <button className="text-button" onClick={() => open({ kind: 'deck', value: deck })}>Edit deck</button>
        <button className="button primary" onClick={() => newCard(deck.id)}><Plus size={17} /> New card</button>
      </div>
      <section className="panel deck-panel">
        <div className="section-title"><h2>{deck.title}</h2>
          <div className="deck-actions">
            <button className="button secondary" disabled={!deckCards.some(card => card.schedule.due.getTime() <= now)}
              onClick={() => start(deckCards)}>Review due cards</button>
            <button className="button primary" disabled={!deckCards.length} onClick={() => start(deckCards, 'study')}>Study cards</button>
          </div>
        </div>
        {deckCards.length ? <ul className="flashcard-grid">{deckCards.map(card => <li key={card.id}>
          <button className="flashcard-preview" onClick={() => open({ kind: 'card', value: card })}>
            <strong>{card.front}</strong><span className="muted">{card.schedule.due.getTime() <= now
              ? 'Due now' : 'Next review ' + shortDate(card.schedule.due.toISOString(), { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </button>
        </li>)}</ul> : <p className="empty">Add your first card to this deck.</p>}
      </section>
    </> : <>
      <div className="study-toolbar">
        <button className="button secondary" disabled={!data.cards.some(card => card.schedule.due.getTime() <= now)}
          onClick={() => start(data.cards)}>Review all due</button>
        <button className="button primary" data-tour-target="flashcards" onClick={newDeck}><Plus size={18} /> New deck</button>
      </div>
      {data.decks.length ? <div className="study-grid">{data.decks.map(item => {
        const cards = data.cards.filter(card => card.deckId === item.id)
        const subject = subjects.find(entry => entry.id === item.subjectId)
        return <article key={item.id} className="panel study-card">
          <div className="card-icon" style={{ color: subject?.color }}><Layers size={21} /></div>
          <h2><button className="item-main" onClick={() => setDeckId(item.id)}>{item.title}</button></h2>
          {subject && <p className="muted">{subject.name}</p>}
          <p className="muted">{cards.length} {cards.length === 1 ? 'card' : 'cards'} · {cards.filter(card => card.schedule.due.getTime() <= now).length} due</p>
        </article>
      })}</div> : <div className="panel study-empty"><Layers size={28} /><h2>No decks yet</h2><p>Create a deck to group your flashcards.</p></div>}
    </>}
  </>
}
