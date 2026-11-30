// The contract between the window (renderer) and the Node side (main).
// The renderer calls `window.vault.<method>()`; the preload forwards it over IPC.
import type { AiEstimate, AiSettings, AiSource, AiStatus, ChatEvent, ChatTurn, TaggingResult, UsageSummary } from './ai'
import type { Holding, HoldingsFile } from './investments'
import type { LookSettings } from './look'
import type { Deck, DeckSummary, Quiz, StudyKind, StudyPrep, StudyScope } from './study'
import type {
  NewNoteInput,
  NoteContent,
  UploadCandidate,
  UploadItem,
  SearchResult,
  SearchStatus,
  UploadResult,
  VaultSnapshot
} from './types'

export const IPC = {
  getSnapshot: 'vault:getSnapshot',
  readNote: 'vault:readNote',
  openNoteFile: 'vault:openNoteFile',
  showNoteInFolder: 'vault:showNoteInFolder',
  openVaultFile: 'vault:openVaultFile',
  pickFiles: 'upload:pickFiles',
  inspectFiles: 'upload:inspectFiles',
  importFiles: 'upload:importFiles',
  createNote: 'vault:createNote',
  openExternal: 'app:openExternal',
  search: 'search:query',
  searchStatus: 'search:status',
  moveNote: 'vault:moveNote',
  aiStatus: 'ai:status',
  aiRecheck: 'ai:recheck',
  aiTagNote: 'ai:tagNote',
  aiTagged: 'ai:tagged',
  chatAsk: 'ai:chat',
  chatCancel: 'ai:chatCancel',
  chatEvent: 'ai:chatEvent',
  usageSummary: 'usage:summary',
  usageChanged: 'usage:changed',
  getSettings: 'settings:get',
  updateSettings: 'settings:update',
  aiBudget: 'ai:budget',
  aiEstimate: 'ai:estimate',
  setApiKey: 'keys:setApi',
  setAdminKey: 'keys:setAdmin',
  removeKey: 'keys:remove',
  useApiUntilReset: 'ai:useApiUntilReset',
  studyPrepare: 'study:prepare',
  studyDecks: 'study:decks',
  studyDeck: 'study:deck',
  studyMakeCards: 'study:makeCards',
  studyQuiz: 'study:quiz',
  studyCancel: 'study:cancel',
  studyReview: 'study:review',
  holdingsGet: 'investments:holdings',
  holdingsSave: 'investments:saveHoldings',
  stockNoteCreate: 'investments:stockNote',
  lookGet: 'look:get',
  lookSave: 'look:save',
  /** Event from main to window: notes were added, changed or removed. */
  vaultChanged: 'vault:changed'
} as const

export interface VaultApi {
  getSnapshot(): Promise<VaultSnapshot>
  readNote(id: string): Promise<NoteContent>
  /** Opens the .md file in your default editor. */
  openNoteFile(id: string): Promise<void>
  showNoteInFolder(id: string): Promise<void>
  /** Opens any file inside the vault (e.g. "files/lecture.pdf") in its default app. */
  openVaultFile(path: string): Promise<void>

  /** Shows the "Upload" file picker. Returns the chosen files (empty if cancelled). */
  pickFiles(): Promise<UploadCandidate[]>
  /** Checks dropped files: type, size and a suggested title. */
  inspectFiles(paths: string[]): Promise<UploadCandidate[]>
  /** The path of a dropped file (browsers hide it, Electron can tell). */
  pathForFile(file: File): string
  importFiles(items: UploadItem[]): Promise<UploadResult[]>
  /** Saves a quick note. Returns its id. */
  createNote(input: NewNoteInput): Promise<string>

  /** Searches by words and by meaning (all on this computer, no AI costs). */
  search(query: string): Promise<SearchResult[]>
  searchStatus(): Promise<SearchStatus>
  /** Runs `callback` whenever indexing makes progress. Returns a function that stops listening. */
  onSearchStatus(callback: (status: SearchStatus) => void): () => void

  /** Moves a note to another subject folder. Returns its new id. */
  moveNote(id: string, subject: string): Promise<string>

