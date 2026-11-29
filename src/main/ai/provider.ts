// The ONE contract every AI backend follows. Features (chat, tagging, study tools) only talk
// to this, so they don't care whether the answer comes from your Pro plan or the API.
import type { AiFeature, AiHealth, AiSource, ProLimits } from '@shared/ai'

export interface AiRequest {
  feature: AiFeature
  /** 'chat' uses your main model; 'background' uses the lighter, cheaper one. */
  tier: 'chat' | 'background'
  system: string
  prompt: string
  /** Ask for a JSON answer matching this schema. */
  jsonSchema?: object
  /** Let the AI open and search notes in the vault itself (read-only). */
  readVault?: boolean
  /** Live progress: pieces of the answer, or what the AI is looking at. */
  onProgress?(event: { type: 'text'; delta: string } | { type: 'tool'; description: string }): void
  signal?: AbortSignal
}

export interface AiResult {
  text: string
  json?: unknown
  model: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** What you paid for this request (0 on the Pro plan). */
  costUsd: number
  /** What it would have cost on the API, for comparison. */
  apiEquivalentUsd: number
  /** Usage windows reported along with the answer (Pro plan only). */
  limits?: ProLimits
}

export type AiErrorKind = 'not-installed' | 'not-logged-in' | 'limit' | 'budget' | 'cancelled' | 'failed'

/** An AI problem with a friendly message that can be shown as-is. */
export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly resetsAt?: number,
    /** Usage numbers that came with the refusal, if any. */
    readonly limits?: ProLimits,
    /** API dollars already spent before it failed (still logged). */
    public costUsd = 0
  ) {
    super(message)
  }
}

export interface AiProvider {
  readonly source: AiSource
  health(): Promise<AiHealth>
  run(request: AiRequest): Promise<AiResult>
}

/** Used where AI can't work at all (demo mode): explains why instead of failing strangely. */
export class OffProvider implements AiProvider {
  readonly source = 'pro' as const
  constructor(private reason: string) {}
  async health(): Promise<AiHealth> {
    return { installed: false, loggedIn: false, problem: this.reason }
  }
  async run(): Promise<AiResult> {
    throw new AiError('failed', this.reason)
  }
}
