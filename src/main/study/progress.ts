// Remembers how well you know each flashcard (in app.db, outside the vault).
import type { DatabaseSync } from 'node:sqlite'
import type { Flashcard, FlashcardState } from '@shared/study'
import { nextReview } from './cards'

export class StudyProgress {
  constructor(private db: DatabaseSync) {}

  /** Adds box and due date to cards (new cards: box 0, due now). */
  withState(cards: Flashcard[]): FlashcardState[] {
    if (cards.length === 0) return []
    const rows = this.db
      .prepare(`SELECT card_key, box, due FROM study_cards WHERE card_key IN (${cards.map(() => '?').join(',')})`)
      .all(...cards.map((c) => c.key)) as Array<{ card_key: string; box: number; due: number }>
    const byKey = new Map(rows.map((r) => [r.card_key, r]))
    return cards.map((c) => ({ ...c, box: byKey.get(c.key)?.box ?? 0, due: byKey.get(c.key)?.due ?? 0 }))
  }

  /** Saves an answer. Returns the card's new box and due date. */
  review(key: string, knewIt: boolean, now = Date.now()): { box: number; due: number } {
    const row = this.db.prepare('SELECT box FROM study_cards WHERE card_key = ?').get(key) as { box: number } | undefined
    const next = nextReview(row?.box ?? 0, knewIt, now)
    this.db
      .prepare(
        `INSERT INTO study_cards (card_key, box, due, reviews, last_review) VALUES (?, ?, ?, 1, ?)
         ON CONFLICT (card_key) DO UPDATE SET box = excluded.box, due = excluded.due,
           reviews = reviews + 1, last_review = excluded.last_review`
      )
      .run(key, next.box, next.due, now)
    return next
  }
}