  // ── AI (phase 4) ──
  aiStatus(): Promise<AiStatus>
  /** Checks again whether Claude Code is installed and logged in. */
  aiRecheck(): Promise<AiStatus>
  onAiStatus(callback: (status: AiStatus) => void): () => void
  /** Tags one note with AI right now (subject suggestion, tags, summary, related links). */
  aiTagNote(id: string): Promise<TaggingResult | null>
  /** Fires when background tagging finished a note. */
  onAiTagged(callback: (info: { noteId: string; title: string; result: TaggingResult }) => void): () => void
  /** Asks the vault chat a question; the answer arrives through onChatEvent with the same requestId. */
  chatAsk(requestId: string, question: string, history: ChatTurn[]): Promise<void>
  chatCancel(requestId: string): Promise<void>
  onChatEvent(callback: (requestId: string, event: ChatEvent) => void): () => void
  usageSummary(source: AiSource): Promise<UsageSummary>
  onUsageChanged(callback: () => void): () => void
  getSettings(): Promise<AiSettings>
  updateSettings(changes: Partial<AiSettings>): Promise<AiSettings>

  // ── API backend (phase 5) ──
  /** Fires when API spending passes 50%, 80% or 100% of the monthly budget. */
  onBudgetWarning(callback: (info: { level: number; spentUsd: number; budgetUsd: number }) => void): () => void
  /** Rough cost/size of a request before sending it (chars = text length that will be sent). */
  aiEstimate(tier: 'chat' | 'background', chars: number, outputTokens?: number): Promise<AiEstimate>
  /** Checks the key with Anthropic and saves it in the system keychain. */
  setApiKey(key: string): Promise<AiStatus>
  setAdminKey(key: string): Promise<AiStatus>
  removeKey(which: 'api' | 'admin'): Promise<AiStatus>
  /** Pro limit reached: switch to the API until the limit resets (then back to Pro). */
  useApiUntilReset(): Promise<AiStatus>

  // ── Study tools (phase 6) ──
  /** Size and rough cost before making flashcards or a quiz; also tells if a deck exists already. */
  studyPrepare(scope: StudyScope, kind: StudyKind, count: number): Promise<StudyPrep>
  /** Every flashcards deck in the vault, with how many cards are due. */
  studyDecks(): Promise<DeckSummary[]>
  studyDeck(id: string): Promise<Deck>
  /** Makes flashcards with AI (a new deck note, or more cards in the existing one). */
  studyMakeCards(requestId: string, scope: StudyScope, count: number): Promise<Deck>
  /** Makes a multiple-choice quiz with AI (not saved). */
  studyQuiz(requestId: string, scope: StudyScope, count: number): Promise<Quiz>
  studyCancel(requestId: string): Promise<void>
  /** Saves your answer to a card: knew it (moves up a box) or not (back to the start). */
  studyReview(cardKey: string, knewIt: boolean): Promise<{ box: number; due: number }>

  // ── Investments (phase 6): your own records, no prices from the internet, no advice ──
  holdingsGet(): Promise<HoldingsFile>
  /** Writes the holdings table into investments/holdings.md (the text around it is kept). */
  holdingsSave(holdings: Holding[]): Promise<void>
  /** Makes investments/<TICKER>.md from a template (or returns the existing note). Returns its id. */
  stockNoteCreate(ticker: string, name: string): Promise<string>

  // ── Look (phase 7) ──
  /** Your changes to colors, glow and speeds (empty = the defaults in theme.ts). */
  lookGet(): Promise<LookSettings>
  lookSave(look: LookSettings): Promise<LookSettings>

  /** Opens an http(s) link in your browser. */
  openExternal(url: string): Promise<void>
  /** Runs `callback` whenever the vault changes. Returns a function that stops listening. */
  onVaultChanged(callback: () => void): () => void
}

/** Links inside the note panel that point to another note look like `#note=<id>`. */
export const NOTE_LINK_PREFIX = '#note='
/** Links to other vault files (PDF originals...) look like `#file=files/lecture.pdf`. */
export const FILE_LINK_PREFIX = '#file='
/** Images from the vault are loaded from `vault://file/<path>`. */
export const VAULT_IMAGE_PREFIX = 'vault://file/'
