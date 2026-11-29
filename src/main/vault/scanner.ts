// Reads every Markdown note in the vault and turns it into NoteMeta (one star each).
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { NoteMeta, SubjectInfo } from '@shared/types'
import { IGNORED_DIR_NAMES, IGNORED_ROOT_DIRS, IGNORED_ROOT_FILES } from '../config'
import { LinkResolver } from './links'
import { parseNote, subjectDisplayName, type ParsedNote } from './markdown'

/** Lists all note ids ("school/math/limits.md") under the vault folder. */
export async function listNoteIds(vaultDir: string): Promise<string[]> {
  const ids: string[] = []
  async function walk(dir: string): Promise<void> {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return // unreadable folder: skip it
    }
    const atRoot = dir === vaultDir
    for (const e of entries) {
      if (e.isDirectory()) {
        if (IGNORED_DIR_NAMES.has(e.name) || (atRoot && IGNORED_ROOT_DIRS.has(e.name))) continue
        if (e.name.startsWith('.')) continue
        await walk(join(dir, e.name))
      } else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) {
        if (atRoot && IGNORED_ROOT_FILES.has(e.name)) continue
        ids.push(relative(vaultDir, join(dir, e.name)).split(sep).join('/'))
      }
    }
  }
  await walk(vaultDir)
  return ids.sort()
}

export interface ScanResult {
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  resolver: LinkResolver
}

export async function scanVault(vaultDir: string): Promise<ScanResult> {
  const ids = await listNoteIds(vaultDir)
  const resolver = new LinkResolver(ids)

  const parsed = await Promise.all(
    ids.map(async (id) => {
      const file = join(vaultDir, id)
      try {
        const [raw, info] = await Promise.all([readFile(file, 'utf8'), stat(file)])
        return { note: parseNote(id, raw), info }
      } catch {
        return null
      }
    })
  )

  const notes: NoteMeta[] = []
  for (const item of parsed) {
    if (!item) continue
    notes.push(toMeta(item.note, item.info.birthtimeMs || item.info.mtimeMs, item.info.mtimeMs, resolver))
  }
  return { notes, subjects: summarizeSubjects(notes), resolver }
}

export function toMeta(
  note: ParsedNote,
  fileCreated: number,
  fileModified: number,
  resolver: LinkResolver
): NoteMeta {
  const links = new Set<string>()
  for (const target of note.rawLinks) {
    const id = resolver.resolve(target, note.id)
    if (id && id !== note.id) links.add(id)
  }
  return {
    id: note.id,
    title: note.title,
    subject: note.subject,
    tags: note.tags,
    links: [...links],
    created: note.created ?? fileCreated,
    modified: fileModified,
    summary: note.summary,
    source: note.source,
    words: note.words
  }
}

export function summarizeSubjects(notes: NoteMeta[]): SubjectInfo[] {
  const counts = new Map<string, number>()
  for (const n of notes) counts.set(n.subject, (counts.get(n.subject) ?? 0) + 1)
  return [...counts.entries()]
    .map(([id, noteCount]) => ({ id, name: subjectDisplayName(id), noteCount }))
    .sort((a, b) => a.id.localeCompare(b.id))
}
