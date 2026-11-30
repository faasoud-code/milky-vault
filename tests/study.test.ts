import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AiService } from '../src/main/ai/AiService'
import type { AiProvider, AiRequest, AiResult } from '../src/main/ai/provider'
import { openAppDb } from '../src/main/appDb'
import { SettingsStore } from '../src/main/settings'
import { appendCards, buildDeckBody, cardKey, nextReview, parseCards, TOP_BOX } from '../src/main/study/cards'
import { StudyProgress } from '../src/main/study/progress'
import { deckIdFor, readCardsAnswer, readQuizAnswer, StudyTools } from '../src/main/study/study'
import { FileVault } from '../src/main/vault/service'

describe('flashcards in Markdown', () => {
  it('reads "question :: answer" lines and skips everything else', () => {
    const body = `# Deck\n\nMade from [[a]]. Some text: not a card.\n\nWann begann die Revolution? :: 1789\n- Wat is fotosynthese? :: Planten maken suiker met licht\n\n\`\`\`\ncode :: not a card\n\`\`\`\nWann begann die Revolution? :: duplicate\n:: no question`
    const cards = parseCards(body)
    expect(cards.map((c) => [c.front, c.back])).toEqual([
      ['Wann begann die Revolution?', '1789'],
      ['Wat is fotosynthese?', 'Planten maken suiker met licht']
    ])
  })

  it('writes a deck that reads back the same, and the intro line is not a card', () => {
    const body = buildDeckBody('Flashcards: X', ['x'], [{ front: 'Q1\nmore', back: 'A :: B' }])
    expect(parseCards(body)).toEqual([{ key: cardKey('Q1 more'), front: 'Q1 more', back: 'A : B' }])
  })

  it('adds only new questions to a deck', () => {
    const body = buildDeckBody('D', [], [{ front: 'Q1', back: 'A1' }])
    const next = appendCards(body, [{ front: 'q1 ', back: 'other' }, { front: 'Q2', back: 'A2' }])
    expect(next.added).toBe(1)
    expect(parseCards(next.body).map((c) => c.front)).toEqual(['Q1', 'Q2'])
  })

  it('moves cards up a box when known and back to the start when not', () => {
    const now = 1_000_000
    expect(nextReview(0, true, now)).toEqual({ box: 1, due: now + 86_400_000 })
    expect(nextReview(TOP_BOX, true, now).box).toBe(TOP_BOX)
    expect(nextReview(3, false, now)).toEqual({ box: 0, due: now })
  })

  it('remembers progress in the database', () => {
    const progress = new StudyProgress(openAppDb(':memory:'))
    const [card] = parseCards('Q :: A')
    expect(progress.withState([card])[0]).toMatchObject({ box: 0, due: 0 })
    progress.review(card.key, true, 5)
    progress.review(card.key, true, 6)
    expect(progress.withState([card])[0].box).toBe(2)
  })
})

describe('reading the AI study answers', () => {
  it('keeps only proper cards', () => {
    expect(readCardsAnswer({ cards: [{ front: 'Q', back: 'A' }, { front: '', back: 'x' }, { front: 'q', back: 'dup' }] })).toEqual([
      { front: 'Q', back: 'A' }
    ])
    expect(readCardsAnswer('nonsense')).toEqual([])
  })

  it('shuffles quiz answers but keeps track of the right one', () => {
    const json = {
      questions: [
        { question: 'Capital of France?', choices: ['Paris', 'Rome', 'Berlin', 'Madrid'], answer: 0, explanation: 'In the note.', source: 2 },
        { question: 'Broken', choices: ['a'], answer: 3, explanation: '', source: 1 }
      ]
    }
    let seed = 3
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const [q, ...rest] = readQuizAnswer(json, ['a.md', 'b.md'], random)
    expect(rest).toEqual([])
    expect(q.choices[q.answer]).toBe('Paris')
    expect([...q.choices].sort()).toEqual(['Berlin', 'Madrid', 'Paris', 'Rome'])
    expect(q.source).toBe('b.md')
  })

  it('puts decks next to their note or in the subject folder', () => {
    expect(deckIdFor({ kind: 'note', id: 'school/history/revolution.md' })).toBe('school/history/revolution-flashcards.md')
    expect(deckIdFor({ kind: 'subject', id: 'school/history' })).toBe('school/history/history-flashcards.md')
    expect(deckIdFor({ kind: 'subject', id: 'general' })).toBe('flashcards.md')
  })
})

/** A fake AI that returns flashcards, so no real AI (and no Pro limits) is used. */
class CardsProvider implements AiProvider {
  readonly source = 'pro' as const
  calls: AiRequest[] = []
  async health() {
    return { installed: true, loggedIn: true }
  }
  async run(req: AiRequest): Promise<AiResult> {
    this.calls.push(req)
    const n = this.calls.length
    const json = { cards: [{ front: `Frage ${n}?`, back: `Antwort ${n}` }, { front: 'Wann begann die Revolution?', back: '1789' }] }
    return { text: '', json, model: 'fake', inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0, apiEquivalentUsd: 0 }
  }
}

describe('making flashcards in a vault', () => {
  let dir: string
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'milky-study-'))
    await mkdir(join(dir, 'school/history'), { recursive: true })
    await writeFile(join(dir, 'school/history/revolution.md'), '---\ntitle: Die Revolution\n---\nDie Revolution begann 1789 in Paris.\n')
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('saves a deck note next to the source, and adds new cards to it later', async () => {
    const db = openAppDb(':memory:')
    const fake = new CardsProvider()
    const ai = new AiService(db, new SettingsStore(join(dir, 'settings.json')), { pro: fake }, { status: () => undefined, usage: () => undefined })
    const tools = new StudyTools({ ai, source: new FileVault(dir), progress: new StudyProgress(db) })
    const scope = { kind: 'note' as const, id: 'school/history/revolution.md' }

    const prep = await tools.prepare(scope, 'flashcards', 10)
    expect(prep).toMatchObject({ notes: 1, truncated: false, existingDeck: undefined })
    expect(fake.calls[0]).toBeUndefined() // preparing never calls the AI

    const deck = await tools.makeCards(scope, 10)
    expect(deck.id).toBe('school/history/revolution-flashcards.md')
    expect(deck.cards).toBe(2)
    expect(fake.calls[0].prompt).toContain('Die Revolution begann 1789')
    expect(fake.calls[0].feature).toBe('study')
    const text = await readFile(join(dir, deck.id), 'utf8')
    expect(text).toContain('tags:\n  - flashcards')
    expect(text).toContain('[[revolution]]')

    const more = await tools.makeCards(scope, 10)
    expect(more.cards).toBe(3) // "Wann begann…" was already there
    expect(fake.calls[1].prompt).toContain('make DIFFERENT ones')
    expect((await tools.decks()).map((d) => d.id)).toEqual([deck.id])
    await expect(tools.prepare({ kind: 'note', id: deck.id }, 'quiz', 5)).rejects.toThrow(/deck already/)
  })
})
