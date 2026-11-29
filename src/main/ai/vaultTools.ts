// Read-only tools the AI may use over the API to look around your vault.
// (With the Pro plan, Claude Code brings its own Read/Grep/Glob; over the API the app runs these.)
// Every path is checked: only .md notes inside the vault can be read. Nothing can be written.
import type Anthropic from '@anthropic-ai/sdk'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join, normalize, relative } from 'node:path'
import type { SearchIndex } from '../search/SearchIndex'
import { listNoteIds } from '../vault/scanner'

const MAX_NOTE_CHARS = 40_000
const MAX_LIST = 200

export const VAULT_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'search_notes',
    description:
      'Search the student\'s notes by words and by meaning (works across English, Dutch and German). Returns up to 10 notes with their path, title and a matching snippet.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'What to look for' } },
      required: ['query']
    },
    eager_input_streaming: true
  },
  {
    name: 'read_note',
    description: 'Read the full text of one note. Use a path from search_notes or list_notes, e.g. "school/history/french-revolution.md".',
    input_schema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Note path inside the vault, ending in .md' } },
      required: ['path']
    },
    eager_input_streaming: true
  },
  {
    name: 'list_notes',
    description: 'List the notes (paths) in one folder of the vault, e.g. "school/biology", or in the whole vault when folder is empty.',
    input_schema: {
      type: 'object',
      properties: { folder: { type: 'string', description: 'Folder inside the vault; empty for all notes' } },
      required: []
    },
    eager_input_streaming: true
  }
]

export interface ToolOutcome {
  /** Text sent back to the AI. */
  content: string
  isError: boolean
  /** Short human description for the chat status line. */
  description: string
}

/** Runs one tool call. The input comes from the AI, so every field is checked before use. */
export async function runVaultTool(
  vaultDir: string,
  search: SearchIndex,
  name: string,
  input: unknown
): Promise<ToolOutcome> {
  const args = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const fail = (content: string, description = 'Looking through notes') => ({ content, isError: true, description })

  if (name === 'search_notes') {
    if (typeof args.query !== 'string' || !args.query.trim()) return fail('query must be a non-empty string')
    const hits = await search.search(args.query.slice(0, 300), 10)
    const text = hits
      .map((h) => `- ${h.id} | ${h.title}\n  ${h.snippet.replace(/[\u0002\u0003]/g, '').slice(0, 240)}`)
      .join('\n')
    return { content: text || 'No matching notes.', isError: false, description: `Searching notes for “${args.query.slice(0, 40)}”` }
  }

  if (name === 'read_note') {
    if (typeof args.path !== 'string') return fail('path must be a string')
    const rel = args.path.replace(/^\/+/, '')
    const full = normalize(join(vaultDir, rel))
    const inside = relative(vaultDir, full)
    if (!rel.toLowerCase().endsWith('.md') || !inside || inside.startsWith('..') || isAbsolute(inside)) {
      return fail('Only .md notes inside the vault can be read.')
    }
    try {
      const text = await readFile(full, 'utf8')
      const cut = text.length > MAX_NOTE_CHARS
      return {
        content: cut ? `${text.slice(0, MAX_NOTE_CHARS)}\n\n[note cut off: it is very long]` : text,
        isError: false,
        description: `Reading ${rel.split('/').pop()}`
      }
    } catch {
      return fail(`No note at ${rel}. Use search_notes or list_notes to find the right path.`)
    }
  }

  if (name === 'list_notes') {
    const folder = typeof args.folder === 'string' ? args.folder.replace(/^\/+|\/+$/g, '') : ''
    if (folder.split('/').includes('..')) return fail('folder must be inside the vault')
    const ids = (await listNoteIds(vaultDir)).filter((id) => !folder || id.startsWith(folder + '/'))
    const shown = ids.slice(0, MAX_LIST)
    const more = ids.length > shown.length ? `\n(${ids.length - shown.length} more not shown)` : ''
    return { content: (shown.join('\n') || 'No notes in that folder.') + more, isError: false, description: 'Looking through folders' }
  }

  return fail(`Unknown tool ${name}`)
}
