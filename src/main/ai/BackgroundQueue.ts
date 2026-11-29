// Background AI work (like tagging new uploads) waits in a line and is done ONE at a time,
// so uploading 30 files doesn't use up your Pro limits in one go. You can pause it.
// The line is stored in app.db, so it survives closing the app.
import type { DatabaseSync } from 'node:sqlite'
import type { AiStatus } from '@shared/ai'
import type { SettingsStore } from '../settings'
import type { AiService } from './AiService'
import { AiError } from './provider'

export type TaskName = 'tag'
export type TaskHandler = (noteId: string, task: TaskName) => Promise<void>

const MAX_ATTEMPTS = 3
const PAUSE_BETWEEN_TASKS_MS = 1500

export class BackgroundQueue {
  private running: string | null = null
  private looping = false
  private wakeTimer: NodeJS.Timeout | undefined

  constructor(
    private db: DatabaseSync,
    private ai: AiService,
    private settings: SettingsStore,
    private handler: TaskHandler,
    private onChange: () => void
  ) {
    ai.setQueueInfo(() => this.info())
    settings.onChange(() => this.kick())
  }

  add(noteId: string, task: TaskName): void {
    this.db.prepare('INSERT OR IGNORE INTO ai_queue (note_id, task, added) VALUES (?, ?, ?)').run(noteId, task, Date.now())
    this.onChange()
    this.kick()
  }

  /** Gives tasks that failed too often another chance (at startup, or after "Check again"). */
  retryFailed(): void {
    this.db.prepare('UPDATE ai_queue SET attempts = 0 WHERE attempts >= ?').run(MAX_ATTEMPTS)
    this.kick()
  }

  /** When a note is renamed/moved, its waiting tasks follow it. */
  rename(oldId: string, newId: string): void {
    this.db.prepare('UPDATE OR IGNORE ai_queue SET note_id = ? WHERE note_id = ?').run(newId, oldId)
  }

  info(): AiStatus['queue'] {
    const { n } = this.db.prepare('SELECT COUNT(*) AS n FROM ai_queue WHERE attempts < ?').get(MAX_ATTEMPTS) as { n: number }
    return { waiting: n, running: this.running, paused: this.settings.get().backgroundPaused }
  }

  /** Starts working through the line (if not paused and not already busy). */
  kick(): void {
    if (this.looping) return
    this.looping = true
    this.loop().finally(() => {
      this.looping = false
      this.onChange()
    })
  }

  private wakeAt(time: number): void {
    clearTimeout(this.wakeTimer)
    this.wakeTimer = setTimeout(() => this.kick(), Math.max(1000, time - Date.now()))
  }

  private async loop(): Promise<void> {
    for (;;) {
      if (this.settings.get().backgroundPaused) return
      const blockedUntil = this.ai.backgroundBlockedUntil()
      if (blockedUntil) {
        this.wakeAt(blockedUntil + 60_000)
        return
      }
      const next = this.db
        .prepare('SELECT id, note_id, task FROM ai_queue WHERE attempts < ? ORDER BY added LIMIT 1')
        .get(MAX_ATTEMPTS) as { id: number; note_id: string; task: TaskName } | undefined
      if (!next) return

      this.running = next.note_id
      this.onChange()
      try {
        await this.handler(next.note_id, next.task)
        this.db.prepare('DELETE FROM ai_queue WHERE id = ?').run(next.id)
      } catch (err) {
        const e = err instanceof AiError ? err : new AiError('failed', (err as Error).message)
        if (e.kind === 'limit') {
          this.running = null
          continue // the limit check at the top schedules a retry after the reset
        }
        if (e.kind === 'not-installed' || e.kind === 'not-logged-in' || e.kind === 'budget') {
          this.running = null
          this.wakeAt(Date.now() + 10 * 60_000) // try again later; maybe you've logged in by then
          return
        }
        this.db
          .prepare('UPDATE ai_queue SET attempts = attempts + 1, last_error = ? WHERE id = ?')
          .run(e.message.slice(0, 300), next.id)
        console.warn(`[ai-queue] ${next.task} ${next.note_id} failed:`, e.message)
      } finally {
        this.running = null
        this.onChange()
      }
      await new Promise((r) => setTimeout(r, PAUSE_BETWEEN_TASKS_MS))
    }
  }
}
