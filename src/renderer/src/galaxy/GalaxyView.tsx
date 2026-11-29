// React wrapper around the 3D engine (GalaxyScene) plus the little hover label.
import { useEffect, useRef, useState } from 'react'
import type { NoteMeta, SubjectInfo } from '@shared/types'
import { theme } from '../theme/theme'
import { GalaxyScene } from './GalaxyScene'

interface Props {
  /** False until the vault has loaded (the galaxy waits, so the first notes are not "born"). */
  ready: boolean
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  selectedId: string | null
  calm: boolean
  /** Pixels covered by side panels (chat left, note right). */
  leftInset: number
  rightInset: number
  /** Stars to light up (search results). */
  markedIds?: string[]
  onSelect(id: string): void
  onFps?(fps: number): void
  /** Gives the parent access to the engine (e.g. for subject colors). */
  onReady?(scene: GalaxyScene): void
}

export function GalaxyView({
  ready,
  notes,
  subjects,
  selectedId,
  calm,
  leftInset,
  rightInset,
  markedIds,
  onSelect,
  onFps,
  onReady
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<GalaxyScene | null>(null)
  const notesRef = useRef(notes)
  const callbacks = useRef({ onSelect, onFps, onReady })
  callbacks.current = { onSelect, onFps, onReady }
  notesRef.current = notes
  const [hoverId, setHoverId] = useState<string | null>(null)

  // Create the engine once.
  useEffect(() => {
    const scene = new GalaxyScene(containerRef.current!, theme, {
      onHoverChange: setHoverId,
      onHoverMove: (pos) => {
        const el = labelRef.current
        if (!el) return
        // Moved directly (no React re-render) so it stays smooth at 60 fps.
        if (pos) el.style.transform = `translate(${pos.x}px, ${pos.y}px)`
        el.style.opacity = pos ? '1' : '0'
      },
      onSelect: (id) => callbacks.current.onSelect(id),
      onFps: (fps) => callbacks.current.onFps?.(fps)
    })
    sceneRef.current = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!ready || !sceneRef.current) return
    sceneRef.current.setData(notes, subjects)
    callbacks.current.onReady?.(sceneRef.current)
  }, [ready, notes, subjects])

  useEffect(() => sceneRef.current?.select(selectedId), [selectedId])
  useEffect(() => sceneRef.current?.setCalm(calm), [calm])
  useEffect(() => sceneRef.current?.setMarked(markedIds ?? []), [markedIds])
  useEffect(() => sceneRef.current?.setInsets(leftInset, rightInset), [leftInset, rightInset])

  const hovered = hoverId ? notesRef.current.find((n) => n.id === hoverId) : undefined
  const subjectName = hovered ? subjects.find((s) => s.id === hovered.subject)?.name : undefined

  return (
    <div className="galaxy" ref={containerRef}>
      <div className="star-label" ref={labelRef} style={{ opacity: 0 }}>
        {hovered && (
          <div className="star-label__inner">
            <span className="star-label__title">{hovered.title}</span>
            {subjectName && <span className="star-label__subject">{subjectName}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
