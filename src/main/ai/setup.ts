// Builds the AI parts (settings, keys, usage log, the two backends, background queue, official
// cost sync) and answers the window's AI requests. Called once from index.ts.
import { BrowserWindow, ipcMain } from 'electron'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { IPC } from '@shared/api'
import type { AiSettings, AiSource, ChatTurn } from '@shared/ai'
import { openAppDb } from '../appDb'
import { INBOX_DIR } from '../config'
import type { SearchIndex } from '../search/SearchIndex'
import { SecretStore, type SecretName } from '../secrets'
import { SettingsStore } from '../settings'
import { commitAll } from '../vault/git'
import { moveNote } from '../vault/noteEdit'
import type { VaultSource } from '../vault/service'
import { AiService } from './AiService'
import { ApiProvider } from './apiProvider'
import { fetchMonthCost, OfficialCostSync } from './officialCost'
import { BackgroundQueue } from './BackgroundQueue'
import { answerQuestion } from './chat'
import { AiError, OffProvider } from './provider'
import { ProProvider } from './proProvider'
import { tagNote, type TaggingDeps } from './tagging'

export interface AiSetup {
  /** The AI front desk, for other features (study tools). */
  service: AiService
  /** The app's database (usage log, queue, study progress). */
  db: DatabaseSync
  /** Subject folder for an upload: "" (AI decides) becomes inbox/ while auto-tagging is on. */
  uploadSubject(subject: string): string
  /** A note was saved by the app: queue it for AI tagging (if turned on). */
  noteSaved(id: string): void
}

const asString = (v: unknown, max = 100_000): string => String(v ?? '').slice(0, max)

