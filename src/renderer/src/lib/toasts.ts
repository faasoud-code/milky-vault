// Small messages that pop up at the bottom ("New star: ..."), then disappear.
import { useCallback, useState } from 'react'

export interface Toast {
  id: number
  text: string
  tone?: 'info' | 'success' | 'warning' | 'error'
  /** Optional button inside the message, e.g. "Open". */
  action?: { label: string; run(): void }
}

let nextId = 1

export function useToasts(lifetimeMs = 6000) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId++
      setToasts((list) => [...list.slice(-3), { ...toast, id }])
      setTimeout(() => dismiss(id), lifetimeMs)
    },
    [dismiss, lifetimeMs]
  )
  return { toasts, push, dismiss }
}
