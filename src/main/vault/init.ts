// Creates the vault folder structure the first time the app runs.
import { mkdir, writeFile } from 'node:fs/promises'
import { localTimestamp } from '../import/noteFiles'
import { join } from 'node:path'
import {
  VAULT_CLAUDE_MD,
  VAULT_FOLDERS,
  VAULT_GITIGNORE,
  VAULT_README,
  WELCOME_NOTE
} from './templates'

/** Writes a file only if it does not exist yet. Your own files are never touched. */
async function writeIfMissing(path: string, content: string): Promise<boolean> {
  try {
    await writeFile(path, content, { flag: 'wx' })
    return true
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false
    throw err
  }
}

export async function ensureVault(vaultDir: string): Promise<void> {
  await mkdir(vaultDir, { recursive: true })
  for (const folder of VAULT_FOLDERS) await mkdir(join(vaultDir, folder), { recursive: true })

  await writeIfMissing(join(vaultDir, '.gitignore'), VAULT_GITIGNORE)
  await writeIfMissing(join(vaultDir, 'README.md'), VAULT_README)
  await writeIfMissing(join(vaultDir, 'CLAUDE.md'), VAULT_CLAUDE_MD)
}

/** Adds the welcome note only to a vault that was just created (so deleting it sticks). */
export async function addWelcomeNote(vaultDir: string): Promise<void> {
  await writeIfMissing(join(vaultDir, 'welcome-to-your-galaxy.md'), WELCOME_NOTE(localTimestamp()))
}
