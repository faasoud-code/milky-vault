// Answers the window's requests (window.vault.*). Every handler checks its input,
// because the main process can read and open files and the window should not get more than it needs.
import { ipcMain, shell } from 'electron'
import { IPC } from '@shared/api'
import type { VaultSource } from './vault/service'

export function registerIpc(source: VaultSource): void {
  ipcMain.handle(IPC.getSnapshot, () => source.getSnapshot())

  ipcMain.handle(IPC.readNote, (_e, id: unknown) => source.readNote(String(id)))

  ipcMain.handle(IPC.openNoteFile, async (_e, id: unknown) => {
    const path = source.notePath(String(id))
    if (path) await shell.openPath(path)
  })

  ipcMain.handle(IPC.showNoteInFolder, (_e, id: unknown) => {
    const path = source.notePath(String(id))
    if (path) shell.showItemInFolder(path)
  })

  ipcMain.handle(IPC.openExternal, async (_e, url: unknown) => {
    const u = String(url)
    if (/^https?:\/\//i.test(u)) await shell.openExternal(u)
  })
}
