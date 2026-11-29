// Changing existing notes: updating their frontmatter, adding a "Related" list,
// and moving a note to another subject folder.
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, normalize, relative } from 'node:path'
import matter from 'gray-matter'
import { cleanSubject } from '../import/noteFiles'

/** Full path of a note, only if it really is inside the vault. */
function notePathIn(vaultDir: string, id: string): string {
  const full = normalize(join(vaultDir, id))
  const rel = relative(vaultDir, full)
  if (!id.toLowerCase().endsWith('.md') || !rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Not a note in the vault: ${id}`)
  }
  return full
}

/** Reads a note, lets `change` edit its frontmatter and body, and writes it back. */
export async function updateNote(
  vaultDir: string,
  id: string,
  change: (data: Record<string, unknown>, body: string) => { data: Record<string, unknown>; body: string }
): Promise<void> {
  const path = notePathIn(vaultDir, id)
  const parsed = matter(await readFile(path, 'utf8'))
  const next = change({ ...parsed.data }, parsed.content)
  await writeFile(path, matter.stringify(next.body, next.data))
}

/** Adds "## Related" with [[links]] at the end of a note body (skips links already in the note). */
export function addRelatedSection(body: string, links: string[]): string {
  const missing = links.filter((l) => !body.includes(`[[${l}]]`) && !body.includes(`[[${l}|`))
  if (missing.length === 0) return body
  const list = missing.map((l) => `- [[${l}]]`).join('\n')
  const heading = /^##\s+related\s*$/im
  if (heading.test(body)) return `${body.trimEnd()}\n${list}\n`
  return `${body.trimEnd()}\n\n## Related\n${list}\n`
}

/** Moves a note into another subject folder. Returns its new id. */
export async function moveNote(vaultDir: string, id: string, subject: string): Promise<string> {
  const from = notePathIn(vaultDir, id)
  const folder = cleanSubject(subject)
  const name = id.split('/').pop()!
  const base = name.replace(/\.md$/i, '')
  const dir = folder ? join(vaultDir, ...folder.split('/')) : vaultDir
  if (normalize(dirname(from)) === normalize(dir)) return id
  await mkdir(dir, { recursive: true })
  for (let n = 1; n < 1000; n++) {
    const fileName = `${base}${n === 1 ? '' : `-${n}`}.md`
    const to = join(dir, fileName)
    if (existsSync(to)) continue
    await rename(from, to)
    return (folder ? `${folder}/` : '') + fileName
  }
  throw new Error(`Too many notes named ${name} in ${folder}`)
}
