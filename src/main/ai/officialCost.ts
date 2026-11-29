// Optional: Anthropic's own record of your API costs, from the Usage & Cost Analytics API.
// Needs an Admin API key (sk-ant-admin...). Fetched every 15 minutes and shown next to the
// app's own estimate. Anthropic's data runs 4-24 hours behind, so the app's estimate is the live one.
import Anthropic from '@anthropic-ai/sdk'
import type { DatabaseSync } from 'node:sqlite'
import type { OfficialCost } from '@shared/ai'
import { kvSet } from '../appDb'
import type { SecretStore } from '../secrets'

const EVERY_MS = 15 * 60_000

/** Start of this month in UTC, as Anthropic counts it (never before the API's earliest date). */
function monthStartUtc(now = new Date()): string {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const earliest = new Date('2026-01-01T00:00:00Z')
  return (start < earliest ? earliest : start).toISOString()
}

export async function fetchMonthCost(adminKey: string): Promise<{ monthUsd: number; dataUntil: string | null }> {
  const client = new Anthropic({ apiKey: adminKey, maxRetries: 1 })
  const page = await client.beta.organization.analytics.cost.list({ starting_at: monthStartUtc(), limit: 1000 })
  let cents = 0
  for await (const item of page) cents += Number(item.cost.amount) || 0 // amounts are in cents, as text
  return { monthUsd: cents / 100, dataUntil: page.data_refreshed_at ?? null }
}

export class OfficialCostSync {
  private timer: NodeJS.Timeout | undefined

  constructor(
    private db: DatabaseSync,
    private secrets: SecretStore,
    private onChange: () => void
  ) {}

  start(): void {
    clearInterval(this.timer)
    this.timer = setInterval(() => void this.refresh(), EVERY_MS)
    this.timer.unref()
    void this.refresh()
  }

  async refresh(): Promise<void> {
    const key = await this.secrets.get('anthropic-admin-key')
    if (!key) return
    let value: OfficialCost
    try {
      value = { ...(await fetchMonthCost(key)), fetchedAt: Date.now() }
    } catch (err) {
      const message =
        err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError
          ? 'The Admin key was refused. It must be an Admin API key (sk-ant-admin…).'
          : (err as Error).message
      value = { monthUsd: 0, dataUntil: null, fetchedAt: Date.now(), error: message }
    }
    kvSet(this.db, 'officialCost', value)
    this.onChange()
  }
}
