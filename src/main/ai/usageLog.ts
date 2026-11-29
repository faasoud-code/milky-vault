// Every AI call is written down here (time, Pro or API, model, feature, tokens, cost),
// so the usage badge and the Usage page always know exactly what you used.
import type { DatabaseSync } from 'node:sqlite'
import type { AiFeature, AiSource, ApiUsageDetails, UsageRecord, UsageSummary } from '@shared/ai'

/** Start of today, of this week (Monday) and of this month, in your local time. */
export function periodStarts(now = new Date()): { today: number; week: number; month: number } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const week = new Date(today)
  week.setDate(today.getDate() - ((today.getDay() + 6) % 7)) // back to Monday
  const month = new Date(now.getFullYear(), now.getMonth(), 1)
  return { today: today.getTime(), week: week.getTime(), month: month.getTime() }
}

interface Row {
  time: number
  backend: string
  model: string
  feature: string
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  cost_usd: number
  api_equivalent_usd: number
  ok: number
  error: string | null
}

const toRecord = (r: Row): UsageRecord => ({
  time: r.time,
  backend: r.backend as AiSource,
  model: r.model,
  feature: r.feature as AiFeature,
  inputTokens: r.input_tokens,
  outputTokens: r.output_tokens,
  cacheReadTokens: r.cache_read_tokens,
  cacheWriteTokens: r.cache_write_tokens,
  costUsd: r.cost_usd,
  apiEquivalentUsd: r.api_equivalent_usd,
  ok: r.ok === 1,
  error: r.error ?? undefined
})

export class UsageLog {
  constructor(private db: DatabaseSync) {}

  record(r: UsageRecord): void {
    this.db
      .prepare(
        `INSERT INTO usage (time, backend, model, feature, input_tokens, output_tokens, cache_read_tokens,
          cache_write_tokens, cost_usd, api_equivalent_usd, ok, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        r.time,
        r.backend,
        r.model,
        r.feature,
        r.inputTokens,
        r.outputTokens,
        r.cacheReadTokens,
        r.cacheWriteTokens,
        r.costUsd,
        r.apiEquivalentUsd,
        r.ok ? 1 : 0,
        r.error ?? null
      )
  }

  /** Totals for one backend ('pro' or 'api'). Only successful requests count as requests. */
  summary(backend: AiSource, now = new Date()): UsageSummary {
    const starts = periodStarts(now)
    const totals = (since: number) => {
      const row = this.db
        .prepare(
          `SELECT COUNT(*) AS requests, COALESCE(SUM(cost_usd), 0) AS cost,
             COALESCE(SUM(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens), 0) AS tokens
           FROM usage WHERE backend = ? AND ok = 1 AND time >= ?`
        )
        .get(backend, since) as { requests: number; cost: number; tokens: number }
      return { requests: row.requests, costUsd: row.cost, tokens: row.tokens }
    }
    const byFeature = (since: number) =>
      (
        this.db
          .prepare(
            `SELECT feature, COUNT(*) AS requests,
               COALESCE(SUM(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens), 0) AS tokens
             FROM usage WHERE backend = ? AND ok = 1 AND time >= ? GROUP BY feature ORDER BY requests DESC`
          )
          .all(backend, since) as Array<{ feature: AiFeature; requests: number; tokens: number }>
      ).map((r) => ({ feature: r.feature, requests: r.requests, tokens: r.tokens }))
    const recent = (
      this.db.prepare('SELECT * FROM usage WHERE backend = ? ORDER BY time DESC LIMIT 15').all(backend) as unknown as Row[]
    ).map(toRecord)

    return {
      today: totals(starts.today),
      week: totals(starts.week),
      month: totals(starts.month),
      allTime: totals(0),
      byFeatureToday: byFeature(starts.today),
      byFeatureWeek: byFeature(starts.week),
      recent,
      api: backend === 'api' ? this.apiDetails(now) : undefined
    }
  }

  /** Dollars spent on the API since a moment in time (for the budget and the credit balance). */
  apiSpendSince(since: number): number {
    const row = this.db
      .prepare("SELECT COALESCE(SUM(cost_usd), 0) AS cost FROM usage WHERE backend = 'api' AND time >= ?")
      .get(since) as { cost: number }
    return row.cost
  }

  /** The dollar views of the Usage page's API section. Credit/official numbers are added by AiService. */
  private apiDetails(now: Date): ApiUsageDetails {
    const { month } = periodStarts(now)
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime()
    const rows = this.db
      .prepare("SELECT time, cost_usd FROM usage WHERE backend = 'api' AND ok = 1 AND time >= ?")
      .all(dayStart) as Array<{ time: number; cost_usd: number }>
    const dayKey = (t: number) => {
      const d = new Date(t)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const perDay = new Map<string, { costUsd: number; requests: number }>()
    for (let i = 0; i < 30; i++) {
      perDay.set(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29 + i).getTime()), { costUsd: 0, requests: 0 })
    }
    for (const r of rows) {
      const entry = perDay.get(dayKey(r.time))
      if (entry) {
        entry.costUsd += r.cost_usd
        entry.requests++
      }
    }
    const group = (column: 'model' | 'feature') =>
      this.db
        .prepare(
          `SELECT ${column} AS key, COALESCE(SUM(cost_usd), 0) AS cost, COUNT(*) AS requests
           FROM usage WHERE backend = 'api' AND ok = 1 AND time >= ? GROUP BY ${column} ORDER BY cost DESC`
        )
        .all(month) as Array<{ key: string; cost: number; requests: number }>
    const mostExpensive = (
      this.db
        .prepare("SELECT * FROM usage WHERE backend = 'api' AND ok = 1 AND time >= ? ORDER BY cost_usd DESC LIMIT 5")
        .all(dayStart) as unknown as Row[]
    ).map(toRecord)
    return {
      allTimeUsd: this.apiSpendSince(0),
      perDay: [...perDay.entries()].map(([day, v]) => ({ day, ...v })),
      byModelMonth: group('model').map((r) => ({ model: r.key, costUsd: r.cost, requests: r.requests })),
      byFeatureMonth: group('feature').map((r) => ({ feature: r.key as AiFeature, costUsd: r.cost, requests: r.requests })),
      mostExpensive,
      creditRemainingUsd: null
    }
  }
}
