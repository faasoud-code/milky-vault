// Practising a deck: see the question, think, flip, then say if you knew it.
// Known cards come back after 1, 2, 4, 8, 16 days; cards you didn't know come back this session.
import { useEffect, useState } from 'react'
import type { Deck, FlashcardState } from '@shared/study'

interface Props {
  deck: Deck
  onBack(): void
  onEditDeck(): void
}

/** Cards to review now, the least known first. */
function dueCards(deck: Deck): FlashcardState[] {
  const now = Date.now()
  return deck.cardList.filter((c) => c.due <= now).sort((a, b) => a.box - b.box)
}

function nextReviewText(deck: Deck): string {
  const next = Math.min(...deck.cardList.map((c) => c.due))
  if (!isFinite(next)) return ''
  const days = Math.max(1, Math.round((next - Date.now()) / 86_400_000))
  return days === 1 ? 'Next review: tomorrow.' : `Next review: in ${days} days.`
}

export function FlashcardPractice({ deck, onBack, onEditDeck }: Props) {
  const [queue, setQueue] = useState<FlashcardState[]>(() => dueCards(deck))
  const [flipped, setFlipped] = useState(false)
  const [done, setDone] = useState(0)
  /** Cards you didn't know at least once this session. */
  const [missed, setMissed] = useState<Set<string>>(new Set())
  /** How many cards this round started with. */
  const [started, setStarted] = useState(() => dueCards(deck).length)
  const card = queue[0]

  async function answer(knewIt: boolean) {
    if (!card) return
    setFlipped(false)
    window.vault.studyReview(card.key, knewIt).catch(() => undefined)
    if (knewIt) {
      setDone((d) => d + 1)
      setQueue((q) => q.slice(1))
    } else {
      setMissed((m) => new Set(m).add(card.key))
      setQueue((q) => [...q.slice(1), card]) // once more at the end
    }
  }

  // Keys: Space flips, 1 = again, 2 = knew it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card) return
      if (e.key === ' ' || e.key === 'Enter') {
        // A focused button already reacts to Space/Enter by itself; don't do it twice.
        if ((e.target as HTMLElement).closest?.('button:not(:disabled)')) return
        e.preventDefault()
        setFlipped((f) => !f)
      } else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) answer(false)
      else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (deck.cards === 0) {
    return (
      <div className="study-end">
        <p>This deck has no cards yet. Cards are lines like “question :: answer”.</p>
        <button className="button" onClick={onEditDeck}>
          Open the deck note
        </button>
      </div>
    )
  }

  if (!card) {
    const firstTry = started - missed.size
    return (
      <div className="study-end">
        {started === 0 ? (
          <p>
            Nothing to review right now: all {deck.cards} cards are learned for the moment. {nextReviewText(deck)}
          </p>
        ) : (
          <>
            <div className="study-end__big">🎉 Done!</div>
            <p>
              You knew {firstTry} of {started} {started === 1 ? 'card' : 'cards'} on the first try.
            </p>
          </>
        )}
        <div className="study-end__buttons">
          <button className="button" onClick={onBack}>
            Back
          </button>
          <button
            className="button"
            onClick={() => {
              setQueue([...deck.cardList].sort(() => Math.random() - 0.5))
              setStarted(deck.cards)
              setMissed(new Set())
              setDone(0)
            }}
          >
            Practise all {deck.cards} anyway
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="practice">
      <div className="practice__progress muted small">
        <span>
          {done} done · {queue.length} to go
        </span>
        <button className="text-button" onClick={onEditDeck}>
          Edit cards
        </button>
      </div>
      {/* A div (not a button) so it never keeps keyboard focus: Space is handled above. */}
      <div role="button" className={`flashcard ${flipped ? 'is-flipped' : ''}`} onClick={() => setFlipped((f) => !f)}>
        <span className="flashcard__side muted small">{flipped ? 'Answer' : 'Question'}</span>
        <span className="flashcard__front">{card.front}</span>
        {flipped && <span className="flashcard__back">{card.back}</span>}
        {!flipped && <span className="flashcard__hint muted small">Click or press Space to see the answer</span>}
      </div>
      <div className="practice__answer">
        <button className="button answer--again" disabled={!flipped} onClick={() => answer(false)} title="Key: 1">
          ✗ Not yet
        </button>
        <button className="button answer--knew" disabled={!flipped} onClick={() => answer(true)} title="Key: 2">
          ✓ Knew it
        </button>
      </div>
    </div>
  )
}
