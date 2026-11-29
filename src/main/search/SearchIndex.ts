// Keeps the search index in step with the vault and answers searches.
// Words are indexed immediately; "meaning" vectors are computed in the background.
import type { DatabaseSync } from 'node:sqlite'
import type { NoteMeta, SearchResult, SearchStatus } from '@shared/types'
import { SNIPPET_MARK_END, SNIPPET_MARK_START } from '@shared/types'
import { MEANING_MIN_SCORE } from '../config'
import { parseNote } from '../vault/markdown'
import { chunkNote } from './chunker'
import { markdownToPlain } from './plainText'
import type { Embedder } from './embedder'
import { ftsQuery, fuse, meaningSnippet, searchTerms, similarity, type Hit } from './ranking'

const BATCH = 16 // pieces embedded at a time

interface StoredVectors {
  idx: number[]
  vectors: Float32Array[]
}

export class SearchIndex {
  /** All meaning vectors in memory (small: ~1.5 KB per piece), per note. */
  private vectors = new Map<string, StoredVectors>()
  private info = new Map<string, { title: string; subject: string }>()
  private syncing: Promise<void> | null = null
  private syncAgain: NoteMeta[] | null = null
  private embedding = false
  private meaningState: SearchStatus['meaning']
  private meaningMessage: string | undefined

  constructor(
    private db: DatabaseSync,
    /** Returns a note's full text (with frontmatter). */
    private readText: (id: string) => Promise<string>,
    private embedder: Embedder | null,
    private onStatus: (status: SearchStatus) => void = () => undefined
  ) {
    this.meaningState = embedder ? 'loading' : 'off'
    if (embedder) {
      // Vectors made by a different model don't fit: forget them so they are recomputed.
      db.prepare('UPDATE chunks SET vector = NULL, model = NULL WHERE model IS NOT NULL AND model != ?').run(
        embedder.model
      )
    }
    for (const row of db.prepare('SELECT id, title, subject FROM notes').all() as Array<{
      id: string
      title: string
      subject: string
    }>) {
      this.info.set(row.id, { title: row.title, subject: row.subject })
    }
    this.loadVectors()
  }

  // ── Keeping up with the vault ─────────────────────────────────────────────

  /** Brings the index up to date with these notes. Safe to call often; runs one at a time. */
  sync(notes: NoteMeta[]): Promise<void> {
    if (this.syncing) {
      this.syncAgain = notes // remember only the newest list
      return this.syncing
    }
    this.syncing = this.doSync(notes)
      .catch((err) => console.warn('[search] sync failed:', err))
      .finally(() => {
        this.syncing = null
        const next = this.syncAgain
        this.syncAgain = null
        if (next) this.sync(next)
      })
    return this.syncing
  }

  private async doSync(notes: NoteMeta[]): Promise<void> {
    const known = new Map(
      (this.db.prepare('SELECT id, modified FROM notes').all() as Array<{ id: string; modified: number }>).map((r) => [
        r.id,
        r.modified
      ])
    )
    const current = new Set(notes.map((n) => n.id))
    const removed = [...known.keys()].filter((id) => !current.has(id))
    const changed = notes.filter((n) => known.get(n.id) !== n.modified)

    // Read changed notes first (slow part), then write everything in one quick transaction.
    const texts = new Map<string, string>()
    for (const note of changed) {
      try {
        texts.set(note.id, await this.readText(note.id))
      } catch {
        // Deleted meanwhile: the next sync removes it.
      }
    }

    this.db.exec('BEGIN')
    try {
      for (const id of removed) this.remove(id)
      for (const note of changed) {
        const raw = texts.get(note.id)
        if (raw !== undefined) this.write(note, raw)
      }
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
    this.emitStatus()
    this.embedPending()
  }

  private remove(id: string): void {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id)
    this.db.prepare('DELETE FROM notes_fts WHERE id = ?').run(id)
    this.db.prepare('DELETE FROM chunks WHERE note_id = ?').run(id)
    this.vectors.delete(id)
    this.info.delete(id)
  }

