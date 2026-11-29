// Writing notes and originals into the vault with clean, unique file names.
import { constants } from 'node:fs'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import matter from 'gray-matter'
import { FILES_DIR_NAME, GENERAL_SUBJECT } from '../config'

/** "The French Revolution (1789)!" -> "the-french-revolution-1789". */
export function slugify(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // é -> e
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
  return slug || 'note'
}

/**
 * Cleans a subject typed by the user into a safe folder path.
 * "School / Math" -> "school/math". Empty or "general" -> "" (the vault root).
 */
export function cleanSubject(subject: string): string {
  const parts = subject
    .split(/[\\/]+/)
    .map((p) => p.trim())
    .filter((p) => p && p !== '.' && p !== '..' && /[\p{L}\p{N}]/u.test(p))
    .map(slugify)
  const path = parts.join('/')
  if (!path || path === GENERAL_SUBJECT || parts[0] === FILES_DIR_NAME) return ''
  return path
}

/** Writes `content` to `<dir>/<base>.<ext>`, adding -2, -3... if that name is taken. Returns the path. */
async function writeUnique(dir: string, base: string, ext: string, write: (path: string) => Promise<void>): Promise<string> {
  await mkdir(dir, { recursive: true })
  for (let n = 1; n < 1000; n++) {
    const path = join(dir, `${base}${n === 1 ? '' : `-${n}`}.${ext}`)
    try {
      await write(path)
      return path
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
  }
  throw new Error(`Too many files named ${base}.${ext}`)
}

/** Copies an uploaded original to ~/vault/files/. Returns its vault path, e.g. "files/lecture-3.pdf". */
export async function saveOriginal(vaultDir: string, sourcePath: string, title: string, ext: string): Promise<string> {
  const dir = join(vaultDir, FILES_DIR_NAME)
  const path = await writeUnique(dir, slugify(title), ext, (p) => copyFile(sourcePath, p, constants.COPYFILE_EXCL))
  return `${FILES_DIR_NAME}/${path.slice(dir.length + 1)}`
}

export interface NoteFields {
  title: string
  subject: string
  tags?: string[]
  summary?: string
  source?: string
  created?: Date
}

/** Local date and time like "2026-11-29T22:23:10" (your clock, not UTC). */
export function localTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** Builds the note text: YAML frontmatter + body. Readable in any editor and in Obsidian. */
export function buildNote(fields: NoteFields, body: string): string {
  const data: Record<string, unknown> = { title: fields.title }
  if (fields.subject) data.subject = fields.subject
  data.tags = fields.tags ?? []
  data.created = localTimestamp(fields.created)
  if (fields.summary) data.summary = fields.summary
  if (fields.source) data.source = fields.source
  const text = body.trim() ? `${body.trim()}\n` : ''
  return matter.stringify(text, data)
}

/** Saves a new note to `<subject>/<slug>.md`. Returns its id, e.g. "school/math/limits.md". */
export async function saveNote(vaultDir: string, fields: NoteFields, body: string): Promise<string> {
  const subject = cleanSubject(fields.subject)
  const dir = subject ? join(vaultDir, ...subject.split('/')) : vaultDir
  const content = buildNote({ ...fields, subject }, body)
  const path = await writeUnique(dir, slugify(fields.title), 'md', (p) => writeFile(p, content, { flag: 'wx' }))
  return (subject ? `${subject}/` : '') + path.slice(dirname(path).length + 1)
}
