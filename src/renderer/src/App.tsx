// The whole window: the galaxy in the back, small glass panels on top.
// Each piece is its own component, so features can be added or removed easily.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LookSettings } from '@shared/look'
import type { UploadCandidate, UploadResult, VaultSnapshot } from '@shared/types'
import { AiNotice } from './ai/AiNotice'
import { UsageBadge } from './ai/UsageBadge'
import { UsagePage } from './ai/UsagePage'
import { useAi } from './ai/useAi'
import { ChatPanel } from './chat/ChatPanel'
import { useChat } from './chat/useChat'
import type { GalaxyScene } from './galaxy/GalaxyScene'
import { SettingsDialog, type SettingsTab } from './settings/SettingsDialog'
import { GalaxyView } from './galaxy/GalaxyView'
import { ActionButtons } from './hud/ActionButtons'
import { EmptyHint } from './hud/EmptyHint'
import { FpsMeter } from './hud/FpsMeter'
import { StatsCounter } from './hud/StatsCounter'
import { Toasts } from './hud/Toasts'
import { useToasts } from './lib/toasts'
import { usePersistentState } from './lib/usePersistentState'
import { NotePanel } from './panels/NotePanel'
import { applyTheme } from './theme/applyTheme'
import { buildTheme } from './theme/look'
import { DropOverlay } from './upload/DropOverlay'
import { SearchPalette } from './search/SearchPalette'
import { InvestmentsDialog } from './investments/InvestmentsDialog'
import { StudyDialog, type StudyStart } from './study/StudyDialog'
import { QuickNote } from './upload/QuickNote'
import { UploadDialog } from './upload/UploadDialog'

