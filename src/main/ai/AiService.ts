// The AI "front desk": every feature asks this to run an AI request. It
//  - picks the backend: your Pro plan or the Anthropic API (and "Pro + API": chat on Pro, background on the API),
//  - checks the backend is ready (Claude Code logged in / API key saved),
//  - pauses a backend while its usage limit is reached, and the API when your monthly budget is used up,
//  - logs every call (with its cost) for the usage tracker, and warns at 50%, 80% and 100% of your budget.
// It never switches you to the paid API by itself. It does switch back to the free Pro plan after a
// Pro limit reset, if you had switched to the API only to get past that limit.
import type { DatabaseSync } from 'node:sqlite'
import { sourceLabel, type AiEstimate, type AiHealth, type AiSource, type AiStatus, type OfficialCost, type ProLimits, type UsageSummary } from '@shared/ai'
import { kvGet, kvSet } from '../appDb'
import type { SecretStore } from '../secrets'
import type { SettingsStore } from '../settings'
import { costUsd, estimateTokens } from './pricing'
import { AiError, type AiProvider, type AiRequest, type AiResult } from './provider'
import { periodStarts, UsageLog } from './usageLog'

const HEALTH_TTL_MS = 5 * 60_000
/** When a limit message has no reset time, try again after this long. */
const UNKNOWN_RESET_RETRY_MS = 15 * 60_000
/** Budget warnings at these fractions of the monthly budget. */
export const BUDGET_LEVELS = [0.5, 0.8, 1]
/** Ask before requests estimated above these. */
const LARGE_USD = 0.25
const LARGE_TOKENS = 60_000

interface LimitState {
  message: string
  resetsAt?: number
  since: number
}

export interface AiEvents {
  /** Something in the status changed (health, limit, queue, settings). */
  status(): void
  /** A request finished and was logged. */
  usage(): void
  /** API spending crossed 50%, 80% or 100% of the monthly budget. */
  budget?(info: { level: number; spentUsd: number; budgetUsd: number }): void
}

export class AiService {
  readonly usage: UsageLog
  private health = new Map<AiSource, { value: AiHealth; at: number }>()
  private limits = new Map<AiSource, LimitState | null>()
  private queueInfo: () => AiStatus['queue'] = () => ({ waiting: 0, running: null, paused: false })

  constructor(
    private db: DatabaseSync,
    private settings: SettingsStore,
    private providers: Partial<Record<AiSource, AiProvider>>,
    private events: AiEvents,
    private secrets?: SecretStore
  ) {
    this.usage = new UsageLog(db)
    // (Phase 4 stored the Pro limit under "limit".)
    this.limits.set('pro', kvGet<LimitState>(db, 'limit:pro') ?? kvGet<LimitState>(db, 'limit') ?? null)
    this.limits.set('api', kvGet<LimitState>(db, 'limit:api') ?? null)
  }

  /** Lets the background queue report how busy it is. */
  setQueueInfo(info: () => AiStatus['queue']): void {
    this.queueInfo = info
  }

  /** Which backend a request goes to. */
  sourceFor(tier: AiRequest['tier']): AiSource {
    this.maybeReturnToPro()
    const s = this.settings.get()
    if (s.source === 'api') return 'api'
    return s.apiForBackground && tier === 'background' ? 'api' : 'pro'
  }

  /** After a temporary switch to the API (because the Pro limit was reached), go back to Pro on time. */
  private maybeReturnToPro(): void {
    const s = this.settings.get()
    if (s.source === 'api' && s.returnToProAt && Date.now() >= s.returnToProAt) {
      this.settings.update({ source: 'pro', returnToProAt: null })
      this.events.status()
    }
  }

  private provider(source: AiSource): AiProvider {
    const p = this.providers[source]
    if (!p) throw new AiError('failed', source === 'api' ? 'The Anthropic API is not available.' : 'The Pro plan backend is not available.')
    return p
  }

  async getHealth(source: AiSource = this.settings.get().source, force = false): Promise<AiHealth> {
    const cached = this.health.get(source)
    if (!force && cached && Date.now() - cached.at < HEALTH_TTL_MS && cached.value.loggedIn) return cached.value
    let value: AiHealth
    try {
      value = await this.provider(source).health()
    } catch (e) {
      value = { installed: false, loggedIn: false, problem: (e as Error).message }
    }
    const changed = JSON.stringify(value) !== JSON.stringify(cached?.value)
    this.health.set(source, { value, at: Date.now() })
    if (changed) this.events.status()
    return value
  }

  /** Forget cached health (e.g. after saving an API key). */
  resetHealth(): void {
    this.health.clear()
  }

  /** The limit pause for a backend, or null. Clears itself once the reset time has passed. */
  activeLimit(source: AiSource = 'pro'): LimitState | null {
    this.maybeReturnToPro()
    const limit = this.limits.get(source)
    if (!limit) return null
    const until = limit.resetsAt ?? limit.since + UNKNOWN_RESET_RETRY_MS
    if (Date.now() >= until) {
      this.limits.set(source, null)
      kvSet(this.db, `limit:${source}`, null)
      if (source === 'pro') kvSet(this.db, 'limit', null)
      this.events.status()
      return null
    }
    return limit
  }

  /** True when any backend that background work could use is paused. */
  backgroundBlockedUntil(): number | null {
    const source = this.sourceFor('background')
    const limit = this.activeLimit(source)
    if (limit) return limit.resetsAt ?? limit.since + UNKNOWN_RESET_RETRY_MS
    if (source === 'api' && this.budgetState()?.paused) return Date.now() + 60 * 60_000
    return null
  }

