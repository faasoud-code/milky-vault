// Matches link targets ("Derivatives", "school/math/limits", "../limits.md") to note ids,
// the same way Obsidian does: by file name anywhere in the vault, or by path.
import { posix } from 'node:path'

export class LinkResolver {
  private byPath = new Map<string, string>() // "school/math/limits" -> id
  private byName = new Map<string, string[]>() // "limits" -> [ids]

  constructor(ids: string[]) {
    for (const id of ids) {
      const noExt = id.replace(/\.md$/i, '').toLowerCase()
      this.byPath.set(noExt, id)
      const name = noExt.split('/').pop()!
      const list = this.byName.get(name) ?? []
      list.push(id)
      this.byName.set(name, list)
    }
    // When two notes share a name, prefer the one with the shortest path (Obsidian does too).
    for (const list of this.byName.values()) list.sort((a, b) => a.length - b.length)
  }

  /** Returns the note id for `target` as written inside note `fromId`, or undefined. */
  resolve(target: string, fromId: string): string | undefined {
    const clean = target.trim().replace(/\\/g, '/').replace(/\.md$/i, '')
    if (!clean) return undefined
    const lower = clean.toLowerCase()

    // 1. Relative path from the current note ("../limits", "./limits").
    const fromDir = posix.dirname(fromId)
    const relative = posix.normalize(posix.join(fromDir === '.' ? '' : fromDir, lower))
    if (!relative.startsWith('..') && this.byPath.has(relative)) return this.byPath.get(relative)

    // 2. Path from the vault root ("school/math/limits").
    const fromRoot = posix.normalize(lower.replace(/^\/+/, ''))
    if (this.byPath.has(fromRoot)) return this.byPath.get(fromRoot)

    // 3. Just a file name ("Limits"); prefer a note in the same folder.
    if (!lower.includes('/')) {
      const candidates = this.byName.get(lower)
      if (candidates?.length) {
        return candidates.find((c) => posix.dirname(c) === fromDir) ?? candidates[0]
      }
    } else {
      // "math/limits" written as a partial path: match the end of a path.
      const tail = '/' + fromRoot
      for (const [path, id] of this.byPath) if (path.endsWith(tail)) return id
    }
    return undefined
  }
}
