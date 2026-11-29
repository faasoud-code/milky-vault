// Reads Claude Code's streaming output (`claude -p --output-format stream-json`): one JSON
// object per line. Pure functions, tested against a real recorded answer.

export interface RateLimitInfo {
  status?: string
  resetsAt?: number
  rateLimitType?: string
  unifiedWindows?: Record<string, { utilization?: number; resetsAt?: number; status?: string }>
}

export interface CliUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface CliResult {
  isError: boolean
  /** The final answer text (only the last message, without "let me look..." in between). */
  text: string
  /** Parsed answer when a JSON schema was requested. */
  structured?: unknown
  usage: CliUsage
  /** What this request would cost on the API (Claude Code reports it; on Pro you don't pay it). */
  costUsd: number
  model?: string
  errorStatus?: number | null
}

export type CliEvent =
  | { kind: 'init'; model: string; tools: string[]; apiKeySource?: string }
  | { kind: 'text'; delta: string }
  | { kind: 'tool'; name: string; input: Record<string, unknown> }
  | { kind: 'rateLimit'; info: RateLimitInfo }
  | { kind: 'result'; result: CliResult }

const num = (v: unknown): number => (typeof v === 'number' && isFinite(v) ? v : 0)

/** Turns one output line into zero or more events. Unknown lines are ignored. */
export function parseCliLine(line: string): CliEvent[] {
  let o: Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    o = JSON.parse(line)
  } catch {
    return []
  }
  switch (o?.type) {
    case 'system':
      return o.subtype === 'init'
        ? [{ kind: 'init', model: String(o.model ?? ''), tools: o.tools ?? [], apiKeySource: o.apiKeySource }]
        : []
    case 'stream_event': {
      const ev = o.event
      if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && typeof ev.delta.text === 'string') {
        return [{ kind: 'text', delta: ev.delta.text }]
      }
      return []
    }
    case 'assistant': {
      const content: unknown[] = Array.isArray(o.message?.content) ? o.message.content : []
      return content
        .filter((c): c is { type: 'tool_use'; name: string; input: Record<string, unknown> } => {
          const block = c as { type?: string }
          return block?.type === 'tool_use'
        })
        .map((c) => ({ kind: 'tool' as const, name: c.name, input: c.input ?? {} }))
    }
    case 'rate_limit_event':
      return o.rate_limit_info ? [{ kind: 'rateLimit', info: o.rate_limit_info }] : []
    case 'result': {
      const u = o.usage ?? {}
      const model = Object.keys(o.modelUsage ?? {})[0]
      return [
        {
          kind: 'result',
          result: {
            isError: o.is_error === true || (typeof o.subtype === 'string' && o.subtype !== 'success'),
            text: typeof o.result === 'string' ? o.result : '',
            structured: o.structured_output,
            usage: {
              inputTokens: num(u.input_tokens),
              outputTokens: num(u.output_tokens),
              cacheReadTokens: num(u.cache_read_input_tokens),
              cacheWriteTokens: num(u.cache_creation_input_tokens)
            },
            costUsd: num(o.total_cost_usd),
            model,
            errorStatus: o.api_error_status ?? null
          }
        }
      ]
    }
    default:
      return []
  }
}

/** Splits a growing stream of text into complete lines; keeps the unfinished end for next time. */
export class LineSplitter {
  private rest = ''
  push(chunk: string): string[] {
    const parts = (this.rest + chunk).split('\n')
    this.rest = parts.pop() ?? ''
    return parts.filter((l) => l.trim())
  }
  flush(): string[] {
    const last = this.rest.trim()
    this.rest = ''
    return last ? [last] : []
  }
}