  /** This month's API spending against the budget (undefined when no budget is set). */
  budgetState(): AiStatus['budget'] {
    const s = this.settings.get()
    if (!s.monthlyBudgetUsd) return undefined
    const spentUsd = this.usage.apiSpendSince(periodStarts().month)
    const reached = spentUsd >= s.monthlyBudgetUsd
    return { spentUsd, budgetUsd: s.monthlyBudgetUsd, reached, paused: reached && s.pauseApiAtBudget }
  }

  async status(): Promise<AiStatus> {
    const s = this.settings.get()
    const source = this.sourceFor('chat')
    const limit = this.activeLimit(source)
    return {
      source,
      label: sourceLabel(s),
      health: await this.getHealth(source),
      api: {
        keySet: !!(await this.secrets?.get('anthropic-api-key')),
        keyHint: (await this.secrets?.hint('anthropic-api-key')) ?? undefined,
        adminKeySet: !!(await this.secrets?.get('anthropic-admin-key')),
        keychainOk: (await this.secrets?.available()) ?? false
      },
      budget: this.budgetState(),
      limitReached: limit ? { message: limit.message, resetsAt: limit.resetsAt } : undefined,
      limits: kvGet<ProLimits>(this.db, 'proLimits'),
      queue: this.queueInfo()
    }
  }

  /** Usage numbers for the badge and the Usage page. */
  usageSummary(source: AiSource): UsageSummary {
    const summary = this.usage.summary(source)
    if (summary.api) {
      const s = this.settings.get()
      summary.api.creditRemainingUsd =
        s.creditBalanceUsd !== null && s.creditSetAt ? s.creditBalanceUsd - this.usage.apiSpendSince(s.creditSetAt) : null
      summary.api.official = kvGet<OfficialCost>(this.db, 'officialCost')
    }
    return summary
  }

  /** Rough size and cost of a request before running it, so big ones can be confirmed first. */
  estimate(tier: AiRequest['tier'], inputChars: number, expectedOutputTokens = 1500): AiEstimate {
    const source = this.sourceFor(tier)
    const s = this.settings.get()
    const inputTokens = estimateTokens(inputChars) + 1500 // + instructions
    const model =
      source === 'api' ? (tier === 'chat' ? s.apiChatModel : s.apiBackgroundModel) : tier === 'chat' ? s.proChatModel : s.proBackgroundModel
    const cost =
      source === 'api'
        ? costUsd(model, { inputTokens, outputTokens: expectedOutputTokens, cacheReadTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 })
        : undefined
    return {
      source,
      model,
      inputTokens,
      outputTokens: expectedOutputTokens,
      costUsd: cost,
      large: inputTokens > LARGE_TOKENS || (cost ?? 0) > LARGE_USD
    }
  }

  /** Runs one AI request through the right backend. Throws AiError with a friendly message. */
  async run(req: AiRequest): Promise<AiResult> {
    const source = this.sourceFor(req.tier)
    const limit = this.activeLimit(source)
    if (limit) throw new AiError('limit', `${limit.message} AI features are paused until then.`, limit.resetsAt)
    if (source === 'api' && this.budgetState()?.paused) {
      throw new AiError('budget', 'Your monthly API budget is used up, so API requests are paused. Raise the budget in Settings, or switch to Pro.')
    }

    const health = await this.getHealth(source)
    if (!health.installed) throw new AiError('not-installed', health.problem ?? 'Claude Code is not installed.')
    if (!health.loggedIn) throw new AiError('not-logged-in', health.problem ?? 'Not connected.')

    const started = Date.now()
    try {
      const result = await this.provider(source).run(req)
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
      if (source === 'api') this.checkBudgetWarnings()
      this.events.usage()
      this.events.status()
      return result
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError('failed', (err as Error).message)
      if (e.limits) kvSet(this.db, 'proLimits', e.limits)
      if (e.kind === 'limit') {
        const state = { message: e.message, resetsAt: e.resetsAt, since: Date.now() }
        this.limits.set(source, state)
        kvSet(this.db, `limit:${source}`, state)
      }
      if (e.kind === 'not-installed' || e.kind === 'not-logged-in') this.health.delete(source)
      if (e.kind !== 'cancelled' || e.costUsd > 0) {
        this.usage.record({
          time: started,
          backend: source,
          model: 'unknown',
          feature: req.feature,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costUsd: e.costUsd,
          apiEquivalentUsd: e.costUsd,
          ok: false,
          error: e.message.slice(0, 300)
        })
        if (source === 'api' && e.costUsd > 0) this.checkBudgetWarnings()
        this.events.usage()
      }
      this.events.status()
      throw e
    }
  }

  /** Sends a gentle warning the first time this month's spending passes 50%, 80% and 100%. */
  private checkBudgetWarnings(): void {
    const budget = this.budgetState()
    if (!budget) return
    const monthKey = `budgetWarned:${new Date().getFullYear()}-${new Date().getMonth() + 1}`
    const warned = kvGet<number>(this.db, monthKey) ?? 0
    const fraction = budget.spentUsd / budget.budgetUsd
    const level = [...BUDGET_LEVELS].reverse().find((l) => fraction >= l)
    if (level && level > warned) {
      kvSet(this.db, monthKey, level)
      this.events.budget?.({ level, spentUsd: budget.spentUsd, budgetUsd: budget.budgetUsd })
    }
  }
}