export function setupAi(opts: {
  dataDir: string
  source: VaultSource
  search: SearchIndex
  demo: boolean
  window: () => BrowserWindow | null
}): AiSetup {
  const { source, search } = opts
  const send = (channel: string, ...args: unknown[]) => opts.window()?.webContents.send(channel, ...args)

  const db = openAppDb(join(opts.dataDir, 'app.db'))
  const settings = new SettingsStore(join(opts.dataDir, 'settings.json'))
  const secrets = new SecretStore(join(opts.dataDir, 'secrets'))
  const vaultDir = source.writableDir
  const off = opts.demo || !vaultDir
  const offProvider = new OffProvider('AI features are off in demo mode. Start the app with `vault` to use them.')

  let ai: AiService
  const emitStatus = () => ai.status().then((s) => send(IPC.aiStatus, s), () => undefined)
  ai = new AiService(
    db,
    settings,
    {
      pro: off ? offProvider : new ProProvider(vaultDir, () => settings.get()),
      api: off ? offProvider : new ApiProvider(secrets, () => settings.get(), vaultDir, search)
    },
    {
      status: emitStatus,
      usage: () => send(IPC.usageChanged),
      budget: (info) => send(IPC.aiBudget, info)
    },
    secrets
  )
  const official = new OfficialCostSync(db, secrets, () => send(IPC.usageChanged))
  official.start()

  const deps: TaggingDeps = {
    ai,
    vaultDir: vaultDir ?? '',
    search,
    subjects: async () => (await source.getSnapshot()).subjects,
    onMoved: (oldId, newId) => queue.rename(oldId, newId)
  }
  const queue = new BackgroundQueue(
    db,
    ai,
    settings,
    async (noteId) => {
      const result = await tagNote(deps, noteId)
      if (result) send(IPC.aiTagged, { noteId: result.movedTo ?? noteId, title: noteId, result })
    },
    emitStatus
  )
  queue.retryFailed() // finish tasks left over from last time (and retry ones that failed)

  // Notice when a limit pause is over (and when to go back to Pro), even if nothing else happens.
  setInterval(() => {
    ai.activeLimit('pro')
    ai.activeLimit('api')
  }, 60_000).unref()

  // ── Requests from the window ──
  ipcMain.handle(IPC.aiStatus, () => ai.status())
  ipcMain.handle(IPC.aiRecheck, async () => {
    await ai.getHealth(undefined, true)
    queue.retryFailed()
    return ai.status()
  })
  ipcMain.handle(IPC.getSettings, () => settings.get())
  ipcMain.handle(IPC.updateSettings, (_e, changes: unknown) => {
    const next = settings.update((changes ?? {}) as Partial<AiSettings>)
    emitStatus()
    return next
  })
  ipcMain.handle(IPC.usageSummary, (_e, src: unknown) => ai.usageSummary(src === 'api' ? 'api' : ('pro' as AiSource)))

  ipcMain.handle(IPC.aiEstimate, (_e, tier: unknown, chars: unknown, outTokens: unknown) =>
    ai.estimate(tier === 'background' ? 'background' : 'chat', Math.max(0, Number(chars) || 0), Number(outTokens) || undefined)
  )

  // API keys: checked with Anthropic first, then stored in the keychain. Only "saved or not" goes back.
  const saveKey = async (name: SecretName, key: unknown) => {
    const value = asString(key, 500).trim()
    if (!value) throw new Error('Paste a key first.')
    if (name === 'anthropic-api-key') {
      if (!value.startsWith('sk-ant-')) throw new Error('That does not look like an Anthropic API key (it starts with "sk-ant-").')
      await ApiProvider.validateKey(value)
    } else {
      if (!value.startsWith('sk-ant-admin')) throw new Error('An Admin API key starts with "sk-ant-admin".')
      await fetchMonthCost(value) // checks the key can read costs
    }
    await secrets.set(name, value)
    ai.resetHealth()
    if (name === 'anthropic-admin-key') void official.refresh()
    queue.retryFailed()
    return ai.status()
  }
  ipcMain.handle(IPC.setApiKey, (_e, key: unknown) => saveKey('anthropic-api-key', key))
  ipcMain.handle(IPC.setAdminKey, (_e, key: unknown) => saveKey('anthropic-admin-key', key))
  ipcMain.handle(IPC.removeKey, async (_e, which: unknown) => {
    await secrets.remove(which === 'admin' ? 'anthropic-admin-key' : 'anthropic-api-key')
    ai.resetHealth()
    return ai.status()
  })

  /** Pro limit reached: use the API until the reset (only when you click the button). */
  ipcMain.handle(IPC.useApiUntilReset, async () => {
    const limit = ai.activeLimit('pro')
    settings.update({ source: 'api', returnToProAt: limit?.resetsAt ?? Date.now() + 5 * 60 * 60_000 })
    queue.kick()
    return ai.status()
  })

  ipcMain.handle(IPC.aiTagNote, async (_e, id: unknown) => {
    if (!vaultDir) throw new Error('Demo mode: nothing can be changed.')
    const result = await tagNote(deps, asString(id, 1000))
    return result
  })

  ipcMain.handle(IPC.moveNote, async (_e, id: unknown, subject: unknown) => {
    if (!vaultDir) throw new Error('Demo mode: nothing can be changed.')
    const oldId = asString(id, 1000)
    const newId = await moveNote(vaultDir, oldId, asString(subject, 200))
    if (newId !== oldId) {
      queue.rename(oldId, newId)
      await commitAll(vaultDir, `Move note: ${oldId} → ${newId}`).catch(() => false)
    }
    return newId
  })

  const chats = new Map<string, AbortController>()
  ipcMain.handle(IPC.chatAsk, async (event, requestId: unknown, question: unknown, history: unknown) => {
    const id = asString(requestId, 100)
    const controller = new AbortController()
    chats.set(id, controller)
    const emit = (ev: Parameters<Parameters<typeof answerQuestion>[3]>[0]) => {
      if (!event.sender.isDestroyed()) event.sender.send(IPC.chatEvent, id, ev)
    }
    const turns: ChatTurn[] = (Array.isArray(history) ? history : [])
      .slice(-10)
      .map((t) => ({ role: t?.role === 'assistant' ? 'assistant' : 'user', text: asString(t?.text, 8000) }))
    try {
      await answerQuestion({ ai, search }, asString(question, 8000), turns, emit, controller.signal)
    } catch (err) {
      const e = err as Error
      emit({ type: 'error', message: err instanceof AiError && err.kind === 'cancelled' ? 'Stopped.' : e.message })
    } finally {
      chats.delete(id)
    }
  })
  ipcMain.handle(IPC.chatCancel, (_e, requestId: unknown) => chats.get(asString(requestId, 100))?.abort())

  return {
    service: ai,
    db,
    uploadSubject: (subject) => (!subject.trim() && settings.get().autoTagUploads ? INBOX_DIR : subject),
    noteSaved: (id) => {
      if (settings.get().autoTagUploads && vaultDir) queue.add(id, 'tag')
    }
  }
}
