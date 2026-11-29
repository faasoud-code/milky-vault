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
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  source: 'pro',
  proChatModel: 'default',
  proBackgroundModel: 'haiku',
  autoTagUploads: true,
  backgroundPaused: false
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
  health: AiHealth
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

export interface UsageSummary {
  today: { requests: number; costUsd: number; tokens: number }
  week: { requests: number; costUsd: number; tokens: number }
  month: { requests: number; costUsd: number; tokens: number }
  byFeatureToday: Array<{ feature: AiFeature; requests: number; tokens: number }>
  byFeatureWeek: Array<{ feature: AiFeature; requests: number; tokens: number }>
  recent: UsageRecord[]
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
