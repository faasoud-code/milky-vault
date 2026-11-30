// Study tools: makes flashcards (saved as a note next to the source) and quizzes (not saved)
// from one note or a whole subject. All AI goes through AiService (feature "study").
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Deck, DeckSummary, Quiz, QuizQuestion, StudyKind, StudyPrep, StudyScope } from '@shared/study'
import type { NoteMeta } from '@shared/types'
import { STUDY_MAX_CHARS } from '../config'
import { buildNote } from '../import/noteFiles'
import type { AiService } from '../ai/AiService'
import { FLASHCARDS_SCHEMA, flashcardsPrompt, QUIZ_SCHEMA, quizPrompt, STUDY_SYSTEM } from '../ai/prompts'
import { plainForAi } from '../ai/text'
import { commitAll } from '../vault/git'
import { parseNote } from '../vault/markdown'
import { updateNote } from '../vault/noteEdit'
import type { VaultSource } from '../vault/service'
import { appendCards, buildDeckBody, DECK_TAG, parseCards } from './cards'
import type { StudyProgress } from './progress'

export interface StudyDeps {
  ai: AiService
  source: VaultSource
  progress: StudyProgress
}

/** How many cards / questions you can ask for at once. */
export const CARD_COUNT = { min: 5, max: 40 }
export const QUIZ_COUNT = { min: 3, max: 20 }
/** Rough answer length per card / question (tokens), for the cost estimate. */
const OUTPUT_TOKENS = { flashcards: 60, quiz: 170 }

const isDeck = (n: NoteMeta) => n.tags.includes(DECK_TAG)
const baseName = (id: string) => id.split('/').pop()!.replace(/\.md$/i, '')
const clamp = (n: number, r: { min: number; max: number }) => Math.max(r.min, Math.min(r.max, Math.round(n) || r.min))

/** Where the deck for a note or subject lives: next to the note, or in the subject folder. */
export function deckIdFor(scope: StudyScope): string {
  if (scope.kind === 'note') return `${scope.id.replace(/\.md$/i, '')}-flashcards.md`
  if (scope.id === 'general') return 'flashcards.md'
  return `${scope.id}/${scope.id.split('/').pop()}-flashcards.md`
}

// ── Reading the AI's answers (tested) ──────────────────────────────────────

/** Keeps only proper cards: both sides filled in, no duplicates, sensible length. */
export function readCardsAnswer(json: unknown): Array<{ front: string; back: string }> {
  const list = (json as { cards?: unknown })?.cards
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const cards: Array<{ front: string; back: string }> = []
  for (const c of list) {
    const front = String(c?.front ?? '').trim().slice(0, 300)
    const back = String(c?.back ?? '').trim().slice(0, 500)
    if (!front || !back || seen.has(front.toLowerCase())) continue
    seen.add(front.toLowerCase())
    cards.push({ front, back })
  }
  return cards
}

