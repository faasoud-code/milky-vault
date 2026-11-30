// Answers the window's study requests (flashcards and quizzes). Called once from index.ts.
import { ipcMain } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import { IPC } from '@shared/api'
import type { StudyKind, StudyScope } from '@shared/study'
import type { AiService } from '../ai/AiService'
import { AiError } from '../ai/provider'
import type { VaultSource } from '../vault/service'
import { StudyProgress } from './progress'
import { StudyTools } from './study'

const str = (v: unknown, max = 1000) => String(v ?? '').slice(0, max)

function readScope(v: unknown): StudyScope {
  const s = v as Partial<StudyScope> | undefined
  const id = str(s?.id)
  if (!id) throw new Error('Choose a note or a subject first.')
  return s?.kind === 'subject' ? { kind: 'subject', id } : { kind: 'note', id }
}
const readKind = (v: unknown): StudyKind => (v === 'quiz' ? 'quiz' : 'flashcards')

export function setupStudy(opts: { ai: AiService; db: DatabaseSync; source: VaultSource }): void {
  const progress = new StudyProgress(opts.db)
  const tools = new StudyTools({ ai: opts.ai, source: opts.source, progress })

  // Running requests, so the window can cancel them.
  const running = new Map<string, AbortController>()
  async function cancellable<T>(requestId: unknown, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const id = str(requestId, 100)
    const controller = new AbortController()
    running.set(id, controller)
    try {
      return await work(controller.signal)
    } catch (err) {
      if (err instanceof AiError && err.kind === 'cancelled') throw new Error('Stopped.')
      throw err
    } finally {
      running.delete(id)
    }
  }

  ipcMain.handle(IPC.studyPrepare, (_e, scope: unknown, kind: unknown, count: unknown) =>
    tools.prepare(readScope(scope), readKind(kind), Number(count))
  )
  ipcMain.handle(IPC.studyDecks, () => tools.decks())
  ipcMain.handle(IPC.studyDeck, (_e, id: unknown) => tools.deck(str(id)))
  ipcMain.handle(IPC.studyMakeCards, (_e, requestId: unknown, scope: unknown, count: unknown) =>
    cancellable(requestId, (signal) => tools.makeCards(readScope(scope), Number(count), signal))
  )
  ipcMain.handle(IPC.studyQuiz, (_e, requestId: unknown, scope: unknown, count: unknown) =>
    cancellable(requestId, (signal) => tools.makeQuiz(readScope(scope), Number(count), signal))
  )
  ipcMain.handle(IPC.studyCancel, (_e, requestId: unknown) => running.get(str(requestId, 100))?.abort())
  ipcMain.handle(IPC.studyReview, (_e, key: unknown, knewIt: unknown) => progress.review(str(key, 64), knewIt === true))
}
