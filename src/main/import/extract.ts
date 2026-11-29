// Turns an uploaded file into Markdown text.
import { readFile } from 'node:fs/promises'
import mammoth from 'mammoth'
import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
import type { FileKind } from './fileTypes'

export interface Extracted {
  /** The note body (Markdown). Empty when the file has no readable text. */
  markdown: string
  /** A title found inside the file (Word heading, Markdown frontmatter), if any. */
  title?: string
  /** Problems worth telling the user about, e.g. "no text found". */
  warning?: string
}

export async function extractFile(path: string, kind: FileKind): Promise<Extracted> {
  switch (kind) {
    case 'pdf':
      return extractPdf(await readFile(path))
    case 'docx':
      return extractDocx(await readFile(path))
    case 'markdown':
    case 'text':
      return { markdown: await readFile(path, 'utf8') }
    case 'image':
      // Reading text from images (OCR) or describing them comes with the AI in phase 4.
      return { markdown: '' }
  }
}

/** PDF: text per page, with "## Page N" headings so you can find things in the original. */
export async function extractPdf(data: Buffer): Promise<Extracted> {
  // unpdf is an ES module, so it is loaded with import() from our CommonJS build.
  const { extractText, getMeta } = await import('unpdf')
  const bytes = new Uint8Array(data)
  const { text } = await extractText(bytes.slice(), { mergePages: false })
  let title: string | undefined
  try {
    const meta = await getMeta(bytes.slice())
    const t = (meta.info as unknown as Record<string, unknown> | undefined)?.Title
    if (typeof t === 'string' && t.trim() && !/^untitled|^microsoft word/i.test(t.trim())) title = t.trim()
  } catch {
    // No metadata: fine.
  }

  const pages = text.map(cleanPdfText)
  if (pages.every((p) => !p)) {
    return { markdown: '', title, warning: 'No text found in this PDF (it may be a scan). The original is saved.' }
  }
  const markdown =
    pages.length === 1
      ? pages[0]
      : pages.map((p, i) => (p ? `## Page ${i + 1}\n\n${p}` : '')).filter(Boolean).join('\n\n')
  return { markdown, title }
}

/** Joins the broken lines PDFs produce back into paragraphs. */
export function cleanPdfText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/-\n(?=\p{Ll})/gu, '') // words split with a hyphen at the end of a line
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/([^\n])\n(?=[^\n•\-*\d])/g, '$1 ') // single line breaks inside a paragraph
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** Word (.docx): converted to HTML by mammoth, then to Markdown (keeps headings, lists, tables). */
export async function extractDocx(data: Buffer): Promise<Extracted> {
  const { value: html } = await mammoth.convertToHtml(
    { buffer: data },
    // Images inside the Word file are left out of the note; the original keeps them.
    { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) }
  )
  const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' })
  turndown.use(gfm)
  turndown.addRule('anyTable', { filter: 'table', replacement: (_content, node) => tableToMarkdown(node as unknown as TableNode) })
  turndown.remove('img')
  const markdown = turndown.turndown(html).replace(/\n{3,}/g, '\n\n').trim()
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim()
  if (!markdown) return { markdown: '', warning: 'No text found in this Word file.' }
  return { markdown, title }
}

/** The bits of an HTML element that the table rule needs. */
interface TableNode {
  textContent: string | null
  querySelectorAll(selector: string): ArrayLike<TableNode>
}

/** Any HTML table -> a Markdown table. Word tables often have no header row, so the first row becomes it. */
function tableToMarkdown(table: TableNode): string {
  const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.querySelectorAll('th, td')).map((cell) =>
      (cell.textContent ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()
    )
  )
  if (rows.length === 0) return ''
  const width = Math.max(...rows.map((r) => r.length))
  const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`
  const [head, ...body] = rows
  return `\n\n${[line(head), line(Array(width).fill('---')), ...body.map(line)].join('\n')}\n\n`
}
