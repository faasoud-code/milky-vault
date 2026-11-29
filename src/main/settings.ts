// Your app settings, saved in ~/.config/milky-vault/settings.json (never in the vault or in Git).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DEFAULT_AI_SETTINGS, PRO_MODELS, type AiSettings } from '@shared/ai'

export class SettingsStore {
  private value: AiSettings
  private listeners = new Set<(s: AiSettings) => void>()

  constructor(private path: string) {
    this.value = this.load()
  }

  private load(): AiSettings {
    try {
      return sanitize({ ...DEFAULT_AI_SETTINGS, ...JSON.parse(readFileSync(this.path, 'utf8')) })
    } catch {
      return { ...DEFAULT_AI_SETTINGS }
    }
  }

  get(): AiSettings {
    return { ...this.value }
  }

  update(changes: Partial<AiSettings>): AiSettings {
    this.value = sanitize({ ...this.value, ...changes })
    mkdirSync(dirname(this.path), { recursive: true })
    // Write to a temporary file first, so a crash can never leave a half-written settings file.
    writeFileSync(this.path + '.tmp', JSON.stringify(this.value, null, 2))
    renameSync(this.path + '.tmp', this.path)
    for (const l of this.listeners) l(this.get())
    return this.get()
  }

  onChange(listener: (s: AiSettings) => void): void {
    this.listeners.add(listener)
  }
}

/** Keeps only known, valid values (a hand-edited file can't break the app). */
function sanitize(s: AiSettings): AiSettings {
  const model = (m: unknown, fallback: AiSettings['proChatModel']) =>
    (PRO_MODELS as readonly unknown[]).includes(m) ? (m as AiSettings['proChatModel']) : fallback
  return {
    source: s.source === 'api' ? 'api' : 'pro',
    proChatModel: model(s.proChatModel, DEFAULT_AI_SETTINGS.proChatModel),
    proBackgroundModel: model(s.proBackgroundModel, DEFAULT_AI_SETTINGS.proBackgroundModel),
    autoTagUploads: s.autoTagUploads !== false,
    backgroundPaused: s.backgroundPaused === true
  }
}
