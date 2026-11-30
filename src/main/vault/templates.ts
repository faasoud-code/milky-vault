// Files created in a brand-new vault. Existing files are never overwritten.

export const VAULT_FOLDERS = ['school', 'investments', 'files']

export const VAULT_GITIGNORE = `# Obsidian's per-device window layout (changes constantly, not worth versioning)
.obsidian/workspace.json
.obsidian/workspace-mobile.json
.obsidian/cache
.trash/
.DS_Store
*.tmp
`

export const VAULT_README = `# My vault

Plain Markdown notes. Open this folder with any text editor, with Obsidian, or with the
Milky Vault app (type \`vault\` in a terminal).

- \`school/<subject>/\` - class notes, assignments, summaries
- \`investments/\` - notes per stock, and \`holdings.md\` (what I own)
- \`files/\` - uploaded originals (PDF, Word, images)

Everything is versioned with Git, so older versions can always be restored.
`

export const VAULT_CLAUDE_MD = `# CLAUDE.md - how this vault works

This folder is my personal knowledge vault: plain Markdown notes, readable without any app,
compatible with Obsidian. The Milky Vault desktop app shows it as a 3D galaxy (every note is a star).

## Folder structure
- \`school/<subject>/\` - class notes, assignments, PDFs summaries, study material.
  One folder per subject, e.g. \`school/math\`, \`school/history\`, \`school/biology\`.
  Deeper folders are fine (\`school/math/chapter-1/\`); the subject is the first two levels.
- \`investments/\` - one note per stock (e.g. \`investments/AAPL.md\`) and \`investments/holdings.md\`
  (a Markdown table: Ticker | Name | Shares | Avg cost | Currency | Last price | Price date;
  the ticker is a [[wikilink]] to the stock's note; prices are typed in by hand).
- Flashcard decks are notes tagged \`flashcards\` next to the note they were made from
  (e.g. \`school/history/french-revolution-flashcards.md\`), one card per line: \`question :: answer\`.
- \`files/\` - uploaded originals (PDF, .docx, images). Never edit or delete these.
- Notes directly in the vault root belong to the subject "general".
- \`CLAUDE.md\` and \`README.md\` describe the vault; they are not notes.

## Note format
Every note is a \`.md\` file with optional YAML frontmatter:

\`\`\`markdown
---
title: The French Revolution
subject: school/history
tags: [revolution, france, 18th-century]
created: 2026-11-29T10:00:00
summary: One or two sentences about the note.
source: files/lecture-5.pdf      # only for notes made from an uploaded file
---

# The French Revolution
Text... Link to other notes with [[Note name]] (Obsidian wikilinks).
\`\`\`

## Languages
Notes and sources can be in English, Dutch or German (sometimes mixed). Keep a note in the
language of its source. When answering, use the language of the question, and still use
notes written in other languages.

## Rules
- Keep everything plain Markdown that is readable without the app. No HTML tricks.
- Link related notes with \`[[wikilinks]]\` using the note's file name.
- File names: readable, lowercase words with dashes, e.g. \`french-revolution.md\`.
- Never modify or delete anything in \`files/\`.
- When answering questions about my notes, only use what is written here, link the notes
  you used, and say clearly when something is not in my notes. Do not make things up.
- Investments: summarize my notes and my holdings, but never give buy or sell advice.
- There is no health data in this vault, and none should be added.
- The vault is a Git repository: make small, clear commits (e.g. "Add note: French Revolution").
`

export const WELCOME_NOTE = (createdIso: string) => `---
title: Welcome to your galaxy
tags: [welcome]
created: ${createdIso}
summary: How the vault works. You can delete this note.
---

# Welcome to your galaxy

Every note in \`~/vault\` is a star. Notes in the same folder form one spiral arm with
its own colour, and notes that link to each other (like this: [[Welcome to your galaxy]])
are joined by faint glowing lines.

- Put class notes in \`school/<subject>/\`, e.g. \`school/math/derivatives.md\`.
- Put stock notes in \`investments/\`.
- Drag the galaxy to rotate it, scroll to zoom, click a star to read it.

You can delete this note whenever you like.
`
