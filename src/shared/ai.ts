// Types for everything AI: settings, status, usage tracking and chat.
// Shared by the Node side and the window.

/** Where AI requests go. 'pro' = your Claude Pro plan via Claude Code. 'api' = Anthropic API (phase 5). */
export type AiSource = 'pro' | 'api'

/** What an AI call was for (shown in the usage breakdown). */
export type AiFeature = 'chat' | 'tagging' | 'study' | 'other'

export const FEATURE_LABELS: Record<AiFeature, string> = {
  chat: 'Chat',
  tagging: 'Upload tagging',
  study: 'Study tools',
  other: 'Other'
}

/** Models you can pick for the Pro plan ('default' = whatever Claude Code uses by default). */
export const PRO_MODELS = ['default', 'opus', 'sonnet', 'haiku'] as const
export type ProModel = (typeof PRO_MODELS)[number]

/** Models you can pick for the Anthropic API (prices in src/main/ai/pricing.ts). */
export const API_MODEL_IDS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const
export type ApiModel = (typeof API_MODEL_IDS)[number]

export interface AiSettings {
  source: AiSource
  /** Model for chat and study tools. */
  proChatModel: ProModel
  /** Lighter model for background work like tagging (saves your Pro limits). */
  proBackgroundModel: ProModel
  /** Let the AI tag, summarize and file new uploads automatically. */
  autoTagUploads: boolean
  /** Background tasks wait while this is on. */
  backgroundPaused: boolean

  // ── Anthropic API (optional, costs money) ──
  /** Model for chat and study tools on the API. */
  apiChatModel: ApiModel
  /** Cheaper model for background tasks on the API. */
  apiBackgroundModel: ApiModel
  /** With source 'pro': still send background tasks (tagging) to the API, chat stays on Pro. */
  apiForBackground: boolean
  /** Monthly API budget in dollars (null = no budget). */
  monthlyBudgetUsd: number | null
  /** Stop API requests when the monthly budget is used up. */
  pauseApiAtBudget: boolean
  /** Your API credit balance as you last typed it in, and when. The app subtracts spending since then. */
  creditBalanceUsd: number | null
  creditSetAt: number | null
  /** After switching to the API because the Pro limit was reached: go back to Pro at this time. */
  returnToProAt: number | null
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  source: 'pro',
  proChatModel: 'default',
  proBackgroundModel: 'haiku',
  autoTagUploads: true,
  backgroundPaused: false,
  apiChatModel: 'claude-opus-5-5',
  apiBackgroundModel: 'claude-haiku-5-5',
  apiForBackground: false,
  monthlyBudgetUsd: null,
  pauseApiAtBudget: true,
  creditBalanceUsd: null,
  creditSetAt: null,
  returnToProAt: null
}

/** What the badge says: "Pro", "API", or "Pro + API" (chat on Pro, background on the API). */
export function sourceLabel(s: Pick<AiSettings, 'source' | 'apiForBackground'>): string {
  if (s.source === 'api') return 'API'
  return s.apiForBackground ? 'Pro + API' : 'Pro'
}

/** Is the AI usable right now, and if not, why. */
export interface AiHealth {
  installed: boolean
  loggedIn: boolean
  /** e.g. "pro", "max". */
  plan?: string
  version?: string
  /** Friendly explanation + how to fix it, when not usable. */
  problem?: string
}

/** Your Pro usage as last reported by Claude Code (it reports this with every request). */
export interface ProLimits {
  /** 0..1 of the rolling 5-hour window. */
  fiveHour?: { utilization: number; resetsAt: number }
  /** 0..1 of the weekly window. */
  sevenDay?: { utilization: number; resetsAt: number }
  /** When Claude Code reported this (ms). */
  reportedAt: number
}

export interface AiStatus {
  source: AiSource
  /** "Pro", "API" or "Pro + API". */
  label: string
  health: AiHealth
  api: {
    keySet: boolean
    /** Last 4 characters of the saved key, e.g. "…a1b2". */
    keyHint?: string
    adminKeySet: boolean
    /** False when no secure keychain is available (then keys can't be saved). */
    keychainOk: boolean
  }
  /** This month's API spending against your budget. */
  budget?: { spentUsd: number; budgetUsd: number; reached: boolean; paused: boolean }
  /** Set while AI is paused because a usage limit was reached. */
  limitReached?: { message: string; resetsAt?: number }
  limits?: ProLimits
  queue: { waiting: number; running: string | null; paused: boolean }
}

/** One AI call, as stored in the usage log. */
export interface UsageRecord {
  time: number
  backend: AiSource
  model: string
  feature: AiFeature
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** What you paid (always 0 on the Pro plan). */
  costUsd: number
  /** What the same request would have cost on the API (for comparison only). */
  apiEquivalentUsd: number
  ok: boolean
  error?: string
}

/** API-only extras for the Usage page (dollars). */
export interface ApiUsageDetails {
  allTimeUsd: number
  /** Last 30 days, oldest first ("2026-11-29"). Days without spending are included with 0. */
  perDay: Array<{ day: string; costUsd: number; requests: number }>
  byModelMonth: Array<{ model: string; costUsd: number; requests: number }>
  byFeatureMonth: Array<{ feature: AiFeature; costUsd: number; requests: number }>
  mostExpensive: UsageRecord[]
  /** Credit you typed in minus what was spent since then. */
  creditRemainingUsd: number | null
  /** Anthropic's own numbers (Admin API), if you added an Admin key. */
  official?: OfficialCost
}

export interface OfficialCost {
  monthUsd: number
  /** Anthropic's data is complete up to this time (it lags 4-24 hours). */
  dataUntil: string | null
  fetchedAt: number
  error?: string
}

export interface UsageSummary {
  today: { requests: number; costUsd: number; tokens: number }
  week: { requests: number; costUsd: number; tokens: number }
  month: { requests: number; costUsd: number; tokens: number }
  byFeatureToday: Array<{ feature: AiFeature; requests: number; tokens: number }>
  byFeatureWeek: Array<{ feature: AiFeature; requests: number; tokens: number }>
  recent: UsageRecord[]
  allTime: { requests: number; costUsd: number; tokens: number }
  /** Only when asking for the API summary. */
  api?: ApiUsageDetails
}

/** Rough size/cost of a request before you send it. */
export interface AiEstimate {
  source: AiSource
  model: string
  inputTokens: number
  outputTokens: number
  /** Dollars, when it would go to the API. */
  costUsd?: number
  /** True for requests big enough to ask first. */
  large: boolean
}

// ── Chat ────────────────────────────────────────────────────────────────────

export interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
}

/** Streamed from main to the window while an answer is being written. */
export type ChatEvent =
  | { type: 'status'; text: string }
  | { type: 'text'; delta: string }
  | { type: 'done'; text: string }
  | { type: 'error'; message: string }

/** What the AI suggested for a note (subject, tags, summary, related notes). */
export interface TaggingResult {
  subject: string
  tags: string[]
  summary: string
  related: string[]
  movedTo?: string
}
