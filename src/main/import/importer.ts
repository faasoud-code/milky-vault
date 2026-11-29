// Upload: checks the chosen files, then turns each one into a note (keeping the original).
import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import matter from 'gray-matter'
import type { NewNoteInput, UploadCandidate, UploadItem, UploadResult } from '@shared/types'
import { commitAll } from '../vault/git'
import { extractFile } from './extract'
import { extensionOf, keepsOriginal, kindOf } from './fileTypes'
import { saveNote, saveOriginal } from './noteFiles'

/** "Lecture_3 - derivatives.pdf" -> "Lecture 3 - derivatives". */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function inspectFiles(paths: string[]): Promise<UploadCandidate[]> {
  const out: UploadCandidate[] = []
  for (const path of paths) {
    try {
      const info = await stat(path)
      if (!info.isFile()) continue
      const name = basename(path)
      out.push({ path, name, kind: kindOf(name), size: info.size, suggestedTitle: titleFromFileName(name) })
    } catch {
      // File vanished or unreadable: leave it out.
    }
  }
  return out
}

async function importOne(vaultDir: string, item: UploadItem): Promise<UploadResult> {
  const name = basename(item.path)
  const kind = kindOf(name)
  const base = { path: item.path, title: item.title || titleFromFileName(name) }
  if (!kind) return { ...base, ok: false, error: `This file type is not supported (.${extensionOf(name)}).` }

  try {
    const extracted = await extractFile(item.path, kind)
    const title = item.title.trim() || extracted.title || titleFromFileName(name)
    const source = keepsOriginal(kind) ? await saveOriginal(vaultDir, item.path, title, extensionOf(name)) : undefined

    let body = extracted.markdown
    let tags: string[] = []
    if (kind === 'markdown') {
      // Keep the uploaded note's own frontmatter (tags etc.), but use the chosen title and subject.
      const parsed = matter(body)
      body = parsed.content
      if (Array.isArray(parsed.data.tags)) tags = parsed.data.tags.map(String)
    }

    const parts: string[] = []
    if (kind === 'image') parts.push(`![[${source}]]`)
    else if (source) parts.push(`> Original: [[${source}]]`)
    if (extracted.warning) parts.push(`*${extracted.warning}*`)
    if (body.trim()) parts.push(body.trim())

    const noteId = await saveNote(vaultDir, { title, subject: item.subject, tags, source }, parts.join('\n\n'))
    return { ...base, title, ok: true, noteId, warning: extracted.warning }
  } catch (err) {
    return { ...base, ok: false, error: (err as Error).message }
  }
}

/** Imports files one by one (so a broken file doesn't stop the rest), then saves one Git commit. */
export async function importFiles(vaultDir: string, items: UploadItem[]): Promise<UploadResult[]> {
  const results: UploadResult[] = []
  for (const item of items) results.push(await importOne(vaultDir, item))
  const added = results.filter((r) => r.ok)
  if (added.length) {
    const message =
      added.length === 1 ? `Add note: ${added[0].title}` : `Add ${added.length} notes: ${added.map((r) => r.title).join(', ')}`
    await commitAll(vaultDir, message.slice(0, 200)).catch((e) => console.warn('[git]', e.message))
  }
  return results
}

export async function createNote(vaultDir: string, input: NewNoteInput): Promise<string> {
  const title = input.title.trim() || 'Untitled note'
  const id = await saveNote(vaultDir, { title, subject: input.subject, tags: input.tags }, input.body)
  await commitAll(vaultDir, `Add note: ${title}`).catch((e) => console.warn('[git]', e.message))
  return id
}
