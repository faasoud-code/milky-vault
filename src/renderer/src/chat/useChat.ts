// The chat conversation. Lives at app level, so closing the chat panel doesn't lose it.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatTurn } from '@shared/ai'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** While the answer is being written. */
  pending?: boolean
  /** What the AI is doing right now ("Reading french-revolution.md…"). */
  status?: string
  error?: string
}

let counter = 0
const newId = () => `${Date.now()}-${++counter}`

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const activeRequest = useRef<string | null>(null)

  useEffect(
    () =>
      window.vault.onChatEvent((requestId, event) => {
        setMessages((list) =>
          list.map((m) => {
            if (m.id !== requestId) return m
            switch (event.type) {
              case 'status':
                return { ...m, status: event.text }
              case 'text':
                return { ...m, text: m.text + event.delta, status: undefined }
              case 'done':
                // The final answer replaces the streamed text (drops any "let me look..." in between).
                return { ...m, text: event.text || m.text, pending: false, status: undefined }
              case 'error':
                return { ...m, pending: false, status: undefined, error: event.message }
            }
          })
        )
        if (event.type === 'done' || event.type === 'error') activeRequest.current = null
      }),
    []
  )

  const ask = useCallback(
    (question: string) => {
      const q = question.trim()
      if (!q || activeRequest.current) return
      const history: ChatTurn[] = messages
        .filter((m) => !m.pending && !m.error && m.text)
        .map((m) => ({ role: m.role, text: m.text }))
      const answerId = newId()
      activeRequest.current = answerId
      setMessages((list) => [
        ...list,
        { id: newId(), role: 'user', text: q },
        { id: answerId, role: 'assistant', text: '', pending: true, status: 'Starting…' }
      ])
      window.vault.chatAsk(answerId, q, history)
    },
    [messages]
  )

  const stop = useCallback(() => {
    if (activeRequest.current) window.vault.chatCancel(activeRequest.current)
  }, [])

  const clear = useCallback(() => {
    stop()
    setMessages([])
  }, [stop])

  const busy = messages.some((m) => m.pending)
  return { messages, ask, stop, clear, busy }
}
