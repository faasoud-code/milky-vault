// Backend 1 (default): your Claude Pro plan, through the Claude Code program.
// Costs nothing extra; it uses your normal Pro usage limits.
import { basename } from 'node:path'
import type { AiHealth, AiSettings } from '@shared/ai'
import { claudeHealth, READ_ONLY_TOOLS, runClaude } from './claudeCli'
import { limitFromErrorText, limitFromReport, limitsFromReport } from './limits'
import { AiError, type AiProvider, type AiRequest, type AiResult } from './provider'

/** Turns a tool call into a short human description ("Reading french-revolution.md"). */
function describeTool(name: string, input: Record<string, unknown>): string {
  const file = typeof input.file_path === 'string' ? basename(input.file_path) : ''
  const pattern = typeof input.pattern === 'string' ? input.pattern : ''
  if (name === 'Read') return `Reading ${file || 'a note'}`
  if (name === 'Grep') return `Searching notes for “${pattern}”`
  if (name === 'Glob') return 'Looking through folders'
  return `Using ${name}`
}

export class ProProvider implements AiProvider {
  readonly source = 'pro' as const

  constructor(
    private vaultDir: string,
    private settings: () => AiSettings
  ) {}

  health(): Promise<AiHealth> {
    return claudeHealth()
  }

  async run(req: AiRequest): Promise<AiResult> {
    const s = this.settings()
    const choice = req.tier === 'chat' ? s.proChatModel : s.proBackgroundModel
    const model = choice === 'default' ? undefined : choice

    let outcome
    try {
      outcome = await runClaude({
        cwd: this.vaultDir,
        system: req.system,
        prompt: req.prompt,
        model,
        tools: req.readVault ? READ_ONLY_TOOLS : [],
        jsonSchema: req.jsonSchema,
        signal: req.signal,
        timeoutMs: req.tier === 'chat' ? 5 * 60_000 : 3 * 60_000,
        onEvent: (e) => {
          if (e.kind === 'text') req.onProgress?.({ type: 'text', delta: e.delta })
          if (e.kind === 'tool') req.onProgress?.({ type: 'tool', description: describeTool(e.name, e.input) })
        }
      })
    } catch (err) {
      const message = (err as Error).message
      throw new AiError(/not installed/i.test(message) ? 'not-installed' : 'failed', message)
    }

    const limits = outcome.rateLimit ? limitsFromReport(outcome.rateLimit) : undefined
    if (outcome.cancelled) throw new AiError('cancelled', 'Stopped.', undefined, limits)

    // Limit reached? Claude Code says so in its rate-limit report or in the error text.
    const hit =
      (outcome.rateLimit && limitFromReport(outcome.rateLimit)) ||
      (outcome.result?.isError || outcome.exitCode !== 0
        ? limitFromErrorText(`${outcome.result?.text ?? ''} ${outcome.stderr}`)
        : null)
    if (hit) throw new AiError('limit', hit.message, hit.resetsAt, limits)

    if (outcome.timedOut) throw new AiError('failed', 'Claude took too long to answer. Please try again.', undefined, limits)
    const r = outcome.result
    if (!r || r.isError) {
      const detail = (r?.text || outcome.stderr || `exit code ${outcome.exitCode}`).trim().slice(0, 300)
      if (/not logged in|login|authenticat|oauth/i.test(detail)) {
        throw new AiError('not-logged-in', 'Claude Code is not logged in. Run `claude` in a terminal and log in.')
      }
      throw new AiError('failed', `Claude Code could not answer: ${detail}`, undefined, limits)
    }

    return {
      text: r.text,
      json: r.structured,
      model: r.model ?? model ?? 'default',
      inputTokens: r.usage.inputTokens,
      outputTokens: r.usage.outputTokens,
      cacheReadTokens: r.usage.cacheReadTokens,
      cacheWriteTokens: r.usage.cacheWriteTokens,
      costUsd: 0, // included in your Pro plan
      apiEquivalentUsd: r.costUsd,
      limits
    }
  }
}
