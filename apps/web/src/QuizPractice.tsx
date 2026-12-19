import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleX, RotateCcw } from 'lucide-react'
import { write, type Quiz } from './data'
import { useStudyDb } from './StudyStorage'

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export default function QuizPractice({ quiz, onExit }: { quiz: Quiz; onExit: () => void }) {
  const db = useStudyDb()
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number>()
  const [answers, setAnswers] = useState<number[]>([])
  const [attemptId, setAttemptId] = useState(() => crypto.randomUUID())
  const [complete, setComplete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const total = quiz.questions.length
  const question = quiz.questions[index]
  const answer = answers[index]
  const checked = answer !== undefined
  const score = answers.filter((choice, position) => choice === quiz.questions[position].answer).length

  useEffect(() => {
    heading.current?.focus()
  }, [index, complete])

  useEffect(() => {
    if (checked && !complete) nextButton.current?.focus({ preventScroll: true })
  }, [checked, complete])

  async function advance(event: FormEvent) {
    event.preventDefault()
    if (saving || complete || !question) return
    if (!checked) {
      if (selected !== undefined) setAnswers([...answers, selected])
      return
    }
    if (index + 1 < total) {
      setIndex(index + 1)
      setSelected(undefined)
      return
    }
    setSaving(true)
    setError('')
    try {
      await write(db, ['attempts'], () => db.attempts.put({ id: attemptId, quizId: quiz.id, completedAt: new Date().toISOString(), score, total }))
      setComplete(true)
    } catch {
      setError('Could not save your result. Try again.')
    } finally {
      setSaving(false)
    }
  }

  function retry() {
    setIndex(0)
    setSelected(undefined)
    setAnswers([])
    setAttemptId(crypto.randomUUID())
    setComplete(false)
  }

  return <div className="quiz-practice">
    <div className="quiz-practice-top">
      <button className="text-button" onClick={onExit} disabled={saving}><ArrowLeft size={16} /> All quizzes</button>
      <span className="muted">{quiz.title}</span>
    </div>
    {complete ? <>
      <section className="panel quiz-results">
        <div className="quiz-score" aria-hidden="true">{Math.round(score / total * 100)}%</div>
        <h1 ref={heading} tabIndex={-1}>Quiz complete</h1>
        <p role="status">{score} of {total} correct</p>
        <button className="button primary" onClick={retry}><RotateCcw size={16} /> Try again</button>
      </section>
      <section className="panel quiz-recap">
        <h2>Review answers</h2>
        {quiz.questions.map((item, position) => {
          const correct = answers[position] === item.answer
          return <details key={position}>
            <summary><span>{position + 1}. {item.prompt}</span>
              <span className={correct ? 'quiz-correct' : 'quiz-incorrect'}>{correct ? 'Correct' : 'Incorrect'}</span></summary>
            <p>Your answer: {item.options[answers[position]]}</p>
            {!correct && <p>Correct answer: {item.options[item.answer]}</p>}
            {item.explanation && <p className="quiz-explanation"><strong>Explanation</strong><br />{item.explanation}</p>}
          </details>
        })}
      </section>
    </> : question ? <form className="panel quiz-player" onSubmit={advance}>
      <div className="quiz-progress-label"><span>Question {index + 1} of {total}</span><span>{answers.length} answered</span></div>
      <progress value={answers.length} max={total} aria-label="Quiz progress" />
      <h1 id="quiz-prompt" ref={heading} tabIndex={-1}>{question.prompt}</h1>
      <fieldset className="quiz-choices" aria-labelledby="quiz-prompt" disabled={checked}>
        {question.options.map((option, position) => {
          const active = (checked ? answer : selected) === position
          const correct = checked && position === question.answer
          const incorrect = checked && active && !correct
          return <label className="quiz-choice" key={position} data-state={correct ? 'correct' : incorrect ? 'incorrect' : active ? 'selected' : undefined}>
            <input type="radio" name="quiz-answer" checked={active} onChange={() => setSelected(position)} />
            <span className="quiz-choice-letter" aria-hidden="true">{letters[position]}</span>
            <span>{option}</span>
            {correct && <Check size={19} aria-label="Correct answer" />}
            {incorrect && <CircleX size={19} aria-label="Incorrect answer" />}
          </label>
        })}
      </fieldset>
      {checked && <div className={'quiz-feedback ' + (answer === question.answer ? 'quiz-correct' : 'quiz-incorrect')} role="status">
        {answer === question.answer ? <><CircleCheck size={18} /> Correct</> : <><CircleX size={18} /> Correct answer: {question.options[question.answer]}</>}
      </div>}
      {checked && question.explanation && <p className="quiz-explanation" role="status"><strong>Explanation</strong><br />{question.explanation}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary quiz-next" ref={nextButton} disabled={saving || (!checked && selected === undefined)}>
        {saving ? 'Saving…' : !checked ? 'Check answer' : index + 1 === total ? 'See results' : 'Next question'}
        <ArrowRight size={17} />
      </button>
    </form> : <p className="panel empty">This quiz has no questions.</p>}
  </div>
}
