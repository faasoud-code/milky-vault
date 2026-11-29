// The one place the app reads the vault from. The window asks this (through IPC)
// for the list of notes and for a note's text.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join, normalize, relative, sep } from 'node:path'
import { NOTE_LINK_PREFIX } from '@shared/api'
import type { NoteContent, VaultSnapshot } from '@shared/types'
import { ensureRepo, isGitAvailable } from './git'
import { addWelcomeNote, ensureVault } from './init'
import { LinkResolver } from './links'
import { parseNote, stripTitleHeading, wikilinksToMarkdown } from './markdown'
import { scanVault, toMeta } from './scanner'

/** Anything that can supply notes: the real vault, or the demo galaxy. */
export interface VaultSource {
  getSnapshot(): Promise<VaultSnapshot>
  readNote(id: string): Promise<NoteContent>
  /** Absolute file path of a note, or null if it is not a real file. */
  notePath(id: string): string | null
}

export class FileVault implements VaultSource {
  private resolver = new LinkResolver([])

  constructor(readonly vaultDir: string) {}

  /** Creates the folders on first run and starts Git history. */
  async init(): Promise<void> {
    const isNew = !existsSync(this.vaultDir)
    await ensureVault(this.vaultDir)
    if (isNew) await addWelcomeNote(this.vaultDir)
    // Git runs in the background; the window does not wait for it.
    ensureRepo(this.vaultDir).catch((err) => console.warn('[git]', err.message))
  }

  async getSnapshot(): Promise<VaultSnapshot> {
    const { notes, subjects, resolver } = await scanVault(this.vaultDir)
    this.resolver = resolver
    return {
      vaultPath: this.vaultDir,
      notes,
      subjects,
      demo: false,
      gitAvailable: await isGitAvailable()
    }
  }

  /** Safety check: only .md files inside the vault can be read. */
  notePath(id: string): string | null {
    if (typeof id !== 'string' || !id.toLowerCase().endsWith('.md') || isAbsolute(id)) return null
    const full = normalize(join(this.vaultDir, id))
    const rel = relative(this.vaultDir, full)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null
    return full.split('/').join(sep)
  }

  async readNote(id: string): Promise<NoteContent> {
    const path = this.notePath(id)
    if (!path) throw new Error(`Not a note in the vault: ${id}`)
    const raw = await readFile(path, 'utf8')
    const parsed = parseNote(id, raw)
    const meta = toMeta(parsed, 0, 0, this.resolver)
    const body = stripTitleHeading(parsed.body, parsed.title)
    return {
      meta,
      displayMarkdown: wikilinksToMarkdown(
        body,
        (target) => this.resolver.resolve(target, id),
        NOTE_LINK_PREFIX
      )
    }
  }
}
