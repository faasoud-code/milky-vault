// ─────────────────────────────────────────────────────────────────────────────
//  API PRICES (US dollars per 1 million tokens). Edit here when prices change.
//  Check the current prices at: https://platform.claude.com/docs/en/about-claude/pricing
//  (Your real bill is always on https://console.anthropic.com/settings/billing.)
//  Last checked: 2026-11-29.
// ─────────────────────────────────────────────────────────────────────────────

export interface ModelPrice {
  input: number
  output: number
  /** Reading from the prompt cache (much cheaper than normal input). */
  cacheRead: number
  /** Some models cost more for very long prompts. */
  longPrompt?: { aboveTokens: number; input: number; output: number; cacheRead: number }
}

export const API_PRICES: Record<string, ModelPrice> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-haiku-5-5': {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    longPrompt: { aboveTokens: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05 }
  },
  // Possible stand-ins when a model declines and the API's fallback finishes the answer:
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5 }
}

/** Writing to the prompt cache costs a bit more than normal input: x1.25 (5 minutes) or x2 (1 hour). */
export const CACHE_WRITE_5M_FACTOR = 1.25
export const CACHE_WRITE_1H_FACTOR = 2

/** Models you can pick in Settings for the API. */
export const API_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  /** Cache writes; split into 5-minute and 1-hour when known. */
  cacheWrite5mTokens: number
  cacheWrite1hTokens: number
}

/** The price of one request in dollars. Unknown models are priced like Opus (better to over- than underestimate). */
export function costUsd(model: string, u: TokenUsage): number {
  const base = API_PRICES[model] ?? API_PRICES[model.replace(/-\d{8}$/, '')] ?? API_PRICES['claude-opus-5-5']
  const promptTokens = u.inputTokens + u.cacheReadTokens + u.cacheWrite5mTokens + u.cacheWrite1hTokens
  const p = base.longPrompt && promptTokens > base.longPrompt.aboveTokens ? base.longPrompt : base
  const perToken = (perMillion: number) => perMillion / 1_000_000
  return (
    u.inputTokens * perToken(p.input) +
    u.outputTokens * perToken(p.output) +
    u.cacheReadTokens * perToken(p.cacheRead) +
    u.cacheWrite5mTokens * perToken(p.input * CACHE_WRITE_5M_FACTOR) +
    u.cacheWrite1hTokens * perToken(p.input * CACHE_WRITE_1H_FACTOR)
  )
}

/** Rough token count of text before sending it (about 3.5 characters per token for EN/NL/DE). */
export function estimateTokens(chars: number): number {
  return Math.ceil(chars / 3.5)
}
