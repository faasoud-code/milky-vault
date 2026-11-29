// Drag files anywhere onto the window: a glowing overlay appears, drop to upload.
import { useEffect, useRef, useState } from 'react'

export function DropOverlay({ onFiles }: { onFiles(paths: string[]): void }) {
  const [active, setActive] = useState(false)
  const depth = useRef(0) // dragenter/leave fire for every child element; count them
  const onFilesRef = useRef(onFiles)
  onFilesRef.current = onFiles

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current++
      setActive(true)
    }
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setActive(false)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault() // never let Electron open the file as a page
      depth.current = 0
      setActive(false)
      const files = Array.from(e.dataTransfer?.files ?? [])
      const paths = files.map((f) => window.vault.pathForFile(f)).filter(Boolean)
      if (paths.length) onFilesRef.current(paths)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  if (!active) return null
  return (
    <div className="drop-overlay">
      <div className="drop-overlay__ring">
        <span className="drop-overlay__star">✦</span>
        <p>Drop to add to your galaxy</p>
        <p className="muted">PDF · Word · Markdown · text · images</p>
      </div>
    </div>
  )
}
