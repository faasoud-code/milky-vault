// Types shared by the main process (Node side) and the renderer (the window).
// If you add a field to a note, add it here first.

/** Everything the galaxy needs to know about one note (one star). */
export interface NoteMeta {
  /** Path inside the vault, e.g. "school/math/derivatives.md". Unique. */
  id: string
  title: string
  /** Folder-based subject, e.g. "school/math". Notes in the vault root get "general". */
  subject: string
  tags: string[]
  /** ids of the notes this note links to (resolved [[wikilinks]] and [md](links.md)). */
  links: string[]
  /** Milliseconds since 1970. From frontmatter `created`, else the file date. */
  created: number
  modified: number
  /** Short summary from frontmatter (the AI will fill this in later phases). */
  summary?: string
  /** Original uploaded file, e.g. "files/lecture-3.pdf". */
  source?: string
  /** Rough length of the note in words. */
  words: number
}

export interface SubjectInfo {
  /** Same as NoteMeta.subject, e.g. "school/math". */
  id: string
  /** Friendly name, e.g. "Math". */
  name: string
  noteCount: number
}

export interface VaultSnapshot {
  vaultPath: string
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  /** True when started with `vault --demo` (fake notes, nothing is read or written). */
  demo: boolean
  gitAvailable: boolean
}

/** A file picked or dropped for upload, before it is added to the vault. */
export interface UploadCandidate {
  path: string
  name: string
  /** 'pdf' | 'docx' | 'markdown' | 'text' | 'image', or null when the type is not supported. */
  kind: string | null
  size: number
  suggestedTitle: string
}

/** What the user confirmed in the upload dialog. */
export interface UploadItem {
  path: string
  title: string
  /** Folder, e.g. "school/math". Empty = vault root ("general"). */
  subject: string
}

export interface UploadResult {
  path: string
  title: string
  ok: boolean
  noteId?: string
  error?: string
  warning?: string
}

export interface NewNoteInput {
  title: string
  subject: string
  body: string
  tags: string[]
}

export interface NoteContent {
  meta: NoteMeta
  /** Markdown ready for display: frontmatter removed, [[wikilinks]] turned into normal links. */
  displayMarkdown: string
}

/** One search hit. */
export interface SearchResult {
  id: string
  title: string
  subject: string
  /** A piece of the note around the match. Matched words are wrapped in SNIPPET_MARK_START/END. */
  snippet: string
  /** Found by exact words, by meaning, or both. */
  match: 'words' | 'meaning' | 'both'
  score: number
}

/** How far the search index is. */
export interface SearchStatus {
  notes: number
  /** off = demo/not available, loading = getting the model ready, indexing = working through notes. */
  meaning: 'off' | 'loading' | 'indexing' | 'ready' | 'error'
  embedded: number
  total: number
  message?: string
}

export const SNIPPET_MARK_START = '\u0002'
export const SNIPPET_MARK_END = '\u0003'
