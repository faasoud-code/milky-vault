// Reading one Markdown note: frontmatter, title, tags and links.
// Pure functions (no file access), so they are easy to test.
import matter from 'gray-matter'
import { GENERAL_SUBJECT, SUBJECT_DEPTH } from '../config'

/** A note right after parsing, before its links are matched to other notes. */
export interface ParsedNote {
  id: string
  title: string
  subject: string
  tags: string[]
  /** Link targets as written, e.g. "Derivatives" or "../math/limits.md". */
  rawLinks: string[]
  created?: number
  summary?: string
  source?: string
  words: number
  body: string
}

/** "school/math/chapter-1/limits.md" -> "school/math" (see SUBJECT_DEPTH). */
export function subjectFromId(id: string): string {
  const folders = id.split('/').slice(0, -1)
  if (folders.length === 0) return GENERAL_SUBJECT
  return folders.slice(0, SUBJECT_DEPTH).join('/')
}

/** "school/math" -> "Math", "investments" -> "Investments", "us-history" -> "Us History". */
export function subjectDisplayName(subject: string): string {
  const last = subject.split('/').pop() ?? subject
  return last
    .replace(/[-_]+/g, ' ')
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase())
}

/** Removes ``` code blocks and `inline code`, so we don't find fake links/tags inside code. */
function stripCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ')
}

const WIKILINK = /!?\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g
const MD_LINK = /\[[^\]]*\]\(<?([^)\s>]+?\.md)(?:#[^)\s>]*)?>?\)/gi
const INLINE_TAG = /(?:^|\s)#([\p{L}_][\p{L}\p{N}_\-/]*)/gu

export function extractLinks(body: string): string[] {
  const text = stripCode(body)
  const found = new Set<string>()
  for (const m of text.matchAll(WIKILINK)) found.add(m[1].trim())
  for (const m of text.matchAll(MD_LINK)) {
    if (/^[a-z]+:\/\//i.test(m[1])) continue // skip web links
    try {
      found.add(decodeURI(m[1]))
    } catch {
      found.add(m[1])
    }
  }
  return [...found].filter(Boolean)
}

export function extractInlineTags(body: string): string[] {
  const text = stripCode(body).replace(/^#{1,6}\s.*$/gm, ' ') // headings are not tags
  const tags = new Set<string>()
  for (const m of text.matchAll(INLINE_TAG)) tags.add(m[1])
  return [...tags]
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)
  return []
}

function toTime(value: unknown): number | undefined {
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime()
  if (typeof value === 'string' || typeof value === 'number') {
    const t = new Date(value).getTime()
    if (!isNaN(t)) return t
  }
  return undefined
}

function fileNameTitle(id: string): string {
  return (id.split('/').pop() ?? id).replace(/\.md$/i, '')
}

export function parseNote(id: string, raw: string): ParsedNote {
  let data: Record<string, unknown> = {}
  let body = raw
  try {
    const parsed = matter(raw)
    data = parsed.data ?? {}
    body = parsed.content
  } catch {
    // Broken frontmatter: show the whole file as the note instead of failing.
  }

  const heading = body.match(/^#\s+(.+?)\s*#*\s*$/m)?.[1]
  const title =
    (typeof data.title === 'string' && data.title.trim()) || heading?.trim() || fileNameTitle(id)

  const tags = [...new Set([...toStringList(data.tags), ...extractInlineTags(body)])].map((t) =>
    t.replace(/^#/, '')
  )

  return {
    id,
    title,
    subject: subjectFromId(id),
    tags,
    rawLinks: extractLinks(body),
    created: toTime(data.created ?? data.date),
    summary: typeof data.summary === 'string' ? data.summary : undefined,
    source: typeof data.source === 'string' ? data.source : undefined,
    words: body.split(/\s+/).filter(Boolean).length,
    body
  }
}

export interface DisplayLinks {
  /** Note id for a link target, or undefined if no such note exists. */
  resolve: (target: string) => string | undefined
  /** Prefix for links to notes, e.g. "#note=". */
  notePrefix: string
  /** Prefix for links to other vault files (opened in their own app), e.g. "#file=". */
  filePrefix: string
  /** Prefix for images, e.g. "vault://file/". */
  imagePrefix: string
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg)$/i

/** "lecture.pdf" (written in a note) -> "files/lecture.pdf"; paths with a folder stay as they are. */
function vaultFilePath(target: string): string {
  const clean = target.replace(/^\/+/, '')
  return clean.includes('/') ? clean : `files/${clean}`
}

/**
 * Prepares a note for the side panel:
 * [[Note|Alias]] -> [Alias](#note=<id>), ![[photo.png]] -> an image, [[files/x.pdf]] -> a link that opens the file.
 */
export function wikilinksToMarkdown(body: string, links: DisplayLinks): string {
  // Leave code blocks untouched.
  return body
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) => {
      if (i % 2 === 1) return part
      return part.replace(
        /(!?)\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|([^\]]*))?\]\]/g,
        (_all, bang: string, rawTarget: string, alias: string | undefined) => {
          const target = rawTarget.trim()
          const label = (alias ?? target.split('/').pop() ?? target).trim()
          const hasExtension = /\.[a-z0-9]+$/i.test(target) && !/\.md$/i.test(target)
          if (hasExtension) {
            const path = encodeURI(vaultFilePath(target))
            if (bang && IMAGE_EXT.test(target)) return `![${label}](${links.imagePrefix}${path})`
            return `[${label}](${links.filePrefix}${path})`
          }
          const id = links.resolve(target)
          // Unknown targets are shown in italics instead of as a broken link.
          return id ? `[${label}](${links.notePrefix}${encodeURIComponent(id)})` : `*${label}*`
        }
      )
    })
    .join('')
}

/** Normal Markdown images with a relative path (![](../../files/a.png)) -> vault images. */
export function rewriteRelativeImages(body: string, noteId: string, imagePrefix: string): string {
  const noteDir = noteId.split('/').slice(0, -1)
  return body.replace(/!\[([^\]]*)\]\((?!https?:|data:|[a-z]+:\/\/)<?([^)\s>]+)>?\)/gi, (all, alt: string, src: string) => {
    const parts = [...(src.startsWith('/') ? [] : noteDir)]
    for (const seg of decodeURI(src).split('/')) {
      if (seg === '..') parts.pop()
      else if (seg && seg !== '.') parts.push(seg)
    }
    return parts.length ? `![${alt}](${imagePrefix}${encodeURI(parts.join('/'))})` : all
  })
}

/** Removes a leading "# Title" when it repeats the note title (the panel shows the title already). */
export function stripTitleHeading(body: string, title: string): string {
  const m = body.match(/^\s*#\s+(.+?)\s*#*\s*(\n|$)/)
  if (m && m[1].trim() === title.trim()) return body.slice(m[0].length)
  return body
}
