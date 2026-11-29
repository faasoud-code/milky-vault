// Watches ~/vault for changes made by anyone (this app, Obsidian, Claude Code, a text editor)
// and calls `onChange` once things have settled for a moment.
import { watch, type FSWatcher } from 'node:fs'
import { FILES_DIR_NAME, IGNORED_DIR_NAMES } from '../config'

/** Does a change to this path (relative to the vault) matter for the galaxy? */
export function affectsNotes(path: string): boolean {
  const parts = path.split(/[\\/]/).filter(Boolean)
  if (parts.length === 0) return true
  if (parts.some((p) => IGNORED_DIR_NAMES.has(p)) || parts[0] === FILES_DIR_NAME) return false
  const last = parts[parts.length - 1]
  // A note changed, or a folder (no extension) was renamed/deleted and may have held notes.
  return last.toLowerCase().endsWith('.md') || !last.includes('.')
}

export function watchVault(vaultDir: string, onChange: () => void, delayMs = 400): () => void {
  let timer: NodeJS.Timeout | undefined
  let watcher: FSWatcher | undefined
  try {
    watcher = watch(vaultDir, { recursive: true }, (_event, file) => {
      if (!affectsNotes(String(file ?? ''))) return
      clearTimeout(timer)
      timer = setTimeout(onChange, delayMs)
    })
  } catch (err) {
    console.warn('[watch] cannot watch the vault:', (err as Error).message)
  }
  return () => {
    clearTimeout(timer)
    watcher?.close()
  }
}
