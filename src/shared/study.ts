// Types for the study tools: flashcards (saved as notes in the vault) and quizzes (made fresh each time).
import type { AiEstimate } from './ai'

/** What to study: one note, or every note of a subject. */
export type StudyScope = { kind: 'note'; id: string } | { kind: 'subject'; id: string }

export type StudyKind = 'flashcards' | 'quiz'

/** One flashcard. `key` stays the same as long as the question text stays the same. */
export interface Flashcard {
  key: string
  front: string
  back: string
}

/** A flashcard with how well you know it (Leitner boxes: 0 = new/forgotten ... 5 = known well). */
export interface FlashcardState extends Flashcard {
  box: number
  /** When to review it next (ms). 0 = now. */
  due: number
}

/** A deck = one flashcards note in the vault, e.g. "school/history/french-revolution-flashcards.md". */
export interface DeckSummary {
  id: string
  title: string
  subject: string
  cards: number
  /** Cards to review now. */
  due: number
}

export interface Deck extends DeckSummary {
  cardList: FlashcardState[]
}

/** Before generating: how much text would be sent, and roughly what it costs. */
export interface StudyPrep {
  notes: number
  chars: number
  /** True when the notes were too long and only the first part is used. */
  truncated: boolean
  estimate: AiEstimate
  /** The deck that already exists for this note/subject (new cards are added to it). */
  existingDeck?: DeckSummary
}

export interface QuizQuestion {
  question: string
  /** Four answers; `answer` is the index of the right one. */
  choices: string[]
  answer: number
  /** Why that answer is right (from the notes). */
  explanation: string
  /** The note the question is based on (id), if known. */
  source?: string
}

export interface Quiz {
  title: string
  questions: QuizQuestion[]
}
