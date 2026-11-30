// Flashcards as plain Markdown, and the review schedule. Pure functions (tested in tests/study.test.ts).
//
// A deck is a normal note with the tag "flashcards" and one card per line:
//     What year did the French Revolution start? :: 1789
// That is the format of Obsidian's "Spaced Repetition" plug-in, so the cards work there too.
// How well you know each card is NOT written into the note (that would clutter it);
// it lives in the app's database, keyed by the question text.
import { createHash } from 'node:crypto'
import type { Flashcard } from '@shared/study'

export const DECK_TAG = 'flashcards'
const SEPARATOR = '::'

/** Days until the next review for each box. Box 0 = new or forgotten (review now). */
export const BOX_INTERVAL_DAYS = [0, 1, 2, 4, 8, 16]
export const TOP_BOX = BOX_INTERVAL_DAYS.length - 1
const DAY = 86_400_000

/** A short id for a card that survives edits to the answer and moving the deck. */
export function cardKey(front: string): string {
  const normal = front.toLowerCase().replace(/\s+/g, ' ').trim()
  return createHash('sha1').update(normal).digest('hex').slice(0, 16)
}

/** One line of text: no line breaks, and no "::" inside a side (it separates the two sides). */
function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, ' ').replace(/::/g, ':').trim()
}

/** Finds every "question :: answer" line in a note body. */
export function parseCards(body: string): Flashcard[] {
  const cards: Flashcard[] = []
  const seen = new Set<string>()
  let inCode = false
  for (const raw of body.split('\n')) {
    if (raw.trim().startsWith('```')) inCode = !inCode
    if (inCode) continue
    const line = raw.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '') // allow list bullets
    const at = line.indexOf(SEPARATOR)
    if (at <= 0) continue
    const front = line.slice(0, at).trim()
    const back = line.slice(at + SEPARATOR.length).trim()
    if (!front || !back) continue
    const key = cardKey(front)
    if (seen.has(key)) continue
    seen.add(key)
    cards.push({ key, front, back })
  }
  return cards
}

/** Card lines for a note body. */
export function cardLines(cards: Array<{ front: string; back: string }>): string {
  return cards.map((c) => `${oneLine(c.front)} ${SEPARATOR} ${oneLine(c.back)}`).join('\n')
}

/** The body of a new deck note. `fromLinks` are wikilinks to the notes it was made from. */
export function buildDeckBody(title: string, fromLinks: string[], cards: Array<{ front: string; back: string }>): string {
  const from = fromLinks.length ? `Made from ${fromLinks.map((l) => `[[${l}]]`).join(', ')}.` : ''
  return `# ${title}

${from} One card per line: the question, two colons, then the answer. Edit or add cards freely.

${cardLines(cards)}
`
}

/** Adds cards to the end of an existing deck body (skips questions that are already there). */
export function appendCards(body: string, cards: Array<{ front: string; back: string }>): { body: string; added: number } {
  const existing = new Set(parseCards(body).map((c) => c.key))
  const fresh = cards.filter((c) => !existing.has(cardKey(oneLine(c.front))))
  if (fresh.length === 0) return { body, added: 0 }
  return { body: `${body.trimEnd()}\n${cardLines(fresh)}\n`, added: fresh.length }
}

/** After answering a card: "knew it" moves it up a box, "again" back to box 0. */
export function nextReview(box: number, knewIt: boolean, now: number): { box: number; due: number } {
  const next = knewIt ? Math.min(box + 1, TOP_BOX) : 0
  return { box: next, due: now + BOX_INTERVAL_DAYS[next] * DAY }
}
