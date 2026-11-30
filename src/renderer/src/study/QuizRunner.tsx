// Taking a quiz: pick an answer, see if it was right and why, then the next question.
// At the end: your score and the questions to look at again, with links to the notes.
import { useEffect, useState } from 'react'
import type { Quiz } from '@shared/study'
import type { NoteMeta } from '@shared/types'

interface Props {
  quiz: Quiz
  notes: NoteMeta[]
  onAgain(): void
  onOpenNote(id: string): void
}

export function QuizRunner({ quiz, notes, onAgain, onOpenNote }: Props) {
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [wrong, setWrong] = useState<number[]>([]) // indexes of questions answered wrong
  const q = quiz.questions[index]
  const finished = index >= quiz.questions.length
  const titleOf = (id?: string) => notes.find((n) => n.id === id)?.title

  function choose(i: number) {
    if (chosen !== null || !q) return
    setChosen(i)
    if (i !== q.answer) setWrong((w) => [...w, index])
  }
  function next() {
    setChosen(null)
    setIndex((i) => i + 1)
  }

  // Keys: 1-4 choose an answer. (Enter presses the focused "Next" button by itself.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished) return
      const n = Number(e.key)
      if (chosen === null && n >= 1 && n <= q.choices.length) choose(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (finished) {
    const total = quiz.questions.length
    const score = total - wrong.length
    const ratio = score / total
    return (
      <div className="study-end">
        <div className="study-end__big">
          {score} / {total}
        </div>
        <p>{ratio === 1 ? '🎉 Perfect!' : ratio >= 0.7 ? '✨ Well done!' : 'Keep going: look at these again.'}</p>
        {wrong.length > 0 && (
          <ul className="quiz-review">
            {wrong.map((i) => {
              const w = quiz.questions[i]
              const title = titleOf(w.source)
              return (
                <li key={i}>
                  <strong>{w.question}</strong>
                  <span>
                    Answer: <span className="quiz-review__answer">{w.choices[w.answer]}</span>
                  </span>
                  {title && (
                    <button className="text-button" onClick={() => onOpenNote(w.source!)}>
                      Read: {title}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <div className="study-end__buttons">
          <button className="button button--primary" onClick={onAgain}>
            New quiz
          </button>
        </div>
      </div>
    )
  }

  const title = titleOf(q.source)
  return (
    <div className="practice">
      <div className="practice__progress muted small">
        <span>
          Question {index + 1} of {quiz.questions.length}
        </span>
        <span>{index + (chosen !== null ? 1 : 0) - wrong.length} right so far</span>
      </div>
      <h3 className="quiz__question">{q.question}</h3>
      <div className="quiz__choices">
        {q.choices.map((c, i) => {
          const state = chosen === null ? '' : i === q.answer ? 'is-right' : i === chosen ? 'is-wrong' : 'is-dim'
          return (
            <button key={i} className={`quiz__choice ${state}`} onClick={() => choose(i)} disabled={chosen !== null}>
              <kbd>{i + 1}</kbd> {c}
            </button>
          )
        })}
      </div>
      {chosen !== null && (
        <div className="quiz__explain">
          <p>
            <strong>{chosen === q.answer ? '✓ Right.' : '✗ Not quite.'}</strong> {q.explanation}
          </p>
          {title && <p className="muted small">From your note: {title}</p>}
          <button className="button button--primary" onClick={next} autoFocus>
            {index + 1 < quiz.questions.length ? 'Next question' : 'See my score'}
          </button>
        </div>
      )}
    </div>
  )
}
