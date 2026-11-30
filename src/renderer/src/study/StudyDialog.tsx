// The Study window: choose a note or a subject, then make flashcards (saved as a note) or take a
// quiz (made fresh each time). Practising a deck and taking a quiz are in their own files.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Deck, DeckSummary, Quiz, StudyKind, StudyPrep, StudyScope } from '@shared/study'
import type { NoteMeta, SubjectInfo } from '@shared/types'
import { Modal } from '../components/Modal'
import { money } from '../components/SpendChart'
import { FlashcardPractice } from './FlashcardPractice'
import { QuizRunner } from './QuizRunner'

/** How the window opens: on a note, on a deck, or just "Study". */
export interface StudyStart {
  noteId?: string
  deckId?: string
}

const COUNTS: Record<StudyKind, number[]> = { flashcards: [10, 20, 30], quiz: [5, 10, 15] }

type View =
  | { step: 'choose' }
  | { step: 'working'; text: string; requestId: string }
  | { step: 'cards'; deck: Deck }
  | { step: 'quiz'; quiz: Quiz }

interface Props {
  start: StudyStart
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  aiReady: boolean
  canEdit: boolean
  colorOf(subjectId: string): string
  onOpenNote(id: string): void
  onClose(): void
}

/** "note:school/x.md" <-> { kind: 'note', id: 'school/x.md' } (for the <select>). */
const scopeKey = (s: StudyScope) => `${s.kind}:${s.id}`
const keyScope = (k: string): StudyScope =>
  k.startsWith('note:') ? { kind: 'note', id: k.slice(5) } : { kind: 'subject', id: k.slice(8) }