/** Checks the quiz and shuffles the answers (models like to put the right one first). */
export function readQuizAnswer(json: unknown, noteIds: string[], random = Math.random): QuizQuestion[] {
  const list = (json as { questions?: unknown })?.questions
  if (!Array.isArray(list)) return []
  const questions: QuizQuestion[] = []
  for (const q of list) {
    const choices = Array.isArray(q?.choices) ? q.choices.map((c: unknown) => String(c ?? '').trim()).filter(Boolean) : []
    const answer = Number(q?.answer)
    const question = String(q?.question ?? '').trim()
    if (!question || choices.length < 2 || choices.length > 6 || !Number.isInteger(answer) || !choices[answer]) continue
    // Shuffle, then find where the right answer ended up.
    const order = choices.map((_: string, i: number) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const source = Number(q?.source)
    questions.push({
      question,
      choices: order.map((i: number) => choices[i]),
      answer: order.indexOf(answer),
      explanation: String(q?.explanation ?? '').trim(),
      source: Number.isInteger(source) ? noteIds[source - 1] : undefined
    })
  }
  return questions
}

// ── Working with the vault ─────────────────────────────────────────────────

export class StudyTools {
  constructor(private deps: StudyDeps) {}

  /** The vault folder; throws a friendly message in demo mode (nothing can be saved there). */
  private requireVault(): string {
    const dir = this.deps.source.writableDir
    if (!dir) throw new Error('Study tools are off in demo mode. Start the app with `vault` to use them.')
    return dir
  }

  /** The text of the notes to study, up to STUDY_MAX_CHARS (newest notes first for a subject). */
  private async gather(scope: StudyScope) {
    const snapshot = await this.deps.source.getSnapshot()
    let metas: NoteMeta[]
    if (scope.kind === 'note') {
      const meta = snapshot.notes.find((n) => n.id === scope.id)
      if (!meta) throw new Error('That note no longer exists.')
      if (isDeck(meta)) throw new Error('This note is a flashcards deck already. Practise it instead.')
      metas = [meta]
    } else {
      metas = snapshot.notes.filter((n) => n.subject === scope.id && !isDeck(n)).sort((a, b) => b.modified - a.modified)
      if (metas.length === 0) throw new Error('This subject has no notes to study yet.')
    }
    const notes: Array<{ id: string; title: string; text: string }> = []
    let chars = 0
    let truncated = false
    for (const meta of metas) {
      const room = STUDY_MAX_CHARS - chars
      if (room < 500) {
        truncated = true
        break
      }
      const text = plainForAi(parseNote(meta.id, await this.deps.source.readRaw(meta.id)).body)
      if (!text.trim()) continue
      if (text.length > room) truncated = true
      notes.push({ id: meta.id, title: meta.title, text: text.slice(0, room) })
      chars += Math.min(text.length, room)
    }
    if (notes.length === 0) throw new Error('There is no text to study in this note yet.')
    const subjectName = snapshot.subjects.find((s) => s.id === scope.id)?.name ?? scope.id
    const title = scope.kind === 'note' ? metas[0].title : subjectName
    const subject = scope.kind === 'note' ? metas[0].subject : scope.id
    return { notes, chars, truncated, title, subject }
  }

  /** How much would be sent, what it roughly costs, and whether a deck exists already. */
  async prepare(scope: StudyScope, kind: StudyKind, count: number): Promise<StudyPrep> {
    const { notes, chars, truncated } = await this.gather(scope)
    const n = clamp(count, kind === 'quiz' ? QUIZ_COUNT : CARD_COUNT)
    const deckId = deckIdFor(scope)
    const existingDeck =
      kind === 'flashcards' && this.deps.source.writableDir && existsSync(join(this.deps.source.writableDir, deckId))
        ? await this.summary(deckId)
        : undefined
    return { notes: notes.length, chars, truncated, estimate: this.deps.ai.estimate('chat', chars, n * OUTPUT_TOKENS[kind]), existingDeck }
  }

  /** All decks in the vault (notes tagged "flashcards"), with how many cards are due. */
  async decks(): Promise<DeckSummary[]> {
    const snapshot = await this.deps.source.getSnapshot()
    const decks = await Promise.all(snapshot.notes.filter(isDeck).map((n) => this.summary(n.id).catch(() => null)))
    return decks.filter((d): d is DeckSummary => !!d).sort((a, b) => b.due - a.due || a.title.localeCompare(b.title))
  }

  async deck(id: string): Promise<Deck> {
    const note = parseNote(id, await this.deps.source.readRaw(id))
    const cardList = this.deps.progress.withState(parseCards(note.body))
    const now = Date.now()
    return {
      id,
      title: note.title,
      subject: note.subject,
      cards: cardList.length,
      due: cardList.filter((c) => c.due <= now).length,
      cardList
    }
  }

  private async summary(id: string): Promise<DeckSummary> {
    const d = await this.deck(id)
    return { id: d.id, title: d.title, subject: d.subject, cards: d.cards, due: d.due }
  }

  /** Makes flashcards: a new deck note, or more cards added to the existing one. */
  async makeCards(scope: StudyScope, count: number, signal?: AbortSignal): Promise<Deck> {
    const dir = this.requireVault()
    const { notes, title, subject } = await this.gather(scope)
    const deckId = deckIdFor(scope)
    const deckPath = join(dir, deckId)
    const exists = existsSync(deckPath)
    const existing = exists ? parseCards(parseNote(deckId, await readFile(deckPath, 'utf8')).body).map((c) => c.front) : []

    const result = await this.deps.ai.run({
      feature: 'study',
      tier: 'chat',
      system: STUDY_SYSTEM,
      prompt: flashcardsPrompt({ notes, count: clamp(count, CARD_COUNT), existing: existing.slice(-80) }),
      jsonSchema: FLASHCARDS_SCHEMA,
      signal
    })
    const cards = readCardsAnswer(result.json)
    if (cards.length === 0) throw new Error('The AI did not return any usable cards. Please try again.')

    if (exists) {
      let added = 0
      await updateNote(dir, deckId, (data, body) => {
        const next = appendCards(body, cards)
        added = next.added
        return { data, body: next.body }
      })
      await commitAll(dir, `Add ${added} flashcards: ${title}`).catch(() => false)
    } else {
      const deckTitle = `Flashcards: ${title}`
      const from = scope.kind === 'note' ? [baseName(scope.id)] : []
      const text = buildNote({ title: deckTitle, subject: subject === 'general' ? '' : subject, tags: [DECK_TAG] }, buildDeckBody(deckTitle, from, cards))
      await writeFile(deckPath, text, { flag: 'wx' })
      await commitAll(dir, `Add flashcards: ${title}`).catch(() => false)
    }
    return this.deck(deckId)
  }

  /** Makes a multiple-choice quiz (not saved: a fresh one every time). */
  async makeQuiz(scope: StudyScope, count: number, signal?: AbortSignal): Promise<Quiz> {
    this.requireVault()
    const { notes, title } = await this.gather(scope)
    const result = await this.deps.ai.run({
      feature: 'study',
      tier: 'chat',
      system: STUDY_SYSTEM,
      prompt: quizPrompt({ notes, count: clamp(count, QUIZ_COUNT) }),
      jsonSchema: QUIZ_SCHEMA,
      signal
    })
    const questions = readQuizAnswer(result.json, notes.map((n) => n.id))
    if (questions.length === 0) throw new Error('The AI did not return any usable questions. Please try again.')
    return { title: `Quiz: ${title}`, questions }
  }
}
