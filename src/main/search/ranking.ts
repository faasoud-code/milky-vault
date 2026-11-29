// Pure helpers for search: turning what you type into a safe SQLite query,
// and merging "word" hits with "meaning" hits into one ranked list.
import type { SearchResult } from '@shared/types'

/** Little words that match almost every note (English, Dutch, German). Skipped, unless they are all you typed. */
const FILLER_WORDS = new Set(
  [
    // English
    'a an and are as at be but by can do does did for from get got had has have how i in is it its me my of on or our so than that the their them then there these they this to was we were what when where which who why will with you your',
    // Dutch
    'de het een en van in is dat op te zijn voor met als aan er maar om ook dan of wat hoe wie waar wanneer waarom ik je jij mijn mij we wij ze zij hun bij naar over uit door was waren heb heeft hebben kan kun worden wordt niet geen nog al zo die dit deze',
    // German
    'der die das den dem des ein eine einer eines einem einen und oder aber im ist sind war waren zu zum zur mit von vom für auf am als auch es er sie wir ich du mein meine wie wer wo wann warum nicht kein keine noch dass bei aus nach über um haben hat habe wird werden können'
  ]
    .join(' ')
    .split(' ')
)

/** The words in what you typed (letters and digits only, so nothing can break the query). */
export function searchTerms(input: string): string[] {
  const all = (input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 12)
  const meaningful = all.filter((w) => !FILLER_WORDS.has(w))
  return meaningful.length > 0 ? meaningful : all
}

/**
 * "french revo" -> `"french"* AND "revo"*`: every word must appear, and each word may be the
 * start of a longer one, so results show up while you're still typing.
 */
export function ftsQuery(input: string, mode: 'all' | 'any' = 'all'): string | null {
  const terms = searchTerms(input)
  if (terms.length === 0) return null
  return terms.map((t) => `"${t}"*`).join(mode === 'all' ? ' AND ' : ' OR ')
}

export interface Hit {
  id: string
  snippet: string
}

/**
 * Reciprocal rank fusion: a note gets 1/(60 + its rank) from each list it appears in.
 * Notes found by both words and meaning naturally rise to the top.
 */
export function fuse(
  wordHits: Hit[],
  meaningHits: Hit[],
  info: (id: string) => { title: string; subject: string } | undefined,
  query: string,
  limit = 20
): SearchResult[] {
  const K = 60
  const merged = new Map<string, SearchResult>()
  const add = (hits: Hit[], kind: 'words' | 'meaning', weight: number) => {
    hits.forEach((hit, rank) => {
      const meta = info(hit.id)
      if (!meta) return
      const existing = merged.get(hit.id)
      const points = weight / (K + rank)
      if (existing) {
        existing.score += points
        existing.match = 'both'
      } else {
        merged.set(hit.id, { id: hit.id, ...meta, snippet: hit.snippet, match: kind, score: points })
      }
    })
  }
  add(wordHits, 'words', 1)
  add(meaningHits, 'meaning', 0.9)

  // A title that contains exactly what you typed is almost always what you want.
  const q = query.trim().toLowerCase()
  for (const r of merged.values()) {
    const title = r.title.toLowerCase()
    if (q && title === q) r.score += 0.05
    else if (q && title.includes(q)) r.score += 0.02
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Dot product of two normalized vectors = how similar they are (1 = same meaning). */
export function similarity(a: Float32Array, b: Float32Array): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

/** Shortens a meaning-match piece to a readable snippet (drops the title line we added). */
export function meaningSnippet(chunk: string, max = 180): string {
  const text = chunk.split('\n').slice(1).join(' ').trim() || chunk
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text
}
