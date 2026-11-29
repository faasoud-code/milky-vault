// AI tagging for a note: suggests subject, tags and a short summary, and links related notes.
// Notes waiting in inbox/ are moved into the suggested subject folder.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { TaggingResult } from '@shared/ai'
import type { SubjectInfo } from '@shared/types'
import { INBOX_DIR, TAGGING_EXCERPT_CHARS } from '../config'
import { cleanSubject } from '../import/noteFiles'
import { plainForAi } from './text'
import type { SearchIndex } from '../search/SearchIndex'
import { commitAll } from '../vault/git'
import { parseNote } from '../vault/markdown'
import { addRelatedSection, moveNote, updateNote } from '../vault/noteEdit'
import type { AiService } from './AiService'
import { TAGGING_SCHEMA, TAGGING_SYSTEM, taggingPrompt } from './prompts'

export interface TaggingDeps {
  ai: AiService
  vaultDir: string
  search: SearchIndex
  subjects(): Promise<SubjectInfo[]>
  /** Called when the note got a new id because it was moved. */
  onMoved(oldId: string, newId: string): void
}

/** "Lecture 3!" -> "lecture-3"; keeps tags tidy and consistent. */
export function cleanTag(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/[^\p{L}\p{N}/-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/** Checks the AI's answer and keeps only sensible values. */
export function readTaggingAnswer(json: unknown, candidates: string[]): TaggingResult | null {
  if (!json || typeof json !== 'object') return null
  const o = json as Record<string, unknown>
  const tags = Array.isArray(o.tags) ? [...new Set(o.tags.map((t) => cleanTag(String(t))).filter(Boolean))].slice(0, 8) : []
  const related = Array.isArray(o.related)
    ? [...new Set(o.related.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= candidates.length))].map(
        (n) => candidates[n - 1]
      )
    : []
  return {
    subject: typeof o.subject === 'string' ? o.subject.trim() : '',
    tags,
    summary: typeof o.summary === 'string' ? o.summary.trim().slice(0, 500) : '',
    related
  }
}

/** The shortest link Obsidian understands: the file name, or the path if two notes share a name. */
function linkTarget(id: string, allIds: string[]): string {
  const name = id.split('/').pop()!.replace(/\.md$/i, '')
  const sameName = allIds.filter((other) => other.split('/').pop()!.replace(/\.md$/i, '') === name)
  return sameName.length > 1 ? id.replace(/\.md$/i, '') : name
}

export async function tagNote(deps: TaggingDeps, noteId: string): Promise<TaggingResult | null> {
  let raw: string
  try {
    raw = await readFile(join(deps.vaultDir, noteId), 'utf8')
  } catch {
    return null // the note was deleted or moved meanwhile; nothing to do
  }
  const note = parseNote(noteId, raw)
  const excerpt = plainForAi(note.body).slice(0, TAGGING_EXCERPT_CHARS)

  // Let the local search suggest candidates; the AI decides which are really related.
  const candidates = (await deps.search.search(`${note.title} ${excerpt.slice(0, 400)}`, 12))
    .filter((r) => r.id !== noteId)
    .slice(0, 8)

  const result = await deps.ai.run({
    feature: 'tagging',
    tier: 'background',
    system: TAGGING_SYSTEM,
    prompt: taggingPrompt({ title: note.title, excerpt, subjects: await deps.subjects(), candidates }),
    jsonSchema: TAGGING_SCHEMA
  })
  const answer = readTaggingAnswer(result.json, candidates.map((c) => c.id))
  if (!answer) throw new Error('The AI answer could not be read.')

  const allIds = candidates.map((c) => c.id).concat(noteId)
  await updateNote(deps.vaultDir, noteId, (data, body) => {
    const existing = Array.isArray(data.tags) ? data.tags.map(String) : []
    data.tags = [...new Set([...existing, ...answer.tags])]
    if (!data.summary && answer.summary) data.summary = answer.summary
    return { data, body: addRelatedSection(body, answer.related.map((id) => linkTarget(id, allIds))) }
  })

  // Waiting in the inbox? Move it to the subject the AI chose.
  let finalId = noteId
  if (noteId.startsWith(`${INBOX_DIR}/`)) {
    const target = cleanSubject(answer.subject)
    if (target !== INBOX_DIR) {
      finalId = await moveNote(deps.vaultDir, noteId, target)
      await updateNote(deps.vaultDir, finalId, (data, body) => {
        if (target) data.subject = target
        else delete data.subject
        return { data, body }
      })
      if (finalId !== noteId) deps.onMoved(noteId, finalId)
      answer.movedTo = finalId
    }
  }

  await commitAll(deps.vaultDir, `AI: tag "${note.title}"${answer.movedTo ? ` → ${answer.subject}` : ''}`).catch(() => false)
  return answer
}
