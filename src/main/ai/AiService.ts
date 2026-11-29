// The AI "front desk": every feature asks this to run an AI request. It
//  - picks the backend you chose in Settings (Pro now, API in phase 5),
//  - checks Claude Code is installed and logged in,
//  - pauses AI features while a usage limit is reached (and resumes after the reset time),
//  - and logs every call for the usage tracker.
import type { DatabaseSync } from 'node:sqlite'
import type { AiHealth, AiSource, AiStatus, ProLimits } from '@shared/ai'
import { kvGet, kvSet } from '../appDb'
import type { SettingsStore } from '../settings'
import { AiError, type AiProvider, type AiRequest, type AiResult } from './provider'
import { UsageLog } from './usageLog'

const HEALTH_TTL_MS = 5 * 60_000
/** When a limit message has no reset time, try again after this long. */
const UNKNOWN_RESET_RETRY_MS = 15 * 60_000

interface LimitState {
  message: string
  resetsAt?: number
  since: number
}

export interface AiEvents {
  /** Something in the status changed (health, limit, queue). */
  status(): void
  /** A request finished and was logged. */
  usage(): void
}

export class AiService {
  readonly usage: UsageLog
  private health: { value: AiHealth; at: number } | null = null
  private limit: LimitState | null
  private queueInfo: () => AiStatus['queue'] = () => ({ waiting: 0, running: null, paused: false })

  constructor(
    private db: DatabaseSync,
    private settings: SettingsStore,
    private providers: Partial<Record<AiSource, AiProvider>>,
    private events: AiEvents
  ) {
    this.usage = new UsageLog(db)
    this.limit = kvGet<LimitState>(db, 'limit') ?? null
  }

  /** Lets the background queue report how busy it is. */
  setQueueInfo(info: () => AiStatus['queue']): void {
    this.queueInfo = info
  }

  private provider(): AiProvider {
    const source = this.settings.get().source
    const p = this.providers[source]
    if (!p) throw new AiError('failed', 'The Anthropic API backend is not set up yet (coming in phase 5). Choose “Pro” in Settings.')
    return p
  }

  async getHealth(force = false): Promise<AiHealth> {
    const fresh = this.health && Date.now() - this.health.at < HEALTH_TTL_MS && this.health.value.loggedIn
    if (!force && fresh) return this.health!.value
    const value = await this.provider()
      .health()
      .catch((e: Error) => ({ installed: false, loggedIn: false, problem: e.message }))
    const changed = JSON.stringify(value) !== JSON.stringify(this.health?.value)
    this.health = { value, at: Date.now() }
    if (changed) this.events.status()
    return value
  }

  /** The current limit pause, or null. Clears itself once the reset time has passed. */
  activeLimit(): LimitState | null {
    if (!this.limit) return null
    const until = this.limit.resetsAt ?? this.limit.since + UNKNOWN_RESET_RETRY_MS
    if (Date.now() >= until) {
      this.limit = null
      kvSet(this.db, 'limit', null)
      this.events.status()
      return null
    }
    return this.limit
  }

  async status(): Promise<AiStatus> {
    const limit = this.activeLimit()
    return {
      source: this.settings.get().source,
      health: await this.getHealth(),
      limitReached: limit ? { message: limit.message, resetsAt: limit.resetsAt } : undefined,
      limits: kvGet<ProLimits>(this.db, 'proLimits'),
      queue: this.queueInfo()
    }
  }

  /** Runs one AI request through the chosen backend. Throws AiError with a friendly message. */
  async run(req: AiRequest): Promise<AiResult> {
    const source = this.settings.get().source
    const limit = this.activeLimit()
    if (limit) throw new AiError('limit', `${limit.message} AI features are paused until then.`, limit.resetsAt)

    const health = await this.getHealth()
    if (!health.installed) throw new AiError('not-installed', health.problem ?? 'Claude Code is not installed.')
    if (!health.loggedIn) throw new AiError('not-logged-in', health.problem ?? 'Claude Code is not logged in.')

    const started = Date.now()
    try {
      const result = await this.provider().run(req)
      if (result.limits) kvSet(this.db, 'proLimits', result.limits)
      this.usage.record({
        time: started,
        backend: source,
        model: result.model,
        feature: req.feature,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cacheReadTokens: result.cacheReadTokens,
        cacheWriteTokens: result.cacheWriteTokens,
        costUsd: result.costUsd,
        apiEquivalentUsd: result.apiEquivalentUsd,
        ok: true
      })
      this.events.usage()
      this.events.status()
      return result
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError('failed', (err as Error).message)
      if (e.limits) kvSet(this.db, 'proLimits', e.limits)
      if (e.kind === 'limit') {
        this.limit = { message: e.message, resetsAt: e.resetsAt, since: Date.now() }
        kvSet(this.db, 'limit', this.limit)
      }
      if (e.kind === 'not-installed' || e.kind === 'not-logged-in') this.health = null
      if (e.kind !== 'cancelled') {
        this.usage.record({
          time: started,
          backend: source,
          model: 'unknown',
          feature: req.feature,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costUsd: 0,
          apiEquivalentUsd: 0,
          ok: false,
          error: e.message.slice(0, 300)
        })
        this.events.usage()
      }
      this.events.status()
      throw e
    }
  }
}
