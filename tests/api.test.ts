import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// The app's keychain code imports Electron; the tests don't need it.
vi.mock('electron', () => ({ app: {}, safeStorage: {} }))

import { sourceLabel } from '../src/shared/ai'
import { openAppDb } from '../src/main/appDb'
import { AiService } from '../src/main/ai/AiService'
import { UsageTotals } from '../src/main/ai/apiProvider'
import { costUsd, estimateTokens } from '../src/main/ai/pricing'
import { AiError, type AiProvider, type AiRequest, type AiResult } from '../src/main/ai/provider'
import { runVaultTool } from '../src/main/ai/vaultTools'
import { SettingsStore } from '../src/main/settings'
import type { SearchIndex } from '../src/main/search/SearchIndex'

const zero = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 }

describe('API prices', () => {
  it('uses the price table (per million tokens)', () => {
    expect(costUsd('claude-opus-5-5', { ...zero, inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBeCloseTo(24)
    expect(costUsd('claude-sonnet-5-5', { ...zero, inputTokens: 1_000_000, cacheReadTokens: 1_000_000 })).toBeCloseTo(2.1)
    expect(costUsd('claude-haiku-5-5', { ...zero, inputTokens: 10_000, outputTokens: 1_000 })).toBeCloseTo(0.0015)
  })
  it('charges cache writes at 1.25x (5 min) and 2x (1 hour) the input price', () => {
    expect(costUsd('claude-opus-5-5', { ...zero, cacheWrite5mTokens: 1_000_000 })).toBeCloseTo(5)
    expect(costUsd('claude-opus-5-5', { ...zero, cacheWrite1hTokens: 1_000_000 })).toBeCloseTo(8)
  })
  it('uses Haiku long-prompt prices above 100K tokens, and Opus prices for unknown models', () => {
    expect(costUsd('claude-haiku-5-5', { ...zero, inputTokens: 200_000 })).toBeCloseTo(0.1)
    expect(costUsd('claude-mystery-9', { ...zero, inputTokens: 1_000_000 })).toBeCloseTo(4)
    expect(estimateTokens(3500)).toBe(1000)
  })
  it('prices each step of an answer by the model that ran it (fallbacks)', () => {
    const totals = new UsageTotals()
    totals.add({
      model: 'claude-opus-4-8',
      usage: {
        input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null,
        iterations: [
          { type: 'message', model: 'claude-opus-5-5', input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
          { type: 'fallback_message', model: 'claude-opus-4-8', input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null }
        ]
      }
    } as never)
    expect(totals.usd).toBeCloseTo(9) // $4 on Opus 5.5 + $5 on Opus 4.8
    expect(totals.tokens.inputTokens).toBe(2_000_000)
  })
})

/** A fake backend that "costs" a fixed amount per request. */
class FakeBackend implements AiProvider {
  calls = 0
  constructor(readonly source: 'pro' | 'api', private usd: number) {}
  async health() {
    return { installed: true, loggedIn: true }
  }
  async run(req: AiRequest): Promise<AiResult> {
    this.calls++
    void req
    return { text: 'ok', model: this.source === 'api' ? 'claude-haiku-5-5' : 'claude-opus-5-5', inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: this.usd, apiEquivalentUsd: this.usd }
  }
}

describe('routing, budget and the Pro limit switch', () => {
  let dir: string
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'milky-api-'))
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  function setup(name: string) {
    const db = openAppDb(':memory:')
    const settings = new SettingsStore(join(dir, `${name}.json`))
    const pro = new FakeBackend('pro', 0)
    const api = new FakeBackend('api', 0.3)
    const warnings: number[] = []
    const ai = new AiService(db, settings, { pro, api }, { status: () => undefined, usage: () => undefined, budget: (w) => warnings.push(w.level) })
    return { ai, settings, pro, api, warnings }
  }
  const chat = { feature: 'chat' as const, tier: 'chat' as const, system: 's', prompt: 'p' }
  const tag = { feature: 'tagging' as const, tier: 'background' as const, system: 's', prompt: 'p' }

  it('"Pro + API": chat on Pro, background on the API', async () => {
    const { ai, settings, pro, api } = setup('mixed')
    settings.update({ apiForBackground: true })
    await ai.run(chat)
    await ai.run(tag)
    expect([pro.calls, api.calls]).toEqual([1, 1])
    expect(sourceLabel(settings.get())).toBe('Pro + API')
    expect(ai.usageSummary('api').month.costUsd).toBeCloseTo(0.3)
    expect(ai.usageSummary('pro').month.costUsd).toBe(0)
  })

  it('warns at 50%, 80%, 100% of the budget, once each, then pauses the API', async () => {
    const { ai, settings, warnings, api } = setup('budget')
    settings.update({ source: 'api', monthlyBudgetUsd: 1, pauseApiAtBudget: true })
    await ai.run(chat) // $0.30
    expect(warnings).toEqual([])
    await ai.run(chat) // $0.60
    expect(warnings).toEqual([0.5])
    await ai.run(chat) // $0.90
    expect(warnings).toEqual([0.5, 0.8])
    await ai.run(chat) // $1.20
    expect(warnings).toEqual([0.5, 0.8, 1])
    await expect(ai.run(chat)).rejects.toMatchObject({ kind: 'budget' })
    expect(api.calls).toBe(4)
    settings.update({ pauseApiAtBudget: false })
    await ai.run(chat) // allowed again, but no repeated warning
    expect(warnings).toEqual([0.5, 0.8, 1])
  })

  it('subtracts spending from the credit you typed in', async () => {
    const { ai, settings } = setup('credit')
    settings.update({ source: 'api', creditBalanceUsd: 10, creditSetAt: Date.now() - 1000 })
    await ai.run(chat)
    expect(ai.usageSummary('api').api?.creditRemainingUsd).toBeCloseTo(9.7)
  })

  it('never switches to the API by itself, but switches back to Pro after a limit reset', async () => {
    const { ai, settings, pro, api } = setup('limit')
    pro.run = async () => {
      throw new AiError('limit', 'Pro limit.', Date.now() + 60_000)
    }
    await expect(ai.run(chat)).rejects.toMatchObject({ kind: 'limit' })
    await expect(ai.run(chat)).rejects.toMatchObject({ kind: 'limit' })
    expect(api.calls).toBe(0)
    // The user clicks "use the API until the reset" (here: a reset that is already over).
    settings.update({ source: 'api', returnToProAt: Date.now() - 1 })
    expect(ai.sourceFor('chat')).toBe('pro')
    expect(settings.get().returnToProAt).toBeNull()
  })

  it('estimates cost before big requests', () => {
    const { ai, settings } = setup('estimate')
    expect(ai.estimate('chat', 400_000).costUsd).toBeUndefined() // Pro: no dollars
    expect(ai.estimate('chat', 400_000).large).toBe(true)
    settings.update({ source: 'api' })
    const e = ai.estimate('chat', 35_000)
    expect(e.costUsd).toBeGreaterThan(0.04)
    expect(e.large).toBe(false)
  })
})

describe('read-only vault tools', () => {
  let vault: string
  const search = { search: async () => [{ id: 'school/a.md', title: 'A', snippet: 'about \u0002cells\u0003', subject: 'school', match: 'words', score: 1 }] } as unknown as SearchIndex
  beforeAll(async () => {
    vault = await mkdtemp(join(tmpdir(), 'milky-tools-'))
    await mkdir(join(vault, 'school'))
    await writeFile(join(vault, 'school/a.md'), '# A\ncells')
    await writeFile(join(vault, 'secret.txt'), 'no')
  })
  afterAll(() => rm(vault, { recursive: true, force: true }))

  it('reads notes inside the vault only', async () => {
    expect(await runVaultTool(vault, search, 'read_note', { path: 'school/a.md' })).toMatchObject({ isError: false, content: '# A\ncells' })
    for (const path of ['../etc/passwd', '/etc/passwd.md', 'secret.txt', '../../x.md', 42]) {
      expect((await runVaultTool(vault, search, 'read_note', { path })).isError).toBe(true)
    }
  })
  it('searches and lists', async () => {
    expect((await runVaultTool(vault, search, 'search_notes', { query: 'cells' })).content).toBe('- school/a.md | A\n  about cells')
    expect((await runVaultTool(vault, search, 'list_notes', { folder: 'school' })).content).toBe('school/a.md')
    expect((await runVaultTool(vault, search, 'list_notes', { folder: '../x' })).isError).toBe(true)
    expect((await runVaultTool(vault, search, 'delete_note', {})).isError).toBe(true)
  })
})
