// Git version history for the vault, so nothing is ever lost.
// If Git is not installed, everything here quietly does nothing.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

async function git(vaultDir: string, args: string[]): Promise<string> {
  const { stdout } = await run('git', args, { cwd: vaultDir, timeout: 30_000 })
  return stdout.trim()
}

let available: boolean | undefined
export async function isGitAvailable(): Promise<boolean> {
  if (available === undefined) {
    available = await run('git', ['--version']).then(
      () => true,
      () => false
    )
  }
  return available
}

/** Name/email used for commits when you have not set up Git yourself. */
async function identityArgs(vaultDir: string): Promise<string[]> {
  const email = await git(vaultDir, ['config', 'user.email']).catch(() => '')
  return email ? [] : ['-c', 'user.name=Milky Vault', '-c', 'user.email=milky-vault@localhost']
}

// Git commands run one at a time; two at once would clash over Git's lock file.
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}

/** Saves every change in the vault as one commit. Returns false if nothing changed. */
export function commitAll(vaultDir: string, message: string): Promise<boolean> {
  return serial(() => commitNow(vaultDir, message))
}

async function commitNow(vaultDir: string, message: string): Promise<boolean> {
  if (!(await isGitAvailable()) || !existsSync(join(vaultDir, '.git'))) return false
  await git(vaultDir, ['add', '-A'])
  const status = await git(vaultDir, ['status', '--porcelain'])
  if (!status) return false
  await git(vaultDir, [...(await identityArgs(vaultDir)), 'commit', '-q', '-m', message])
  return true
}

/** Makes the vault a Git repository if it is not one yet, and commits what is there. */
export async function ensureRepo(vaultDir: string): Promise<boolean> {
  if (!(await isGitAvailable())) return false
  if (!existsSync(join(vaultDir, '.git'))) {
    await serial(() => git(vaultDir, ['init', '-q', '-b', 'main']))
  }
  await commitAll(vaultDir, 'Vault snapshot (opened Milky Vault)')
  return true
}