export function StudyDialog({ start, notes, subjects, aiReady, canEdit, colorOf, onOpenNote, onClose }: Props) {
  const startNote = notes.find((n) => n.id === start.noteId)
  const studySubjects = subjects.filter((s) => s.id !== 'inbox')
  const [scope, setScope] = useState<string>(
    startNote ? `note:${startNote.id}` : studySubjects[0] ? `subject:${studySubjects[0].id}` : ''
  )
  const [kind, setKind] = useState<StudyKind>('flashcards')
  const [count, setCount] = useState(COUNTS.flashcards[0])
  const [prep, setPrep] = useState<StudyPrep | null>(null)
  const [prepError, setPrepError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [decks, setDecks] = useState<DeckSummary[]>([])
  const [view, setView] = useState<View>({ step: 'choose' })
  const [error, setError] = useState<string | null>(null)
  const openedDeck = useRef(false)

  // Opened on a deck: go straight to practising it.
  useEffect(() => {
    if (start.deckId && !openedDeck.current) {
      openedDeck.current = true
      openDeck(start.deckId)
    }
  }, [start.deckId])

  useEffect(() => {
    if (view.step === 'choose') window.vault.studyDecks().then(setDecks, () => setDecks([]))
  }, [view.step])

  // Size and cost of what would be sent (asked again whenever the choice changes).
  useEffect(() => {
    setPrep(null)
    setPrepError(null)
    setConfirmed(false)
    if (!scope || !canEdit) return
    let cancelled = false
    const timer = setTimeout(() => {
      window.vault
        .studyPrepare(keyScope(scope), kind, count)
        .then((p) => !cancelled && setPrep(p))
        .catch((e: Error) => !cancelled && setPrepError(e.message))
    }, 150)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [scope, kind, count, canEdit])

  const scopeTitle = useMemo(() => {
    const s = scope ? keyScope(scope) : null
    if (!s) return ''
    return s.kind === 'note' ? (notes.find((n) => n.id === s.id)?.title ?? s.id) : (subjects.find((x) => x.id === s.id)?.name ?? s.id)
  }, [scope, notes, subjects])

  async function openDeck(id: string) {
    setError(null)
    try {
      setView({ step: 'cards', deck: await window.vault.studyDeck(id) })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const large = !!prep?.estimate.large
  async function make() {
    if (!scope || !prep) return
    if (large && !confirmed) return setConfirmed(true)
    setError(null)
    const requestId = `study-${Date.now()}`
    const what = kind === 'quiz' ? `a ${count}-question quiz` : `${count} flashcards`
    setView({ step: 'working', requestId, text: `Writing ${what} from “${scopeTitle}”…` })
    try {
      if (kind === 'quiz') setView({ step: 'quiz', quiz: await window.vault.studyQuiz(requestId, keyScope(scope), count) })
      else setView({ step: 'cards', deck: await window.vault.studyMakeCards(requestId, keyScope(scope), count) })
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
      setView({ step: 'choose' })
    }
  }

  // ── Practising / quiz / working ──
  if (view.step === 'cards') {
    return (
      <Modal title={view.deck.title} onClose={onClose} width={620}>
        <FlashcardPractice
          deck={view.deck}
          onBack={() => setView({ step: 'choose' })}
          onEditDeck={() => {
            onClose()
            onOpenNote(view.deck.id)
          }}
        />
      </Modal>
    )
  }
  if (view.step === 'quiz') {
    return (
      <Modal title={view.quiz.title} onClose={onClose} width={620}>
        <QuizRunner
          quiz={view.quiz}
          notes={notes}
          onAgain={() => setView({ step: 'choose' })}
          onOpenNote={(id) => {
            onClose()
            onOpenNote(id)
          }}
        />
      </Modal>
    )
  }
  if (view.step === 'working') {
    return (
      <Modal title="Study" onClose={onClose} width={520}>
        <div className="study-working">
          <span className="spinner" /> ✨ {view.text}
          <p className="muted small">This usually takes 10 to 60 seconds.</p>
          <button
            className="button button--small"
            onClick={() => {
              window.vault.studyCancel(view.requestId)
              setView({ step: 'choose' })
            }}
          >
            Stop
          </button>
        </div>
      </Modal>
    )
  }

  // ── Choosing ──
  const footer = (
    <>
      <span className="modal__hint muted">{!canEdit ? 'Demo mode: study tools are off.' : !aiReady ? 'AI is not available right now.' : ''}</span>
      <button className="button" onClick={onClose}>
        Close
      </button>
      <button className="button button--primary" disabled={!prep || !aiReady || !canEdit} onClick={make}>
        {confirmed && large ? 'Yes, go ahead' : kind === 'quiz' ? 'Start quiz' : prep?.existingDeck ? 'Add cards' : 'Make flashcards'}
      </button>
    </>
  )

  return (
    <Modal title="Study" onClose={onClose} width={620} footer={footer}>
      <section className="settings-section">
        <h3>What to study</h3>
        <select className="field" value={scope} onChange={(e) => setScope(e.target.value)}>
          {startNote && <option value={`note:${startNote.id}`}>This note: {startNote.title}</option>}
          {studySubjects.map((s) => (
            <option key={s.id} value={scopeKey({ kind: 'subject', id: s.id })}>
              Whole subject: {s.name} ({s.noteCount} {s.noteCount === 1 ? 'note' : 'notes'})
            </option>
          ))}
        </select>
      </section>

      <section className="settings-section">
        <div className="choice-row">
          {(['flashcards', 'quiz'] as const).map((k) => (
            <label key={k} className={`choice ${kind === k ? 'is-on' : ''}`}>
              <input
                type="radio"
                name="kind"
                checked={kind === k}
                onChange={() => {
                  setKind(k)
                  setCount(COUNTS[k][0])
                }}
              />
              <strong>{k === 'flashcards' ? '🃏 Flashcards' : '❓ Quiz'}</strong>
              <span className="muted">
                {k === 'flashcards'
                  ? 'Saved as a note next to your notes. Practise them every few days.'
                  : 'Multiple choice, made fresh every time. Not saved.'}
              </span>
            </label>
          ))}
        </div>
        <div className="setting">
          <span>{kind === 'quiz' ? 'Number of questions' : 'Number of new cards'}</span>
          <select className="field" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS[kind].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </section>

      {prepError && <p className="error small">{prepError}</p>}
      {error && <p className="error small">{error}</p>}
      {prep && <EstimateLine prep={prep} confirmed={confirmed} onPractise={openDeck} />}

      {decks.length > 0 && (
        <section className="settings-section">
          <h3>Your flashcard decks</h3>
          <ul className="deck-list">
            {decks.map((d) => (
              <li key={d.id}>
                <span className="swatch" style={{ background: colorOf(d.subject), color: colorOf(d.subject) }} />
                <span className="deck-list__title">{d.title.replace(/^Flashcards: /, '')}</span>
                <span className="muted small">
                  {d.cards} cards{d.due > 0 ? ` · ${d.due} to review` : ' · all done for now'}
                </span>
                <button className="button button--small" onClick={() => openDeck(d.id)}>
                  Practise
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  )
}

/** "Reads 3 notes · about $0.02 on the API" (+ warnings for big requests and existing decks). */
function EstimateLine({ prep, confirmed, onPractise }: { prep: StudyPrep; confirmed: boolean; onPractise(id: string): void }) {
  const e = prep.estimate
  const words = Math.round(prep.chars / 6)
  const reads = `Reads ${prep.notes} ${prep.notes === 1 ? 'note' : 'notes'} (about ${words.toLocaleString()} words)`
  const cost =
    e.source === 'api' && e.costUsd !== undefined
      ? `on the API (${e.model.replace(/^claude-/, '')}): about ${money(e.costUsd)}`
      : 'on your Pro plan: no extra cost'
  return (
    <div className={`upload-estimate ${confirmed && e.large ? 'is-warning' : ''}`}>
      ✨ {reads}, {cost}.
      {prep.truncated && ' The notes are long, so only the newest part is used.'}
      {e.large && (confirmed ? ' This is a big request. Click again to confirm.' : ' Big request: you will be asked to confirm.')}
      {prep.existingDeck && (
        <div className="study-existing">
          You already have a deck for this ({prep.existingDeck.cards} cards
          {prep.existingDeck.due ? `, ${prep.existingDeck.due} to review` : ''}). New cards are added to it.{' '}
          <button className="text-button" onClick={() => onPractise(prep.existingDeck!.id)}>
            Practise it now
          </button>
        </div>
      )}
    </div>
  )
}
