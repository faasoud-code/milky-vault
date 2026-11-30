// Runs the Claude Code program (`claude -p`) that is installed and logged in with your Pro plan.
// Locked down: works in ~/vault, may only read/search files there, no shell, no web, no edits.
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import type { AiHealth } from '@shared/ai'
import { LineSplitter, parseCliLine, type CliEvent, type CliResult, type RateLimitInfo } from './claudeStream'

/** Read-only tools Claude may use when a feature lets it look around the vault. */
export const READ_ONLY_TOOLS = ['Read', 'Grep', 'Glob']

const isWindows = process.platform === 'win32'

const INSTALL_HELP = isWindows
  ? 'Claude Code is not installed. Install it in PowerShell with:\n  irm https://claude.ai/install.ps1 | iex\nthen log in by running `claude` once. (Claude Code on Windows also needs Git for Windows.)'
  : 'Claude Code is not installed. Install it in a terminal with:\n  curl -fsSL https://claude.ai/install.sh | bash\nthen log in by running `claude` once.'
const LOGIN_HELP =
  'Claude Code is installed but not logged in. Open a terminal, run `claude`, and log in with your Claude Pro account.'

/**
 * Finds the `claude` program: on the PATH, or where the installer usually puts it.
 * On Windows it is `claude.exe` (from the official installer); the app starts it directly,
 * without a shell, so the instructions it sends are never misread as commands.
 */
export function findClaude(): string | null {
  const dirs = [
    ...(process.env.PATH ?? '').split(delimiter),
    join(homedir(), '.local', 'bin'),
    join(homedir(), '.claude', 'local'),
    ...(isWindows ? [] : ['/usr/local/bin', '/usr/bin'])
  ]
  for (const dir of dirs) {
    if (!dir) continue
    const candidate = join(dir, isWindows ? 'claude.exe' : 'claude')
    if (existsSync(candidate)) return candidate
  }
  return null
}

/** Environment for Claude Code: your normal one, minus API keys (so it always uses your Pro plan). */
function proEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env }
  delete env.ANTHROPIC_API_KEY
  delete env.ANTHROPIC_AUTH_TOKEN
  delete env.ELECTRON_RUN_AS_NODE
  return env
}

function runQuick(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { env: proEnv(), timeout: 20_000 }, (err, stdout) => (err ? reject(err) : resolve(stdout)))
  })
}

/** Is Claude Code installed and logged in? */
export async function claudeHealth(): Promise<AiHealth> {
  const bin = findClaude()
  if (!bin) return { installed: false, loggedIn: false, problem: INSTALL_HELP }
  let version: string | undefined
  try {
    version = (await runQuick(bin, ['--version'])).trim().split(/\s/)[0]
  } catch {
    return { installed: false, loggedIn: false, problem: INSTALL_HELP }
  }
  try {
    const status = JSON.parse(await runQuick(bin, ['auth', 'status'])) as {
      loggedIn?: boolean
      subscriptionType?: string
      authMethod?: string
    }
    if (!status.loggedIn) return { installed: true, loggedIn: false, version, problem: LOGIN_HELP }
    const plan = status.subscriptionType
    return { installed: true, loggedIn: true, version, plan }
  } catch {
    return { installed: true, loggedIn: false, version, problem: LOGIN_HELP }
  }
}

export interface CliRunOptions {
  /** Working directory (the vault). */
  cwd: string
  system: string
  prompt: string
  /** 'opus' | 'sonnet' | 'haiku', or undefined for Claude Code's default. */
  model?: string
  /** Tools Claude may use; empty = none. */
  tools: string[]
  /** Ask for an answer that matches this JSON schema. */
  jsonSchema?: object
  onEvent?(event: CliEvent): void
  signal?: AbortSignal
  timeoutMs?: number
}

export interface CliRunOutcome {
  result?: CliResult
  rateLimit?: RateLimitInfo
  stderr: string
  exitCode: number | null
  cancelled: boolean
  timedOut: boolean
}

export function runClaude(o: CliRunOptions): Promise<CliRunOutcome> {
  const bin = findClaude()
  if (!bin) return Promise.reject(new Error(INSTALL_HELP))

  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--tools', o.tools.join(','),
    '--restricted', // no shell/code tools, no web, ignore personal Claude Code settings
    '--strict-mcp-config', // no extra plug-in servers
    '--permission-mode', 'dontAsk',
    '--permission-prompts', 'none', // anything that would need permission is refused
    '--no-session-persistence',
    '--disable-slash-commands',
    '--system-prompt', o.system
  ]
  if (o.model) args.push('--model', o.model)
  if (o.jsonSchema) args.push('--json-schema', JSON.stringify(o.jsonSchema))

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: o.cwd, env: proEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
    const lines = new LineSplitter()
    const outcome: CliRunOutcome = { stderr: '', exitCode: null, cancelled: false, timedOut: false }
    let unsafe: string | null = null

    const handle = (line: string) => {
      for (const event of parseCliLine(line)) {
        if (event.kind === 'init') {
          // Double-check the lock-down actually took effect before trusting the answer.
          // (StructuredOutput is how Claude Code hands back a JSON answer; it can't touch anything.)
          const allowed = o.jsonSchema ? [...o.tools, 'StructuredOutput'] : o.tools
          const extra = event.tools.filter((t) => !allowed.includes(t))
          if (extra.length) unsafe = `Claude Code started with unexpected tools (${extra.join(', ')}); stopped for safety.`
          if (event.apiKeySource && event.apiKeySource !== 'none') {
            unsafe = 'Claude Code tried to use an API key instead of your Pro plan; stopped to avoid costs.'
          }
          if (unsafe) child.kill('SIGTERM')
        }
        if (event.kind === 'rateLimit') outcome.rateLimit = event.info
        if (event.kind === 'result') outcome.result = event.result
        if (!unsafe) o.onEvent?.(event)
      }
    }

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => lines.push(chunk).forEach(handle))
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => (outcome.stderr = (outcome.stderr + chunk).slice(-4000)))

    const timer = setTimeout(() => {
      outcome.timedOut = true
      child.kill('SIGTERM')
    }, o.timeoutMs ?? 5 * 60_000)
    const onAbort = () => {
      outcome.cancelled = true
      child.kill('SIGTERM')
    }
    o.signal?.addEventListener('abort', onAbort, { once: true })

    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      o.signal?.removeEventListener('abort', onAbort)
      lines.flush().forEach(handle)
      outcome.exitCode = code
      if (unsafe) reject(new Error(unsafe))
      else resolve(outcome)
    })

    child.stdin.on('error', () => undefined) // the process may exit before reading everything
    child.stdin.end(o.prompt)
  })
}