export function App({ initialLook }: { initialLook: LookSettings }) {
  // Your look (Settings → Look) on top of theme.ts. Changes show at once and are saved shortly after.
  const [look, setLook] = useState(initialLook)
  const activeTheme = useMemo(() => buildTheme(look), [look])
  useEffect(() => applyTheme(activeTheme), [activeTheme])
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const changeLook = useCallback((next: LookSettings) => {
    setLook(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => window.vault.lookSave(next).catch(() => undefined), 400)
  }, [])

  const [snapshot, setSnapshot] = useState<VaultSnapshot | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  /** Goes up every time the vault changes, so open panels can reload. */
  const [version, setVersion] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [calm, setCalm] = usePersistentState('calm', false)
  const [showFps, setShowFps] = useState(false)
  const [fps, setFps] = useState(0)
  const [scene, setScene] = useState<GalaxyScene | null>(null)
  const [uploadFiles, setUploadFiles] = useState<UploadCandidate[] | null>(null)
  const [quickNoteOpen, setQuickNoteOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [markedIds, setMarkedIds] = useState<string[]>([])
  const [chatOpen, setChatOpen] = usePersistentState('chatOpen', false)
  const [usageOpen, setUsageOpen] = useState(false)
  /** Which settings tab is open, or null. */
  const [settingsOpen, setSettingsOpen] = useState<SettingsTab | null>(null)
  const [studyStart, setStudyStart] = useState<StudyStart | null>(null)
  const [investmentsOpen, setInvestmentsOpen] = useState(false)
  const { toasts, push: toast, dismiss } = useToasts()
  const knownIds = useRef<Set<string> | null>(null)
  const ai = useAi()
  const chat = useChat()

  // Gentle budget warnings at 50%, 80% and 100% of the monthly API budget.
  useEffect(
    () =>
      window.vault.onBudgetWarning(({ level, spentUsd, budgetUsd }) => {
        const amounts = `$${spentUsd.toFixed(2)} of $${budgetUsd.toFixed(2)}`
        toast({
          text:
            level >= 1
              ? `You've reached your monthly API budget (${amounts}).`
              : `Heads-up: ${Math.round(level * 100)}% of your monthly API budget used (${amounts}).`,
          tone: level >= 1 ? 'warning' : 'info',
          action: { label: 'Details', run: () => setUsageOpen(true) }
        })
      }),
    [toast]
  )

  // A background tagging job finished: say what the AI did.
  useEffect(
    () =>
      window.vault.onAiTagged(({ noteId, result }) => {
        const where = result.movedTo ? ` → filed under ${result.subject}` : ''
        toast({
          text: `✨ Tagged${where}: ${result.tags.slice(0, 3).map((t) => '#' + t).join(' ')}`,
          tone: 'success',
          action: { label: 'Open', run: () => setSelectedId(noteId) }
        })
      }),
    [toast]
  )

  // Load the vault, and reload whenever it changes on disk (from this app or anywhere else).
  const reload = useCallback(async () => {
    try {
      const next = await window.vault.getSnapshot()
      const before = knownIds.current
      knownIds.current = new Set(next.notes.map((n) => n.id))
      setSnapshot(next)
      setVersion((v) => v + 1)
      setSelectedId((id) => (id && !knownIds.current!.has(id) ? null : id)) // the open note was deleted

      if (before) {
        const born = next.notes.filter((n) => !before.has(n.id))
        if (born.length === 1) {
          toast({
            text: `✦ A new star is born: ${born[0].title}`,
            tone: 'success',
            action: { label: 'Open', run: () => setSelectedId(born[0].id) }
          })
        } else if (born.length > 1) {
          toast({ text: `✦ ${born.length} new stars are born`, tone: 'success' })
        }
      }
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [toast])

  useEffect(() => {
    reload()
    return window.vault.onVaultChanged(reload)
  }, [reload])

  const demo = snapshot?.demo ?? false
  const demoBlocked = useCallback(() => {
    toast({ text: 'Demo mode is read-only. Start the app with `vault` to add notes.', tone: 'warning' })
  }, [toast])

  const openUpload = useCallback(async () => {
    if (demo) return demoBlocked()
    const files = await window.vault.pickFiles()
    if (files.length) setUploadFiles(files)
  }, [demo, demoBlocked])

  const onDroppedFiles = useCallback(
    async (paths: string[]) => {
      if (demo) return demoBlocked()
      const files = await window.vault.inspectFiles(paths)
      if (files.length) setUploadFiles(files)
    },
    [demo, demoBlocked]
  )

  const openQuickNote = useCallback(() => (demo ? demoBlocked() : setQuickNoteOpen(true)), [demo, demoBlocked])

  const onImported = useCallback(
    (results: UploadResult[]) => {
      const failed = results.filter((r) => !r.ok).length
      if (failed) toast({ text: `${failed} ${failed === 1 ? 'file' : 'files'} could not be added.`, tone: 'error' })
    },
    [toast]
  )

  // Developer helpers used by the screenshot tool (see src/main/devScreenshot.ts).
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__selectNote = (id: string) => setSelectedId(id)
    w.__dropFiles = onDroppedFiles
    w.__quickNote = openQuickNote
    w.__search = () => setSearchOpen(true)
    w.__chat = (q?: string) => {
      setChatOpen(true)
      if (q) chat.ask(q)
    }
    w.__usage = () => setUsageOpen(true)
    w.__settings = (tab: SettingsTab = 'ai') => setSettingsOpen(tab)
    w.__study = (start: StudyStart = {}) => setStudyStart(start)
    w.__investments = () => setInvestmentsOpen(true)
  }, [onDroppedFiles, openQuickNote, chat, setChatOpen])

  // Keyboard: Esc closes the note, F shows fps, Ctrl+K search, Ctrl+J chat, Ctrl+L study, Ctrl+N new note, Ctrl+O upload.
  const modalOpen = !!uploadFiles || quickNoteOpen || searchOpen || usageOpen || !!settingsOpen || !!studyStart || investmentsOpen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen) return
      const key = e.key.toLowerCase()
      if (e.ctrlKey && key === 'k') {
        e.preventDefault()
        setSearchOpen(true)
        return
      }
      if (e.ctrlKey && key === 'j') {
        e.preventDefault()
        setChatOpen(!chatOpen)
        return
      }
      if (e.ctrlKey && key === 'l') {
        e.preventDefault()
        setStudyStart(selectedId ? { noteId: selectedId } : {})
        return
      }
      if (e.ctrlKey && key === 'n') {
        e.preventDefault()
        openQuickNote()
        return
      }
      if (e.ctrlKey && key === 'o') {
        e.preventDefault()
        openUpload()
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape') setSelectedId(null)
      if (key === 'f' && !e.ctrlKey && !e.metaKey) setShowFps((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen, openQuickNote, openUpload, chatOpen, setChatOpen, selectedId])

  // Subject colors are known once the galaxy is built.
  // (colorVersion goes up when the galaxy is rebuilt, so the legend picks up new subject colors.)
  const [colorVersion, setColorVersion] = useState(0)
  const onReady = useCallback((s: GalaxyScene) => {
    setScene(s)
    setColorVersion((v) => v + 1)
  }, [])
  const colorOf = useCallback((id: string) => scene?.colorOf(id) ?? '#ffffff', [scene, colorVersion])

  if (loadError) return <div className="fatal glass">Could not read the vault: {loadError}</div>

  const notes = snapshot?.notes ?? []
  const subjects = snapshot?.subjects ?? []
  const panelOpen = !!selectedId
  const inset = panelOpen ? activeTheme.ui.noteWidth + 32 : 0
  const leftInset = chatOpen ? activeTheme.ui.chatWidth + 32 : 0

  return (
    <div className="app">
      <GalaxyView
        theme={activeTheme}
        ready={!!snapshot}
        notes={notes}
        subjects={subjects}
        selectedId={selectedId}
        calm={calm}
        leftInset={leftInset}
        rightInset={inset}
        markedIds={markedIds}
        onSelect={setSelectedId}
        onFps={(f) => {
          ;(window as unknown as Record<string, unknown>).__lastFps = f
          if (showFps) setFps(f)
        }}
        onReady={onReady}
      />

      <div className="hud hud--top-left">
        {snapshot && <StatsCounter starCount={notes.length} subjects={subjects} colorOf={colorOf} demo={demo} />}
        {showFps && <FpsMeter fps={fps} />}
      </div>

      <div className="hud hud--top-right">
        <ActionButtons
          calm={calm}
          onCalmChange={setCalm}
          onUpload={openUpload}
          onNewNote={openQuickNote}
          onSearch={() => setSearchOpen(true)}
          onChat={() => setChatOpen(!chatOpen)}
          onStudy={() => setStudyStart(selectedId ? { noteId: selectedId } : {})}
          onInvestments={() => setInvestmentsOpen(true)}
          onSettings={() => setSettingsOpen('ai')}
        />
      </div>

      <div className="hud hud--bottom-left" style={{ left: chatOpen ? leftInset : undefined }}>
        <UsageBadge
          status={ai.status}
          settings={ai.settings}
          proUsage={ai.proUsage}
          apiUsage={ai.apiUsage}
          onOpen={() => setUsageOpen(true)}
        />
      </div>

      {!demo && <AiNotice status={ai.status} onRecheck={ai.recheck} onStatus={ai.applyStatus} />}

      {chatOpen && (
        <ChatPanel
          messages={chat.messages}
          busy={chat.busy}
          notes={notes}
          aiStatus={ai.status}
          aiReady={ai.ready}
          colorOf={colorOf}
          onAsk={chat.ask}
          onStop={chat.stop}
          onClear={chat.clear}
          onOpenNote={setSelectedId}
          onClose={() => setChatOpen(false)}
        />
      )}

      {snapshot && notes.length <= 1 && !panelOpen && <EmptyHint vaultPath={snapshot.vaultPath} />}

      {snapshot && selectedId && (
        <NotePanel
          noteId={selectedId}
          version={version}
          notes={notes}
          subjects={subjects}
          colorOf={colorOf}
          canEdit={!demo}
          aiReady={ai.ready}
          onOpenNote={setSelectedId}
          onStudy={(id, isDeck) => setStudyStart(isDeck ? { deckId: id } : { noteId: id })}
          onClose={() => setSelectedId(null)}
          notify={(text, tone) => toast({ text, tone })}
        />
      )}

      <Toasts toasts={toasts} onDismiss={dismiss} />
      {!modalOpen && <DropOverlay onFiles={onDroppedFiles} />}

      {uploadFiles && (
        <UploadDialog
          aiFiles={!!ai.settings?.autoTagUploads}
          candidates={uploadFiles}
          subjects={subjects}
          onClose={() => setUploadFiles(null)}
          onImported={onImported}
        />
      )}
      {searchOpen && (
        <SearchPalette
          notes={notes}
          subjects={subjects}
          colorOf={colorOf}
          onResultsChange={setMarkedIds}
          onOpen={(id) => {
            setSearchOpen(false)
            setSelectedId(id)
          }}
          onClose={() => setSearchOpen(false)}
        />
      )}
      {usageOpen && (
        <UsagePage
          status={ai.status}
          usage={ai.proUsage}
          apiUsage={ai.apiUsage}
          settings={ai.settings}
          onUpdateSettings={ai.updateSettings}
          onOpenSettings={() => {
            setUsageOpen(false)
            setSettingsOpen('ai')
          }}
          onClose={() => setUsageOpen(false)}
        />
      )}
      {settingsOpen && ai.settings && (
        <SettingsDialog
          tab={settingsOpen}
          onTab={setSettingsOpen}
          settings={ai.settings}
          status={ai.status}
          onChange={ai.updateSettings}
          onStatus={ai.applyStatus}
          look={look}
          onLookChange={changeLook}
          subjects={subjects}
          colorOf={colorOf}
          onClose={() => setSettingsOpen(null)}
        />
      )}
      {studyStart && (
        <StudyDialog
          start={studyStart}
          notes={notes}
          subjects={subjects}
          aiReady={ai.ready}
          canEdit={!demo}
          colorOf={colorOf}
          onOpenNote={setSelectedId}
          onClose={() => setStudyStart(null)}
        />
      )}
      {investmentsOpen && (
        <InvestmentsDialog
          notes={notes}
          canEdit={!demo}
          onOpenNote={setSelectedId}
          onAskAi={(question) => {
            setChatOpen(true)
            chat.ask(question)
          }}
          notify={(text, tone) => toast({ text, tone })}
          onClose={() => setInvestmentsOpen(false)}
        />
      )}
      {quickNoteOpen && (
        <QuickNote
          subjects={subjects}
          onClose={() => setQuickNoteOpen(false)}
          onSaved={() => undefined /* the galaxy picks up the new note by itself */}
        />
      )}
    </div>
  )
}
