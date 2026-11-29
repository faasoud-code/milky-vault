// Cuts a note into pieces of a few sentences, so "search by meaning" can find
// the right part of a long note (a 40-page PDF is not one single meaning).
import { markdownToPlain } from './plainText'

const TARGET_CHARS = 600
const MAX_CHUNKS = 300 // very long notes: the first 300 pieces are enough to find them

function splitLong(paragraph: string): string[] {
  if (paragraph.length <= TARGET_CHARS * 1.5) return [paragraph]
  const sentences = paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph]
  const out: string[] = []
  let current = ''
  for (const s of sentences) {
    if (current && current.length + s.length > TARGET_CHARS) {
      out.push(current.trim())
      current = ''
    }
    current += s
  }
  if (current.trim()) out.push(current.trim())
  // A single giant "sentence" (e.g. a table): hard cut.
  return out.flatMap((c) =>
    c.length > TARGET_CHARS * 2 ? (c.match(new RegExp(`[\\s\\S]{1,${TARGET_CHARS}}`, 'g')) ?? [c]) : [c]
  )
}

/**
 * Returns the pieces to embed. Each piece starts with the note title, so a piece like
 * "It began in 1789" still knows it is about the French Revolution.
 */
export function chunkNote(title: string, body: string, extra = ''): string[] {
  const paragraphs = markdownToPlain(body)
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0)
    .flatMap(splitLong)

  const chunks: string[] = []
  let current = ''
  for (const p of paragraphs) {
    if (current && current.length + p.length > TARGET_CHARS) {
      chunks.push(current)
      current = ''
    }
    current = current ? `${current}\n${p}` : p
    if (chunks.length >= MAX_CHUNKS) break
  }
  if (current && chunks.length < MAX_CHUNKS) chunks.push(current)

  const head = [title, extra].filter(Boolean).join('. ')
  if (chunks.length === 0) return [head]
  return chunks.map((c) => `${head}\n${c}`)
}
