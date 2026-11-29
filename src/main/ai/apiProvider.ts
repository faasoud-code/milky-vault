// Backend 2 (optional): the Anthropic API with your own API key. Costs money per request,
// so every answer's token usage is turned into dollars (see pricing.ts) and logged.
import Anthropic from '@anthropic-ai/sdk'
import type { AiHealth, AiSettings } from '@shared/ai'
import type { SearchIndex } from '../search/SearchIndex'
import type { SecretStore } from '../secrets'
import { costUsd, type TokenUsage } from './pricing'
import { AiError, type AiProvider, type AiRequest, type AiResult } from './provider'
import { runVaultTool, VAULT_TOOLS } from './vaultTools'

const MAX_TOOL_ROUNDS = 10
/** Models that support the API's server-side fallback when they decline a request. */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5'])

const NO_KEY = 'No Anthropic API key is saved yet. Add one in Settings → AI source.'

/** Adds up tokens and dollars over all the steps of one request (tool rounds, fallbacks). */
export class UsageTotals {
  tokens: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 }
  usd = 0

  add(message: Anthropic.Beta.BetaMessage): void {
    const u = message.usage
    // Each step (and each fallback model) is priced at its own model's rates when the API lists them.
    const parts = (u.iterations ?? []).filter(
      (i): i is Extract<typeof i, { input_tokens: number }> => typeof (i as { input_tokens?: unknown }).input_tokens === 'number'
    )
    const items = parts.length
      ? parts.map((p) => ({ model: ('model' in p && p.model) || message.model, usage: p }))
      : [{ model: message.model, usage: u }]
    for (const { model, usage } of items) {
      const write1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0
      const writeTotal = usage.cache_creation_input_tokens ?? 0
      const t: TokenUsage = {
        inputTokens: usage.input_tokens ?? 0,
        outputTokens: usage.output_tokens ?? 0,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        cacheWrite1hTokens: write1h,
        cacheWrite5mTokens: Math.max(0, writeTotal - write1h)
      }
      this.usd += costUsd(String(model), t)
      for (const k of Object.keys(t) as Array<keyof TokenUsage>) this.tokens[k] += t[k]
    }
  }
}

export class ApiProvider implements AiProvider {
  readonly source = 'api' as const
  private client: Anthropic | null = null
  private clientKey: string | null = null

  constructor(
    private secrets: SecretStore,
    private settings: () => AiSettings,
    private vaultDir: string,
    private search: SearchIndex
  ) {}

  private async getClient(): Promise<Anthropic> {
    const key = await this.secrets.get('anthropic-api-key')
    if (!key) throw new AiError('not-logged-in', NO_KEY)
    if (!this.client || this.clientKey !== key) {
      this.client = new Anthropic({ apiKey: key, maxRetries: 2 })
      this.clientKey = key
    }
    return this.client
  }

  async health(): Promise<AiHealth> {
    const key = await this.secrets.get('anthropic-api-key')
    return key ? { installed: true, loggedIn: true, plan: 'api' } : { installed: true, loggedIn: false, problem: NO_KEY }
  }

  /** Checks a key before saving it (listing models is free). */
  static async validateKey(key: string): Promise<void> {
    try {
      await new Anthropic({ apiKey: key, maxRetries: 1 }).models.list({ limit: 1 })
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
        throw new Error('This API key was refused by Anthropic. Copy it again from console.anthropic.com → API keys.')
      }
      throw new Error(`Could not check the key: ${(err as Error).message}`)
    }
  }

  async run(req: AiRequest): Promise<AiResult> {
    const s = this.settings()
    const model = req.tier === 'chat' ? s.apiChatModel : s.apiBackgroundModel
    const client = await this.getClient()
    const totals = new UsageTotals()
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: req.prompt }]
    const useTools = !!req.readVault

    try {
      for (let round = 0; ; round++) {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: req.jsonSchema ? 4000 : 16000,
            system: req.system,
            messages,
            cache_control: { type: 'ephemeral' }, // re-sent rounds of one question reuse the cache
            output_config: {
              effort: req.tier === 'chat' ? 'medium' : 'low',
              ...(req.jsonSchema ? { format: { type: 'json_schema', schema: req.jsonSchema as Record<string, unknown> } } : {})
            },
            ...(useTools ? { tools: VAULT_TOOLS } : {}),
            // If the model declines (safety filter), the API lets a fallback model finish the answer.
            ...(FALLBACK_MODELS.has(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {})
          },
          { signal: req.signal }
        )
        stream.on('text', (delta) => req.onProgress?.({ type: 'text', delta }))
        const message = await stream.finalMessage()
        totals.add(message)

        if (message.stop_reason === 'refusal') {
          throw new AiError('failed', 'Claude declined this request (safety filter). Try asking differently.')
        }
        const toolCalls = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
        if (!useTools || toolCalls.length === 0 || message.stop_reason !== 'tool_use') {
          const text = message.content
            .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
            .map((b) => b.text)
            .join('')
          return this.result(text, req.jsonSchema ? parseJson(text) : undefined, message.model, totals)
        }
        if (round >= MAX_TOOL_ROUNDS) {
          throw new AiError('failed', 'The AI kept looking through notes for too long; please ask a more specific question.')
        }

        // Run the read-only tools and send the results back.
        messages.push({ role: 'assistant', content: message.content })
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
        for (const call of toolCalls) {
          const outcome = await runVaultTool(this.vaultDir, this.search, call.name, call.input)
          req.onProgress?.({ type: 'tool', description: outcome.description })
          results.push({ type: 'tool_result', tool_use_id: call.id, content: outcome.content, is_error: outcome.isError })
        }
        messages.push({ role: 'user', content: results })
      }
    } catch (err) {
      throw toAiError(err, totals)
    }
  }

  private result(text: string, json: unknown, model: string, totals: UsageTotals): AiResult {
    return {
      text,
      json,
      model,
      inputTokens: totals.tokens.inputTokens,
      outputTokens: totals.tokens.outputTokens,
      cacheReadTokens: totals.tokens.cacheReadTokens,
      cacheWriteTokens: totals.tokens.cacheWrite5mTokens + totals.tokens.cacheWrite1hTokens,
      costUsd: totals.usd,
      apiEquivalentUsd: totals.usd
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Turns SDK errors into friendly AiErrors (most specific first). */
function toAiError(err: unknown, totals: UsageTotals): AiError {
  const e = classify(err)
  e.costUsd = totals.usd // what was already spent before the error is still logged
  return e
}

function classify(err: unknown): AiError {
  if (err instanceof AiError) return err
  if (err instanceof Anthropic.APIUserAbortError) return new AiError('cancelled', 'Stopped.')
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new AiError('not-logged-in', 'Anthropic refused the API key. Check it in Settings → AI source.')
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new AiError('limit', 'The Anthropic API is busy for your account right now (rate limit). It will try again in a minute.', Date.now() + 60_000)
  }
  if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) {
    return new AiError('budget', 'Your Anthropic API credit is used up. Add credit at console.anthropic.com → Billing.')
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new AiError('failed', 'Could not reach the Anthropic API. Check your internet connection.')
  }
  if (err instanceof Anthropic.APIError) return new AiError('failed', `Anthropic API error ${err.status ?? ''}: ${err.message}`.trim())
  return new AiError('failed', (err as Error)?.message ?? String(err))
}
