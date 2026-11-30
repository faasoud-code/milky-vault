// Settings for the Node side of the app. Change paths and folder rules here.
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Where your notes live. Override for testing with MILKY_VAULT_DIR=/some/folder. */
export const VAULT_DIR = process.env.MILKY_VAULT_DIR || join(homedir(), 'vault')

/** Uploaded originals (PDF, Word, images) go here, inside the vault. */
export const FILES_DIR_NAME = 'files'

/** Folders that are never scanned for notes, wherever they appear. */
export const IGNORED_DIR_NAMES = new Set(['.git', '.obsidian', '.trash', '.claude', 'node_modules'])

/** Folders in the vault root that are never scanned for notes. */
export const IGNORED_ROOT_DIRS = new Set([FILES_DIR_NAME])

/** Files in the vault root that are about the vault, not notes (so they are not stars). */
export const IGNORED_ROOT_FILES = new Set(['CLAUDE.md', 'README.md', 'AGENTS.md'])

/**
 * How many folder levels make a subject.
 * 2 means "school/math/chapter-1/limits.md" belongs to subject "school/math".
 */
export const SUBJECT_DEPTH = 2

/** Subject for notes placed directly in the vault root. */
export const GENERAL_SUBJECT = 'general'

// ── Search ─────────────────────────────────────────────────────────────────

/**
 * The small local model used for "search by meaning". It runs on your computer (free, offline
 * after a one-time ~130 MB download). This one understands English, Dutch, German and ~50 more
 * languages, and matches across them (an English question finds a Dutch note).
 * Smaller/faster, English only: 'Xenova/all-MiniLM-L6-v2' (~25 MB; then use 0.3 below).
 * Changing the model re-indexes everything automatically.
 */
export const EMBEDDING_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'

/** How similar (0 to 1) a note must be to show up as a "meaning" match. */
export const MEANING_MIN_SCORE = 0.4

// ── AI ─────────────────────────────────────────────────────────────────────

/** New uploads wait here until the AI has chosen their subject (then they move to that folder). */
export const INBOX_DIR = 'inbox'

/** How much of a note the AI reads when tagging it (characters). Keeps tagging cheap. */
export const TAGGING_EXCERPT_CHARS = 6000

/** How many note pieces the chat gets up front (the AI can open more notes itself). */
export const CHAT_EXCERPTS = 10

/** Most text (characters, ~10,000 tokens) sent to make flashcards or a quiz. A whole subject is cut off here. */
export const STUDY_MAX_CHARS = 40_000
