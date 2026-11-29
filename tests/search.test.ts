import { describe, expect, it } from 'vitest'
import type { NoteMeta } from '../src/shared/types'
import { chunkNote } from '../src/main/search/chunker'
import { openIndexDb } from '../src/main/search/db'
import type { Embedder } from '../src/main/search/embedder'
import { ftsQuery, fuse } from '../src/main/search/ranking'
import { SearchIndex } from '../src/main/search/SearchIndex'

/** Fake "meaning" model: words in the same group get the same direction. */
const GROUPS = [['energy', 'power', 'mitochondria', 'atp'], ['revolution', 'bastille', 'king', 'france'], ['stock', 'shares', 'dividend', 'apple']]
const fakeEmbedder: Embedder = {
  model: 'fake-v1',
  async embed(texts) {
    return texts.map((t) => {
      const v = new Float32Array(4)
      for (const w of t.toLowerCase().match(/[a-z]+/g) ?? []) {
        const g = GROUPS.findIndex((group) => group.includes(w))
        v[g >= 0 ? g : 3] += g >= 0 ? 1 : 0.05
      }
      const len = Math.hypot(...v) || 1
      return v.map((x) => x / len)
    })
  }
}

const note = (id: string, title: string, modified = 1, tags: string[] = []): NoteMeta => ({
  id, title, subject: id.split('/').slice(0, -1).join('/') || 'general', tags, links: [], created: 1, modified, words: 10
})

async function makeIndex(files: Record<string, string>) {
  const db = openIndexDb(':memory:')
  const index = new SearchIndex(db, async (id) => files[id], fakeEmbedder)
  return { index, db }
}

describe('ftsQuery', () => {
  it('makes a safe prefix query', () => {
    expect(ftsQuery('French revo')).toBe('"french"* AND "revo"*')
    expect(ftsQuery('a "b" OR c*', 'any')).toBe('"b"* OR "c"*') // "a" and "or" are filler words
    expect(ftsQuery('  !!! ')).toBeNull()
  })
})

describe('chunkNote', () => {
  it('splits long notes and keeps the title on each piece', () => {
    const body = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} talks about something interesting for a while.`).join('\n\n')
    const chunks = chunkNote('Big note', body)
    expect(chunks.length).toBeGreaterThan(1)
    for (const c of chunks) expect(c.startsWith('Big note\n')).toBe(true)
    expect(chunkNote('Empty', '')).toEqual(['Empty'])
  })
  it('removes markdown symbols', () => {
    expect(chunkNote('T', '# Head\n**bold** [[Other note|other]] [x](a.md)')[0]).toBe('T\nHead bold other x')
  })
})

describe('fuse', () => {
  it('puts notes found both ways first', () => {
    const info = (id: string) => ({ title: id, subject: 's' })
    const r = fuse([{ id: 'a', snippet: '' }, { id: 'b', snippet: '' }], [{ id: 'b', snippet: '' }, { id: 'c', snippet: '' }], info, 'zzz')
    expect(r.map((x) => x.id)).toEqual(['b', 'a', 'c'])
    expect(r[0].match).toBe('both')
  })
})

describe('SearchIndex', () => {
  const files: Record<string, string> = {
    'school/bio/cells.md': '---\ntitle: Cells\n---\nMitochondria produce ATP for the cell.',
    'school/history/revolution.md': '# The French Revolution\nThe storming of the Bastille in 1789.',
    'investments/AAPL.md': '# Apple\nI hold 10 shares. Dividend is small.'
  }
  const notes = [note('school/bio/cells.md', 'Cells'), note('school/history/revolution.md', 'The French Revolution'), note('investments/AAPL.md', 'Apple', 1, ['tech'])]

  it('finds by words, with prefix and highlights', async () => {
    const { index } = await makeIndex(files)
    await index.sync(notes)
    const r = await index.search('basti')
    expect(r[0].id).toBe('school/history/revolution.md')
    expect(r[0].match).toBe('words') // "basti" alone means nothing to the (fake) meaning model
    expect(r[0].snippet).toContain('\u0002Bastille\u0003')
  })

  it('finds by meaning without shared words', async () => {
    const { index } = await makeIndex(files)
    await index.sync(notes)
    await new Promise((r) => setTimeout(r, 20)) // background embedding
    const r = await index.search('power energy')
    expect(r[0]).toMatchObject({ id: 'school/bio/cells.md', match: 'meaning' })
    expect(index.status()).toMatchObject({ notes: 3, meaning: 'ready' })
  })

  it('finds by tag and title', async () => {
    const { index } = await makeIndex(files)
    await index.sync(notes)
    expect((await index.search('tech'))[0].id).toBe('investments/AAPL.md')
    expect((await index.search('french revolution'))[0].id).toBe('school/history/revolution.md')
  })

  it('updates changed notes and forgets deleted ones', async () => {
    const own = { ...files }
    const { index } = await makeIndex(own)
    await index.sync(notes)
    own['school/bio/cells.md'] = '# Cells\nRibosomes build proteins.'
    await index.sync([note('school/bio/cells.md', 'Cells', 2), notes[1]])
    expect(await index.search('ribosomes')).toHaveLength(1)
    expect((await index.search('mitochondria')).filter((r) => r.match !== 'meaning')).toHaveLength(0)
    expect(await index.search('dividend')).toHaveLength(0)
    expect(index.status().notes).toBe(2)
  })
})

describe('filler words and plain snippets', () => {
  it('skips filler words unless nothing else is left', async () => {
    const { searchTerms } = await import('../src/main/search/ranking')
    expect(searchTerms('how do cells get their energy')).toEqual(['cells', 'energy'])
    expect(searchTerms('the')).toEqual(['the'])
  })
  it('indexes plain text, not markdown symbols', async () => {
    const { markdownToPlain } = await import('../src/main/search/plainText')
    expect(markdownToPlain('> Original: [[files/a.docx]]\n# Title\nSigned in **1919**.\n| a | b |\n| --- | --- |')).toBe(
      'Original: a.docx\nTitle\nSigned in 1919 .\n a b'
    )
  })
})

describe('Dutch and German', () => {
  it('skips Dutch and German filler words too', async () => {
    const { searchTerms } = await import('../src/main/search/ranking')
    expect(searchTerms('wat weet ik over mijn Apple aandelen')).toEqual(['weet', 'apple', 'aandelen'])
    expect(searchTerms('Die Französische Revolution und der Sturm')).toEqual(['französische', 'revolution', 'sturm'])
  })
  it('finds words with or without accents and umlauts', async () => {
    const files = { 'school/de/rev.md': '# Französische Revolution\nDer Sturm auf die Bastille.' }
    const db = openIndexDb(':memory:')
    const index = new SearchIndex(db, async (id) => files[id as keyof typeof files], null)
    await index.sync([note('school/de/rev.md', 'Französische Revolution')])
    expect((await index.search('franzosische'))[0]?.id).toBe('school/de/rev.md')
    expect((await index.search('Französ'))[0]?.id).toBe('school/de/rev.md')
  })
})
