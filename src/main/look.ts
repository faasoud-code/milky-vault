// Saves your look changes (Settings → Look) in look.json next to settings.json.
// Never in the vault: it's about this app on this computer, not about your notes.
import { ipcMain } from 'electron'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { IPC } from '@shared/api'
import { EMPTY_LOOK, sanitizeLook, type LookSettings } from '@shared/look'

export function setupLook(dataDir: string): void {
  const path = join(dataDir, 'look.json')

  const load = (): LookSettings => {
    try {
      return sanitizeLook(JSON.parse(readFileSync(path, 'utf8')))
    } catch {
      return { ...EMPTY_LOOK } // no file yet (or a broken one): the defaults from theme.ts
    }
  }

  ipcMain.handle(IPC.lookGet, () => load())
  ipcMain.handle(IPC.lookSave, (_e, look: unknown) => {
    const clean = sanitizeLook(look)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path + '.tmp', JSON.stringify(clean, null, 2)) // temp file first: never half-written
    renameSync(path + '.tmp', path)
    return clean
  })
}
