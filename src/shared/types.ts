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

export interface NoteContent {
  meta: NoteMeta
  /** Markdown ready for display: frontmatter removed, [[wikilinks]] turned into normal links. */
  displayMarkdown: string
}
