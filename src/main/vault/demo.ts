// `vault --demo`: a big fake galaxy (thousands of notes) to test looks and speed.
// Nothing is read from or written to your real vault in demo mode.
import { NOTE_LINK_PREFIX } from '@shared/api'
import type { NoteContent, NoteMeta, VaultSnapshot } from '@shared/types'
import { summarizeSubjects } from './scanner'
import type { VaultSource } from './service'

const SUBJECTS = [
  'school/math',
  'school/history',
  'school/biology',
  'school/physics',
  'school/english',
  'school/chemistry',
  'school/economics',
  'investments'
]
const WORDS =
  'revolution cell energy market derivative empire photosynthesis vector essay atom inflation integral treaty enzyme momentum poem molecule dividend theorem monarchy genome velocity novel reaction earnings'.split(
    ' '
  )

function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class DemoVault implements VaultSource {
  private notes: NoteMeta[]

  constructor(count = Number(process.env.MILKY_DEMO_COUNT) || 4000) {
    const rand = rng(42)
    const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)]
    const start = Date.now() - 400 * 86_400_000
    this.notes = []
    for (let i = 0; i < count; i++) {
      const subject = SUBJECTS[Math.floor(Math.pow(rand(), 1.3) * SUBJECTS.length)]
      const title = `${pick(WORDS)} ${pick(WORDS)} ${i + 1}`
      this.notes.push({
        id: `${subject}/demo-${i + 1}.md`,
        title: title[0].toUpperCase() + title.slice(1),
        subject,
        tags: [pick(WORDS), pick(WORDS)],
        links: [],
        created: start + (i / count) * 400 * 86_400_000,
        modified: Date.now(),
        words: 100 + Math.floor(rand() * 2000)
      })
    }
    // Mostly link within a subject, sometimes across subjects.
    for (const note of this.notes) {
      const links = Math.floor(rand() * 3)
      for (let k = 0; k < links; k++) {
        const other = this.notes[Math.floor(rand() * this.notes.length)]
        if (other !== note && (other.subject === note.subject || rand() < 0.15)) note.links.push(other.id)
      }
    }
  }

  async getSnapshot(): Promise<VaultSnapshot> {
    return {
      vaultPath: '(demo)',
      notes: this.notes,
      subjects: summarizeSubjects(this.notes),
      demo: true,
      gitAvailable: false
    }
  }

  async readNote(id: string): Promise<NoteContent> {
    const meta = this.notes.find((n) => n.id === id)
    if (!meta) throw new Error(`Unknown demo note: ${id}`)
    const links = meta.links
      .map((l) => this.notes.find((n) => n.id === l))
      .filter((n): n is NoteMeta => !!n)
      .map((n) => `- [${n.title}](${NOTE_LINK_PREFIX}${encodeURIComponent(n.id)})`)
      .join('\n')
    return {
      meta,
      displayMarkdown: `This is a **demo note** about *${meta.tags.join('* and *')}*.\n\nDemo mode shows ${this.notes.length.toLocaleString()} fake notes so you can test the galaxy. Your real vault is not touched.\n\n${links ? `## Related\n${links}\n` : ''}`
    }
  }

  async readRaw(id: string): Promise<string> {
    const meta = this.notes.find((n) => n.id === id)
    return meta ? `# ${meta.title}\nA demo note about ${meta.tags.join(' and ')}.` : ''
  }

  readonly writableDir = null

  notePath(): string | null {
    return null
  }

  filePath(): string | null {
    return null
  }
}
