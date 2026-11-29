// Which files can be uploaded, and what kind each one is. Add new types here.

export type FileKind = 'pdf' | 'docx' | 'markdown' | 'text' | 'image'

const EXTENSIONS: Record<string, FileKind> = {
  pdf: 'pdf',
  docx: 'docx',
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image'
}

/** File extension (lowercase, no dot): "Lecture 3.PDF" -> "pdf". */
export function extensionOf(fileName: string): string {
  const m = fileName.match(/\.([^./\\]+)$/)
  return m ? m[1].toLowerCase() : ''
}

export function kindOf(fileName: string): FileKind | null {
  return EXTENSIONS[extensionOf(fileName)] ?? null
}

/** Kinds whose original file is kept in ~/vault/files (text files simply become the note). */
export function keepsOriginal(kind: FileKind): boolean {
  return kind === 'pdf' || kind === 'docx' || kind === 'image'
}

/** For the "Upload" file picker. */
export const UPLOAD_FILTERS = [
  { name: 'Notes and documents', extensions: Object.keys(EXTENSIONS) },
  { name: 'All files', extensions: ['*'] }
]
