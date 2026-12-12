import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Brain, CheckCircle2, ListChecks, Play, Plus, Trash2 } from 'lucide-react'
import { db, shortDate, type Quiz, type Subject } from './data'

const newQuestion = () => ({ prompt: '', options: ['', '', '', ''], answer: 0 })

export default function Quizzes({ workspaceId, subjects, addSubject }: { workspaceId: string; subjects: Subject[]; addSubject: () => void }) {
  const data = useLiveQuery(() => db.transaction('r', db.quizzes, db.materials, db.attempts, async () => {
    const quizzes = await db.quizzes.where('workspaceId').equals(workspaceId).toArray()
    return {
      quizzes,
      materials: await db.materials.where('workspaceId').equals(workspaceId).toArray(),
      attempts: await db.attempts.where('quizId').anyOf(quizzes.map(quiz => quiz.id)).toArray(),
    }
  }), [workspaceId])
  const [editing, setEditing] = useState<Quiz>()
  const [playing, setPlaying] = useState<Quiz>()
  const [choices, setChoices] = useState<Record<number, number>>({})
  const [score, setScore] = useState<number>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  function edit(quiz?: Quiz) {
    setEditing(quiz ?? { id: crypto.randomUUID(), workspaceId, title: '', subjectId: '', materialId: '', questions: [newQuestion()] })
    setConfirm(false)
    setNotice('')
  }

  function start(quiz: Quiz) {
    setPlaying(quiz)
    setChoices({})
    setScore(undefined)
    setNotice('')
  }

  function updateQuestion(index: number, patch: Partial<Quiz['questions'][number]>) {
    if (!editing) return
    setEditing({ ...editing, questions: editing.questions.map((question, position) => position === index ? { ...question, ...patch } : question) })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || busy) return
    const title = editing.title.trim()
    const questions = editing.questions.map(question => ({
      ...question, prompt: question.prompt.trim(), options: question.options.map(option => option.trim()),
    }))
    if (!title || questions.some(question => !question.prompt || question.options.some(option => !option))) {
      setNotice('Enter a title, every question, and all four options.')
      return
    }
    if (questions.some(question => new Set(question.options.map(option => option.toLowerCase())).size !== question.options.length)) {
      setNotice('Give each question four different options.')
      return
    }
    setBusy(true)
    try {
      await db.quizzes.put({ ...editing, title, questions })
      setEditing(undefined)
      setNotice('Quiz saved.')
    } catch {
      setNotice('Could not save this quiz.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing || busy) return
    setBusy(true)
    try {
      await db.transaction('rw', db.quizzes, db.attempts, async () => {
        await db.quizzes.delete(editing.id)
        await db.attempts.where('quizId').equals(editing.id).delete()
      })
      setEditing(undefined)
      setNotice('Quiz deleted.')
    } catch {
      setNotice('Could not delete this quiz.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!playing || busy || score !== undefined) return
    if (Object.keys(choices).length !== playing.questions.length) {
      setNotice('Answer every question before submitting.')
      return
    }
    const result = playing.questions.filter((question, index) => question.answer === choices[index]).length
    setBusy(true)
    try {
      await db.attempts.add({
        id: crypto.randomUUID(), quizId: playing.id, completedAt: new Date().toISOString(),
        score: result, total: playing.questions.length,
      })
      setScore(result)
      setNotice('')
    } catch {
      setNotice('Could not save your result. Try submitting again.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="page-heading"><h1>Quizzes</h1><p>Practice what you’ve learned and track your scores.</p></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {editing ? <form className="panel study-form" onSubmit={save}>
      <div className="section-title"><h2>{data?.quizzes.some(quiz => quiz.id === editing.id) ? 'Edit quiz' : 'New quiz'}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={() => { setEditing(undefined); setNotice('') }}>Back to quizzes</button></div>
      <fieldset disabled={busy}>
        <label>Quiz title<input required maxLength={120} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} /></label>
        <div className="form-grid study-fields">
          <label>Subject<select value={editing.subjectId} onChange={event => setEditing({ ...editing, subjectId: event.target.value })}>
            <option value="">No subject</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select></label>
          <label>Related material<select value={editing.materialId} onChange={event => setEditing({ ...editing, materialId: event.target.value })}>
            <option value="">No material</option>{data?.materials.map(material => <option key={material.id} value={material.id}>{material.title}</option>)}
          </select></label>
        </div>
        <button type="button" className="text-button" onClick={addSubject}><Plus size={16} /> Subject</button>
        {editing.questions.map((question, index) => <fieldset className="question" key={index}>
          <legend>Question {index + 1}</legend>
          <label>Prompt<input required value={question.prompt} onChange={event => updateQuestion(index, { prompt: event.target.value })} /></label>
          <div className="form-grid study-fields">{question.options.map((option, position) => <label key={position}>Option {position + 1}
            <input required value={option} onChange={event => updateQuestion(index, {
              options: question.options.map((value, optionIndex) => optionIndex === position ? event.target.value : value),
            })} /></label>)}</div>
          <div className="study-toolbar">
            <label>Correct option<select value={question.answer} onChange={event => updateQuestion(index, { answer: Number(event.target.value) })}>
              {question.options.map((_, position) => <option value={position} key={position}>Option {position + 1}</option>)}
            </select></label>
            {editing.questions.length > 1 && <button type="button" className="danger" onClick={() =>
              setEditing({ ...editing, questions: editing.questions.filter((_, position) => position !== index) })
            }><Trash2 size={15} /> Remove question</button>}
          </div>
        </fieldset>)}
        <button type="button" className="button secondary" onClick={() =>
          setEditing({ ...editing, questions: [...editing.questions, newQuestion()] })
        }><Plus size={17} /> Add question</button>
      </fieldset>
      <div className="form-actions">
        {data?.quizzes.some(quiz => quiz.id === editing.id) && <button type="button" className="danger" disabled={busy}
          onClick={() => confirm ? void remove() : setConfirm(true)}>{confirm ? 'Delete quiz and attempts?' : 'Delete quiz'}</button>}
        <button className="button primary" disabled={busy}>Save quiz</button>
      </div>
    </form> : playing ? <form className="panel study-form" onSubmit={submit}>
      <div className="section-title"><h2>{playing.title}</h2><button type="button" className="text-button" disabled={busy}
        onClick={() => { setPlaying(undefined); setNotice('') }}>Back to quizzes</button></div>
      {score !== undefined && <p className="notice" role="status"><CheckCircle2 size={20} /><strong>{score} of {playing.questions.length} correct</strong></p>}
      {playing.questions.map((question, index) => <fieldset className="question" key={index} disabled={busy || score !== undefined}>
        <legend>{index + 1}. {question.prompt}</legend>
        {question.options.map((option, position) => <label className="quiz-option" key={position}>
          <input type="radio" name={'question-' + index} checked={choices[index] === position}
            onChange={() => setChoices({ ...choices, [index]: position })} />
          {option}{score !== undefined && question.answer === position && <strong className="correct">Correct answer</strong>}
        </label>)}
      </fieldset>)}
      <div className="form-actions">{score === undefined
        ? <button className="button primary" disabled={busy}>Submit quiz</button>
        : <button type="button" className="button primary" onClick={() => start(playing)}>Try again</button>}</div>
    </form> : <>
      <div className="study-toolbar"><button className="button primary" onClick={() => edit()}><Plus size={18} /> New quiz</button></div>
      {data?.quizzes.length ? <div className="study-grid">{data.quizzes.map(quiz => {
        const attempts = data.attempts.filter(attempt => attempt.quizId === quiz.id)
          .sort((first, second) => second.completedAt.localeCompare(first.completedAt))
        const material = data.materials.find(item => item.id === quiz.materialId)
        return <article className="panel study-card" key={quiz.id}>
          <div className="card-icon"><ListChecks size={21} /></div>
          <h2>{quiz.title}</h2>
          <p className="muted">{quiz.questions.length} {quiz.questions.length === 1 ? 'question' : 'questions'}
            {subjects.find(subject => subject.id === quiz.subjectId) && ' · ' + subjects.find(subject => subject.id === quiz.subjectId)?.name}</p>
          {material && <p className="muted">Material: {material.title}</p>}
          <p>{attempts.length ? 'Latest score: ' + attempts[0].score + '/' + attempts[0].total : 'No attempts yet'}</p>
          {attempts.length > 0 && <details><summary>Attempt history</summary>
            <ul className="attempts">{attempts.map(attempt => <li key={attempt.id}>
              {shortDate(attempt.completedAt, { dateStyle: 'medium', timeStyle: 'short' })} · {attempt.score}/{attempt.total}
            </li>)}</ul>
          </details>}
          <div className="study-toolbar">
            <button className="button primary" onClick={() => start(quiz)}><Play size={15} /> Start quiz</button>
            <button className="text-button" onClick={() => edit(quiz)}>Edit quiz</button>
          </div>
        </article>
      })}</div> : <div className="panel study-empty"><Brain size={28} /><h2>No quizzes yet</h2><p>Create a multiple-choice quiz to start practicing.</p></div>}
    </>}
  </>
}
