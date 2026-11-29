// The whole window: the galaxy in the back, small glass panels on top.
// Each piece is its own component, so features can be added or removed easily.
import { useCallback, useEffect, useState } from 'react'
import type { VaultSnapshot } from '@shared/types'
import type { GalaxyScene } from './galaxy/GalaxyScene'
import { GalaxyView } from './galaxy/GalaxyView'
import { CalmToggle } from './hud/CalmToggle'
import { EmptyHint } from './hud/EmptyHint'
import { FpsMeter } from './hud/FpsMeter'
import { StatsCounter } from './hud/StatsCounter'
import { usePersistentState } from './lib/usePersistentState'
import { NotePanel } from './panels/NotePanel'
import { theme } from './theme/theme'

export function App() {
  const [snapshot, setSnapshot] = useState<VaultSnapshot | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [calm, setCalm] = usePersistentState('calm', false)
  const [showFps, setShowFps] = useState(false)
  const [fps, setFps] = useState(0)
  const [scene, setScene] = useState<GalaxyScene | null>(null)

  useEffect(() => {
    window.vault.getSnapshot().then(setSnapshot, (e: Error) => setLoadError(e.message))
  }, [])

  // Developer helpers used by the screenshot tool (see src/main/devScreenshot.ts).
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__selectNote = (id: string) => setSelectedId(id)
  }, [])

  // Keyboard: Esc closes the note, F shows frames per second.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape') setSelectedId(null)
      if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) setShowFps((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Subject colors are known once the galaxy is built.
  const onReady = useCallback((s: GalaxyScene) => setScene(s), [])
  const colorOf = useCallback((id: string) => scene?.colorOf(id) ?? '#ffffff', [scene])

  if (loadError) return <div className="fatal glass">Could not read the vault: {loadError}</div>

  const notes = snapshot?.notes ?? []
  const subjects = snapshot?.subjects ?? []
  const panelOpen = !!selectedId
  const inset = panelOpen ? theme.ui.noteWidth + 32 : 0

  return (
    <div className="app">
      <GalaxyView
        notes={notes}
        subjects={subjects}
        selectedId={selectedId}
        calm={calm}
        rightInset={inset}
        onSelect={setSelectedId}
        onFps={(f) => {
          ;(window as unknown as Record<string, unknown>).__lastFps = f
          if (showFps) setFps(f)
        }}
        onReady={onReady}
      />

      <div className="hud hud--top-left">
        {snapshot && (
          <StatsCounter starCount={notes.length} subjects={subjects} colorOf={colorOf} demo={snapshot.demo} />
        )}
        {showFps && <FpsMeter fps={fps} />}
      </div>

      <div className="hud hud--top-right">
        <CalmToggle calm={calm} onChange={setCalm} />
      </div>

      {snapshot && notes.length <= 1 && !panelOpen && <EmptyHint vaultPath={snapshot.vaultPath} />}

      {snapshot && selectedId && (
        <NotePanel
          noteId={selectedId}
          notes={notes}
          subjects={subjects}
          colorOf={colorOf}
          canOpenFiles={!snapshot.demo}
          onOpenNote={setSelectedId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}