  private write(note: NoteMeta, raw: string): void {
    this.remove(note.id)
    const parsed = parseNote(note.id, raw)
    const tags = note.tags.join(' ')
    this.db
      .prepare('INSERT INTO notes (id, modified, title, subject) VALUES (?, ?, ?, ?)')
      .run(note.id, note.modified, note.title, note.subject)
    this.db
      .prepare('INSERT INTO notes_fts (id, title, tags, subject, body) VALUES (?, ?, ?, ?, ?)')
      .run(note.id, note.title, tags, note.subject.replace(/[/-]/g, ' '), markdownToPlain(parsed.body))
    const extra = [note.summary, note.tags.length ? `Tags: ${note.tags.join(', ')}` : ''].filter(Boolean).join('. ')
    const insert = this.db.prepare('INSERT INTO chunks (note_id, idx, text) VALUES (?, ?, ?)')
    chunkNote(note.title, parsed.body, extra).forEach((text, i) => insert.run(note.id, i, text))
    this.info.set(note.id, { title: note.title, subject: note.subject })
  }

  // ── Meaning vectors (background) ──────────────────────────────────────────

  private loadVectors(): void {
    this.vectors.clear()
    const rows = this.db
      .prepare('SELECT note_id, idx, vector FROM chunks WHERE vector IS NOT NULL ORDER BY note_id, idx')
      .all() as Array<{ note_id: string; idx: number; vector: Uint8Array }>
    for (const row of rows) this.addVector(row.note_id, row.idx, toFloats(row.vector))
  }

  private addVector(noteId: string, idx: number, vector: Float32Array): void {
    const entry = this.vectors.get(noteId) ?? { idx: [], vectors: [] }
    entry.idx.push(idx)
    entry.vectors.push(vector)
    this.vectors.set(noteId, entry)
  }

  /** Works through pieces without a vector, a few at a time, without blocking the app. */
  private async embedPending(): Promise<void> {
    if (!this.embedder || this.embedding) return
    this.embedding = true
    try {
      const next = this.db.prepare('SELECT note_id, idx, text FROM chunks WHERE vector IS NULL LIMIT ?')
      const save = this.db.prepare('UPDATE chunks SET vector = ?, model = ? WHERE note_id = ? AND idx = ? AND text = ?')
      for (;;) {
        const batch = next.all(BATCH) as Array<{ note_id: string; idx: number; text: string }>
        if (batch.length === 0) break
        this.meaningState = this.vectors.size === 0 && this.countEmbedded() === 0 ? 'loading' : 'indexing'
        this.emitStatus()
        const vectors = await this.embedder.embed(batch.map((c) => c.text))
        batch.forEach((c, i) => {
          // The `text = ?` check skips pieces that changed while we were busy.
          const result = save.run(fromFloats(vectors[i]), this.embedder!.model, c.note_id, c.idx, c.text)
          if (result.changes > 0) this.addVector(c.note_id, c.idx, vectors[i])
        })
        await new Promise((resolve) => setImmediate(resolve)) // let other work run in between
      }
      this.meaningState = 'ready'
      this.meaningMessage = undefined
    } catch (err) {
      this.meaningState = 'error'
      this.meaningMessage =
        this.countEmbedded() === 0
          ? 'Search by meaning needs a one-time download of a small model (~25 MB). Check your internet connection; word search works meanwhile.'
          : `Search by meaning paused: ${(err as Error).message}`
      console.warn('[search] embedding failed:', (err as Error).message)
    } finally {
      this.embedding = false
      this.emitStatus()
    }
  }

  // ── Searching ─────────────────────────────────────────────────────────────

  async search(query: string, limit = 20): Promise<SearchResult[]> {
    const words = this.searchWords(query)
    const meaning = await this.searchMeaning(query).catch(() => [])
    return fuse(words, meaning, (id) => this.info.get(id), query, limit)
  }

  private searchWords(query: string): Hit[] {
    const sql = `
      SELECT id, snippet(notes_fts, 4, ?, ?, '…', 14) AS snippet
      FROM notes_fts WHERE notes_fts MATCH ?
      ORDER BY bm25(notes_fts, 0, 10, 5, 2, 1) LIMIT 50`
    const run = (match: string | null) =>
      match
        ? (this.db.prepare(sql).all(SNIPPET_MARK_START, SNIPPET_MARK_END, match) as unknown as Hit[])
        : []
    const all = run(ftsQuery(query, 'all'))
    // Nothing has every word? Then show notes with some of them.
    return all.length > 0 || searchTerms(query).length < 2 ? all : run(ftsQuery(query, 'any'))
  }

