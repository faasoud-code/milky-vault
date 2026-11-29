// The contract between the window (renderer) and the Node side (main).
// The renderer calls `window.vault.<method>()`; the preload forwards it over IPC.
import type {
  NewNoteInput,
  NoteContent,
  UploadCandidate,
  UploadItem,
  SearchResult,
  SearchStatus,
  UploadResult,
  VaultSnapshot
} from './types'

export const IPC = {
  getSnapshot: 'vault:getSnapshot',
  readNote: 'vault:readNote',
  openNoteFile: 'vault:openNoteFile',
  showNoteInFolder: 'vault:showNoteInFolder',
  openVaultFile: 'vault:openVaultFile',
  pickFiles: 'upload:pickFiles',
  inspectFiles: 'upload:inspectFiles',
  importFiles: 'upload:importFiles',
  createNote: 'vault:createNote',
  openExternal: 'app:openExternal',
  search: 'search:query',
  searchStatus: 'search:status',
  /** Event from main to window: notes were added, changed or removed. */
  vaultChanged: 'vault:changed'
} as const

export interface VaultApi {
  getSnapshot(): Promise<VaultSnapshot>
  readNote(id: string): Promise<NoteContent>
  /** Opens the .md file in your default editor. */
  openNoteFile(id: string): Promise<void>
  showNoteInFolder(id: string): Promise<void>
  /** Opens any file inside the vault (e.g. "files/lecture.pdf") in its default app. */
  openVaultFile(path: string): Promise<void>

  /** Shows the "Upload" file picker. Returns the chosen files (empty if cancelled). */
  pickFiles(): Promise<UploadCandidate[]>
  /** Checks dropped files: type, size and a suggested title. */
  inspectFiles(paths: string[]): Promise<UploadCandidate[]>
  /** The path of a dropped file (browsers hide it, Electron can tell). */
  pathForFile(file: File): string
  importFiles(items: UploadItem[]): Promise<UploadResult[]>
  /** Saves a quick note. Returns its id. */
  createNote(input: NewNoteInput): Promise<string>

  /** Searches by words and by meaning (all on this computer, no AI costs). */
  search(query: string): Promise<SearchResult[]>
  searchStatus(): Promise<SearchStatus>
  /** Runs `callback` whenever indexing makes progress. Returns a function that stops listening. */
  onSearchStatus(callback: (status: SearchStatus) => void): () => void

  /** Opens an http(s) link in your browser. */
  openExternal(url: string): Promise<void>
  /** Runs `callback` whenever the vault changes. Returns a function that stops listening. */
  onVaultChanged(callback: () => void): () => void
}

/** Links inside the note panel that point to another note look like `#note=<id>`. */
export const NOTE_LINK_PREFIX = '#note='
/** Links to other vault files (PDF originals...) look like `#file=files/lecture.pdf`. */
export const FILE_LINK_PREFIX = '#file='
/** Images from the vault are loaded from `vault://file/<path>`. */
export const VAULT_IMAGE_PREFIX = 'vault://file/'
