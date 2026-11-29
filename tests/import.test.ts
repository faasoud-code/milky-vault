import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cleanPdfText, extractDocx, extractPdf } from '../src/main/import/extract'
import { createNote, importFiles, titleFromFileName } from '../src/main/import/importer'
import { cleanSubject, slugify } from '../src/main/import/noteFiles'
import { affectsNotes } from '../src/main/vault/watcher'
import { parseNote } from '../src/main/vault/markdown'

const fixture = (name: string) => join(__dirname, 'fixtures', name)

describe('names', () => {
  it('slugifies titles', () => {
    expect(slugify('The French Revolution (1789)!')).toBe('the-french-revolution-1789')
    expect(slugify('Économie générale')).toBe('economie-generale')
    expect(slugify('???')).toBe('note')
  })
  it('cleans subjects into safe folders', () => {
    expect(cleanSubject('School / Math')).toBe('school/math')
    expect(cleanSubject('../../etc')).toBe('etc')
    expect(cleanSubject('general')).toBe('')
    expect(cleanSubject('files/x')).toBe('')
    expect(cleanSubject('school/note')).toBe('school/note')
  })
  it('makes titles from file names', () => {
    expect(titleFromFileName('Lecture_3 - derivatives.pdf')).toBe('Lecture 3 - derivatives')
  })
})

describe('extraction', () => {
  it('reads PDF text per page and the PDF title', async () => {
    const r = await extractPdf(await readFile(fixture('cells.pdf')))
    expect(r.title).toBe('Cell Biology Basics')
    expect(r.markdown).toContain('## Page 1')
    expect(r.markdown).toContain('Cells are the basic unit of life.')
    expect(r.markdown).toContain('## Page 2')
    expect(r.markdown).toContain('Mitochondria produce energy.')
  })
  it('reads Word files as Markdown with headings and tables', async () => {
    const r = await extractDocx(await readFile(fixture('versailles.docx')))
    expect(r.title).toBe('The Treaty of Versailles')
    expect(r.markdown).toContain('**1919**')
    expect(r.markdown).toMatch(/\| Country \| Leader \|/)
  })
  it('joins broken PDF lines', () => {
    expect(cleanPdfText('A sen-\ntence that\ncontinues.\n\n\nNext')).toBe('A sentence that continues.\n\nNext')
  })
})

describe('importing into a vault', () => {
  let vault: string
  beforeAll(async () => {
    vault = await mkdtemp(join(tmpdir(), 'milky-test-'))
  })
  afterAll(() => rm(vault, { recursive: true, force: true }))

  it('saves a note per file and keeps originals in files/', async () => {
    const md = join(vault, '..', `upload-${Date.now()}.md`)
    await writeFile(md, '---\ntags: [mine]\n---\nHello [[cells]]')
    const results = await importFiles(vault, [
      { path: fixture('cells.pdf'), title: '', subject: 'School/Biology' },
      { path: fixture('versailles.docx'), title: 'Versailles', subject: 'school/history' },
      { path: md, title: 'My upload', subject: '' },
      { path: fixture('make-fixtures.py'), title: 'x', subject: '' }
    ])
    await rm(md)
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false])
    expect(results[0].noteId).toBe('school/biology/cell-biology-basics.md')
    expect(results[1].noteId).toBe('school/history/versailles.md')
    expect(results[2].noteId).toBe('my-upload.md')
    expect(results[3].error).toMatch(/not supported/)
    expect((await readdir(join(vault, 'files'))).sort()).toEqual(['cell-biology-basics.pdf', 'versailles.docx'])

    const note = parseNote('school/biology/cell-biology-basics.md', await readFile(join(vault, results[0].noteId!), 'utf8'))
    expect(note.title).toBe('Cell Biology Basics')
    expect(note.source).toBe('files/cell-biology-basics.pdf')
    expect(note.body).toContain('> Original: [[files/cell-biology-basics.pdf]]')
    const uploaded = parseNote('my-upload.md', await readFile(join(vault, 'my-upload.md'), 'utf8'))
    expect(uploaded.tags).toEqual(['mine'])
    expect(uploaded.rawLinks).toEqual(['cells'])
  })

  it('never overwrites: same title gets -2', async () => {
    const a = await createNote(vault, { title: 'Quick idea', subject: 'school/math', body: 'one', tags: [] })
    const b = await createNote(vault, { title: 'Quick idea', subject: 'school/math', body: 'two', tags: [] })
    expect([a, b]).toEqual(['school/math/quick-idea.md', 'school/math/quick-idea-2.md'])
  })
})

describe('watcher filter', () => {
  it('only reacts to notes and folders', () => {
    expect(affectsNotes('school/math/a.md')).toBe(true)
    expect(affectsNotes('school/math')).toBe(true)
    expect(affectsNotes('.git/index')).toBe(false)
    expect(affectsNotes('files/a.pdf')).toBe(false)
    expect(affectsNotes('school/photo.png')).toBe(false)
  })
})

describe('timestamps', () => {
  it('uses local time, not UTC', async () => {
    const { localTimestamp } = await import('../src/main/import/noteFiles')
    const d = new Date(2026, 0, 5, 9, 7, 3)
    expect(localTimestamp(d)).toBe('2026-01-05T09:07:03')
  })
})