  private async searchMeaning(query: string): Promise<Hit[]> {
    if (!this.embedder || this.vectors.size === 0 || query.trim().length < 3) return []
    const [q] = await this.embedder.embed([query.trim()])
    const scored: Array<{ id: string; idx: number; score: number }> = []
    for (const [id, entry] of this.vectors) {
      let best = -1
      let bestIdx = 0
      entry.vectors.forEach((v, i) => {
        const s = similarity(q, v)
        if (s > best) {
          best = s
          bestIdx = entry.idx[i]
        }
      })
      if (best >= MEANING_MIN_SCORE) scored.push({ id, idx: bestIdx, score: best })
    }
    scored.sort((a, b) => b.score - a.score)
    const getText = this.db.prepare('SELECT text FROM chunks WHERE note_id = ? AND idx = ?')
    return scored.slice(0, 50).map((s) => {
      const row = getText.get(s.id, s.idx) as { text: string } | undefined
      return { id: s.id, snippet: row ? meaningSnippet(row.text) : '' }
    })
  }

  /**
   * The most relevant pieces of notes for a question (for the AI chat): pieces close in meaning,
   * plus the best piece of each note that contains the words. At most `perNote` pieces per note.
   */
  async retrieve(query: string, limit = 10, perNote = 3): Promise<Array<{ id: string; title: string; text: string }>> {
    const scores = new Map<string, number>() // "noteId#idx" -> points
    const K = 60
    const addRanked = (keys: string[], weight: number) =>
      keys.forEach((key, rank) => scores.set(key, (scores.get(key) ?? 0) + weight / (K + rank)))

    // By meaning: rank every piece.
    if (this.embedder && this.vectors.size > 0 && query.trim().length >= 3) {
      const [q] = await this.embedder.embed([query.trim()]).catch(() => [undefined])
      if (q) {
        const all: Array<{ key: string; score: number }> = []
        for (const [id, entry] of this.vectors) {
          entry.vectors.forEach((v, i) => all.push({ key: `${id}#${entry.idx[i]}`, score: similarity(q, v) }))
        }
        all.sort((a, b) => b.score - a.score)
        addRanked(
          all.filter((a) => a.score >= MEANING_MIN_SCORE * 0.8).slice(0, 40).map((a) => a.key),
          1
        )
      }
    }

    // By words: for each matching note, the piece that contains the most of the words.
    const terms = searchTerms(query)
    const pieces = this.db.prepare('SELECT idx, text FROM chunks WHERE note_id = ? ORDER BY idx')
    const wordKeys = this.searchWords(query)
      .slice(0, 15)
      .map((hit) => {
        const rows = pieces.all(hit.id) as Array<{ idx: number; text: string }>
        let best = rows[0]
        let bestCount = -1
        for (const row of rows) {
          const lower = row.text.toLowerCase()
          const count = terms.filter((t) => lower.includes(t)).length
          if (count > bestCount) {
            best = row
            bestCount = count
          }
        }
        return best ? `${hit.id}#${best.idx}` : null
      })
      .filter((k): k is string => !!k)
    addRanked(wordKeys, 1)

    const perNoteCount = new Map<string, number>()
    const chosen: Array<{ id: string; title: string; text: string }> = []
    const getText = this.db.prepare('SELECT text FROM chunks WHERE note_id = ? AND idx = ?')
    for (const [key] of [...scores.entries()].sort((a, b) => b[1] - a[1])) {
      if (chosen.length >= limit) break
      const cut = key.lastIndexOf('#')
      const id = key.slice(0, cut)
      const count = perNoteCount.get(id) ?? 0
      const info = this.info.get(id)
      if (count >= perNote || !info) continue
      const row = getText.get(id, Number(key.slice(cut + 1))) as { text: string } | undefined
      if (!row) continue
      perNoteCount.set(id, count + 1)
      chosen.push({ id, title: info.title, text: row.text.split('\n').slice(1).join('\n') || row.text })
    }
    return chosen
  }

  // ── Status ────────────────────────────────────────────────────────────────

  private countEmbedded(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM chunks WHERE vector IS NOT NULL').get() as { n: number }).n
  }

  status(): SearchStatus {
    const total = (this.db.prepare('SELECT COUNT(*) AS n FROM chunks').get() as { n: number }).n
    const notes = (this.db.prepare('SELECT COUNT(*) AS n FROM notes').get() as { n: number }).n
    const embedded = this.countEmbedded()
    let meaning = this.meaningState
    if (meaning !== 'off' && meaning !== 'error' && !this.embedding) meaning = embedded >= total ? 'ready' : meaning
    return { notes, meaning, embedded, total, message: this.meaningMessage }
  }

  private emitStatus(): void {
    this.onStatus(this.status())
  }
}

function toFloats(bytes: Uint8Array): Float32Array {
  // Copy into a fresh, correctly aligned buffer.
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Float32Array(copy.buffer)
}

function fromFloats(vector: Float32Array): Uint8Array {
  return new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength)
}
