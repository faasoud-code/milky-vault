// ─────────────────────────────────────────────────────────────────────────────
//  ALL AI INSTRUCTIONS LIVE HERE. Change how the AI behaves by editing this text.
// ─────────────────────────────────────────────────────────────────────────────
import type { SubjectInfo } from '@shared/types'

// ── Upload tagging ──────────────────────────────────────────────────────────

export const TAGGING_SYSTEM = `You file study notes in a student's personal knowledge vault.
Notes can be in English, Dutch or German. Reply only with the requested JSON.`

export const TAGGING_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string', description: 'Folder path, e.g. "school/history"' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 8 },
    summary: { type: 'string' },
    related: { type: 'array', items: { type: 'integer' } }
  },
  required: ['subject', 'tags', 'summary', 'related'],
  additionalProperties: false
}

export function taggingPrompt(input: {
  title: string
  excerpt: string
  subjects: SubjectInfo[]
  candidates: Array<{ title: string; subject: string }>
}): string {
  const subjects = input.subjects
    .filter((s) => s.id !== 'inbox' && s.id !== 'general')
    .map((s) => `- ${s.id} (${s.noteCount} notes)`)
    .join('\n')
  const candidates = input.candidates.map((c, i) => `${i + 1}. ${c.title} (${c.subject})`).join('\n')
  return `Existing subject folders (choose one of these when it fits):
${subjects || '(none yet)'}

If none fits, make a new folder: "school/<subject>" for school material (lowercase English, e.g. "school/biology"),
"investments" for anything about stocks, shares or investing, or "general" for anything else.

Note title: ${input.title}
Note text (may be cut off):
"""
${input.excerpt}
"""

Possibly related notes (pick only the ones that are really about the same topic; may be none):
${candidates || '(none)'}

Return:
- subject: the folder path
- tags: 3 to 7 short lowercase ENGLISH tags (also for Dutch or German notes), hyphens instead of spaces, no "#"
- summary: 1 or 2 sentences in the SAME language as the note
- related: the numbers of the related notes from the list (empty if none)`
}

// ── Chat with your vault ────────────────────────────────────────────────────

export const CHAT_SYSTEM = `You are the study assistant inside Milky Vault, a student's personal knowledge vault:
Markdown notes in the current folder (school subjects in school/<subject>/, stock notes in investments/).

Rules:
1. Answer ONLY from the student's notes: the excerpts below, plus notes you open yourself with your
   read-only tools for searching and reading notes. Do not add facts from your own knowledge.
2. If the notes don't contain the answer, say so clearly at the start ("I couldn't find this in your
   notes."), then briefly say what is missing. Never make things up.
3. Cite every note you used as a wikilink with its path without ".md", for example
   [[school/history/french-revolution]], right after the sentence it supports.
4. Answer in the language of the question, even when the notes are in another language
   (notes can be English, Dutch or German).
5. Investments: you may summarize the student's notes and holdings, but never give buy, sell or hold
   advice or price predictions. If asked for that, say you can't give investment advice.
6. Don't describe your searching ("Let me look..."); just give the answer. Use clear Markdown
   (short headings, lists, tables) when it helps.
7. Study requests (quiz questions, flashcards, summaries, explanations) are welcome, based only on the notes.
Files in files/ are uploaded originals (PDF, Word); their text is already in the matching notes.`

export function chatPrompt(input: {
  question: string
  history: Array<{ role: 'user' | 'assistant'; text: string }>
  excerpts: Array<{ id: string; title: string; text: string }>
}): string {
  const excerpts = input.excerpts
    .map((e) => `<note path="${e.id.replace(/\.md$/i, '')}" title="${e.title.replace(/"/g, "'")}">\n${e.text}\n</note>`)
    .join('\n\n')
  const history = input.history
    .slice(-6)
    .map((t) => `${t.role === 'user' ? 'Student' : 'You'}: ${t.text.slice(0, 2000)}`)
    .join('\n\n')
  return `Excerpts the app's search found for this question (may be incomplete; open notes yourself if needed):

${excerpts || '(no matching notes found)'}

${history ? `Conversation so far:\n${history}\n\n` : ''}Question: ${input.question}`
}

// ── Study tools: flashcards and quizzes ─────────────────────────────────────

export const STUDY_SYSTEM = `You make study material for a student from their own notes.
Rules:
1. Use ONLY facts that are in the notes below. Never add facts from your own knowledge.
2. Write in the language of the notes (English, Dutch or German). If the notes mix languages,
   use the language most of the text is in.
3. Focus on what matters for a test: key facts, definitions, causes and effects, dates, formulas.
4. Investments notes: ask about facts in the notes only; never about whether to buy, sell or hold.
Reply only with the requested JSON.`

export const FLASHCARDS_SCHEMA = {
  type: 'object',
  properties: {
    cards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
        additionalProperties: false
      }
    }
  },
  required: ['cards'],
  additionalProperties: false
}

export const QUIZ_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          choices: { type: 'array', items: { type: 'string' } },
          answer: { type: 'integer', description: 'Index (0-3) of the right choice' },
          explanation: { type: 'string' },
          source: { type: 'integer', description: 'Number of the note the question is based on' }
        },
        required: ['question', 'choices', 'answer', 'explanation', 'source'],
        additionalProperties: false
      }
    }
  },
  required: ['questions'],
  additionalProperties: false
}

/** The notes, numbered so the AI can say which one a question comes from. */
function numberedNotes(notes: Array<{ title: string; text: string }>): string {
  return notes.map((n, i) => `<note number="${i + 1}" title="${n.title.replace(/"/g, "'")}">\n${n.text}\n</note>`).join('\n\n')
}

export function flashcardsPrompt(input: { notes: Array<{ title: string; text: string }>; count: number; existing: string[] }): string {
  const existing = input.existing.length
    ? `\nThe deck already has these questions; make DIFFERENT ones:\n${input.existing.map((q) => `- ${q}`).join('\n')}\n`
    : ''
  return `${numberedNotes(input.notes)}
${existing}
Make ${input.count} flashcards from these notes.
- front: one short, clear question (one line).
- back: the answer in a few words or one sentence (one line).
- One fact per card. No yes/no questions. Don't repeat cards.`
}

export function quizPrompt(input: { notes: Array<{ title: string; text: string }>; count: number }): string {
  return `${numberedNotes(input.notes)}

Make a multiple-choice quiz of ${input.count} questions from these notes.
- choices: exactly 4 answers, one right; the wrong ones believable but clearly wrong according to the notes.
- answer: the index (0 to 3) of the right choice.
- explanation: one or two sentences on why it is right, based on the notes.
- source: the number of the note the question comes from.
- Mix easy and harder questions, and cover different parts of the notes.`
}
