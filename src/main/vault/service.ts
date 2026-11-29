// The one place the app reads the vault from. The window asks this (through IPC)
// for the list of notes and for a note's text.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join, normalize, relative, sep } from 'node:path'
import { FILE_LINK_PREFIX, NOTE_LINK_PREFIX, VAULT_IMAGE_PREFIX } from '@shared/api'
import type { NoteContent, VaultSnapshot } from '@shared/types'
import { ensureRepo, isGitAvailable } from './git'
import { addWelcomeNote, ensureVault } from './init'
import { LinkResolver } from './links'
import { parseNote, rewriteRelativeImages, stripTitleHeading, wikilinksToMarkdown } from './markdown'
import { scanVault, toMeta } from './scanner'

/** Anything that can supply notes: the real vault, or the demo galaxy. */
export interface VaultSource {
  getSnapshot(): Promise<VaultSnapshot>
  readNote(id: string): Promise<NoteContent>
  /** The note file's full text (frontmatter included), for the search index. */
  readRaw(id: string): Promise<string>
  /** Absolute file path of a note, or null if it is not a real file. */
  notePath(id: string): string | null
  /** Absolute path of any file inside the vault (e.g. "files/a.pdf"), or null. */
  filePath(rel: string): string | null
  /** Folder of the vault, or null in demo mode (nothing can be written). */
  readonly writableDir: string | null
}

export class FileVault implements VaultSource {
  private resolver = new LinkResolver([])

  constructor(readonly vaultDir: string) {}

  get writableDir(): string {
    return this.vaultDir
  }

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

  /** Safety check: only files inside the vault can be reached. */
  filePath(relPath: string): string | null {
    if (typeof relPath !== 'string' || !relPath || isAbsolute(relPath)) return null
    const full = normalize(join(this.vaultDir, relPath))
    const rel = relative(this.vaultDir, full)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null
    return full.split('/').join(sep)
  }

  /** Like filePath, but only for .md notes. */
  notePath(id: string): string | null {
    if (typeof id !== 'string' || !id.toLowerCase().endsWith('.md')) return null
    return this.filePath(id)
  }

  async readRaw(id: string): Promise<string> {
    const path = this.notePath(id)
    if (!path) throw new Error(`Not a note in the vault: ${id}`)
    return readFile(path, 'utf8')
  }

  async readNote(id: string): Promise<NoteContent> {
    const raw = await this.readRaw(id)
    const parsed = parseNote(id, raw)
    const meta = toMeta(parsed, 0, 0, this.resolver)
    const body = rewriteRelativeImages(stripTitleHeading(parsed.body, parsed.title), id, VAULT_IMAGE_PREFIX)
    return {
      meta,
      displayMarkdown: wikilinksToMarkdown(body, {
        resolve: (target) => this.resolver.resolve(target, id),
        notePrefix: NOTE_LINK_PREFIX,
        filePrefix: FILE_LINK_PREFIX,
        imagePrefix: VAULT_IMAGE_PREFIX
      })
    }
  }
}
