// The contract between the window (renderer) and the Node side (main).
// The renderer calls `window.vault.<method>()`; the preload forwards it over IPC.
import type { NoteContent, VaultSnapshot } from './types'

export const IPC = {
  getSnapshot: 'vault:getSnapshot',
  readNote: 'vault:readNote',
  openNoteFile: 'vault:openNoteFile',
  showNoteInFolder: 'vault:showNoteInFolder',
  openExternal: 'app:openExternal'
} as const

export interface VaultApi {
  getSnapshot(): Promise<VaultSnapshot>
  readNote(id: string): Promise<NoteContent>
  /** Opens the .md file in your default editor. */
  openNoteFile(id: string): Promise<void>
  showNoteInFolder(id: string): Promise<void>
  /** Opens an http(s) link in your browser. */
  openExternal(url: string): Promise<void>
}

/** Links inside the note panel that point to another note look like `#note=<id>`. */
export const NOTE_LINK_PREFIX = '#note='
