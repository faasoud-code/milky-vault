// Answers the window's requests (window.vault.*). Every handler checks its input,
// because the main process can read and open files and the window should not get more than it needs.
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { IPC } from '@shared/api'
import type { NewNoteInput, UploadItem } from '@shared/types'
import { UPLOAD_FILTERS } from './import/fileTypes'
import { createNote, importFiles, inspectFiles } from './import/importer'
import type { SearchIndex } from './search/SearchIndex'
import type { VaultSource } from './vault/service'

function writableDir(source: VaultSource): string {
  if (!source.writableDir) throw new Error('Demo mode: nothing can be saved. Start the app with `vault` to use your real vault.')
  return source.writableDir
}

const asString = (v: unknown, max = 100_000): string => String(v ?? '').slice(0, max)

/** Optional hooks so other parts (the AI) can react to new notes. */
export interface VaultHooks {
  /** May change the subject an upload is saved under (e.g. "" -> "inbox" for AI filing). */
  uploadSubject?(subject: string): string
  /** A note was created by the app. */
  noteSaved?(id: string): void
}

export function registerIpc(source: VaultSource, search: SearchIndex, hooks: VaultHooks = {}): void {
  ipcMain.handle(IPC.getSnapshot, async () => {
    const snapshot = await source.getSnapshot()
    search.sync(snapshot.notes) // keep the search index up to date (in the background)
    return snapshot
  })

  ipcMain.handle(IPC.search, (_e, query: unknown) => search.search(asString(query, 500)))
  ipcMain.handle(IPC.searchStatus, () => search.status())

  ipcMain.handle(IPC.readNote, (_e, id: unknown) => source.readNote(asString(id)))

  ipcMain.handle(IPC.openNoteFile, async (_e, id: unknown) => {
    const path = source.notePath(asString(id))
    if (path) await shell.openPath(path)
  })

  ipcMain.handle(IPC.showNoteInFolder, (_e, id: unknown) => {
    const path = source.notePath(asString(id))
    if (path) shell.showItemInFolder(path)
  })

  ipcMain.handle(IPC.openVaultFile, async (_e, rel: unknown) => {
    const path = source.filePath(asString(rel))
    if (path) await shell.openPath(path)
  })

  ipcMain.handle(IPC.pickFiles, async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: 'Add files to your vault',
      properties: ['openFile', 'multiSelections'],
      filters: UPLOAD_FILTERS
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? [] : inspectFiles(result.filePaths)
  })

  ipcMain.handle(IPC.inspectFiles, (_e, paths: unknown) =>
    inspectFiles(Array.isArray(paths) ? paths.slice(0, 500).map((p) => asString(p, 4096)) : [])
  )

  ipcMain.handle(IPC.importFiles, (_e, items: unknown) => {
    const dir = writableDir(source)
    const list: UploadItem[] = (Array.isArray(items) ? items : []).slice(0, 500).map((i) => {
      const subject = asString(i?.subject, 200)
      return { path: asString(i?.path, 4096), title: asString(i?.title, 300), subject: hooks.uploadSubject?.(subject) ?? subject }
    })
    return importFiles(dir, list).then((results) => {
      for (const r of results) if (r.ok && r.noteId) hooks.noteSaved?.(r.noteId)
      return results
    })
  })

  ipcMain.handle(IPC.createNote, (_e, input: unknown) => {
    const dir = writableDir(source)
    const i = (input ?? {}) as Partial<NewNoteInput>
    return createNote(dir, {
      title: asString(i.title, 300),
      subject: asString(i.subject, 200),
      body: asString(i.body, 2_000_000),
      tags: Array.isArray(i.tags) ? i.tags.slice(0, 50).map((t) => asString(t, 60)) : []
    }).then((id) => {
      hooks.noteSaved?.(id)
      return id
    })
  })

  ipcMain.handle(IPC.openExternal, async (_e, url: unknown) => {
    const u = asString(url, 4096)
    if (/^https?:\/\//i.test(u)) await shell.openExternal(u)
  })
}
