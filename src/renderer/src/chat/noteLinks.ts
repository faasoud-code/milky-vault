// Turns the AI's [[note]] citations into clickable links to stars, and lists the notes cited.
import { NOTE_LINK_PREFIX } from '@shared/api'
import type { NoteMeta } from '@shared/types'

/** Finds the note a citation points to: by path, by file name, or by title. */
export function makeNoteFinder(notes: NoteMeta[]): (target: string) => NoteMeta | undefined {
  const byPath = new Map<string, NoteMeta>()
  const byName = new Map<string, NoteMeta>()
  const byTitle = new Map<string, NoteMeta>()
  for (const n of notes) {
    const path = n.id.replace(/\.md$/i, '').toLowerCase()
    byPath.set(path, n)
    const name = path.split('/').pop()!
    if (!byName.has(name)) byName.set(name, n)
    byTitle.set(n.title.toLowerCase(), n)
  }
  return (target) => {
    const t = target.trim().replace(/\.md$/i, '').replace(/^\/+/, '').toLowerCase()
    if (!t) return undefined
    const exact = byPath.get(t) ?? byName.get(t) ?? byTitle.get(t)
    if (exact) return exact
    for (const [path, n] of byPath) if (path.endsWith('/' + t)) return n
    return undefined
  }
}

/** Replaces [[target|label]] with a Markdown link to the note; returns the cited notes too. */
export function linkCitations(markdown: string, find: (target: string) => NoteMeta | undefined): { markdown: string; cited: NoteMeta[] } {
  const cited = new Map<string, NoteMeta>()
  const out = markdown.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_all, target: string, label?: string) => {
    const note = find(target)
    if (!note) return `*${(label ?? target).trim()}*`
    cited.set(note.id, note)
    return `[${(label ?? note.title).trim()}](${NOTE_LINK_PREFIX}${encodeURIComponent(note.id)})`
  })
  return { markdown: out, cited: [...cited.values()] }
}
