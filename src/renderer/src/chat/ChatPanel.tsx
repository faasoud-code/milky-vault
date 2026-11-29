// The AI chat panel (left side): ask questions, get answers from YOUR notes, with links to them.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AiStatus } from '@shared/ai'
import type { NoteMeta } from '@shared/types'
import { NoteMarkdown } from '../components/NoteMarkdown'
import { linkCitations, makeNoteFinder } from './noteLinks'
import type { ChatMessage } from './useChat'

const EXAMPLES = [
  'Summarize everything about the French Revolution',
  'Make 10 quiz questions from my biology notes',
  'What did I write about my Apple shares?'
]

interface Props {
  messages: ChatMessage[]
  busy: boolean
  notes: NoteMeta[]
  aiStatus: AiStatus | null
  aiReady: boolean
  colorOf(subjectId: string): string
  onAsk(question: string): void
  onStop(): void
  onClear(): void
  onOpenNote(id: string): void
  onClose(): void
}

export function ChatPanel(p: Props) {
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const find = useMemo(() => makeNoteFinder(p.notes), [p.notes])

  // Keep the newest text in view while the answer streams in.
  const last = p.messages[p.messages.length - 1]
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [p.messages.length, last?.text, last?.status])

  useEffect(() => inputRef.current?.focus(), [])

  function send() {
    if (!draft.trim() || p.busy || !p.aiReady) return
    p.onAsk(draft)
    setDraft('')
  }

  const unavailable = !p.aiReady
    ? (p.aiStatus?.limitReached?.message ?? p.aiStatus?.health.problem ?? 'Checking Claude Code…')
    : null

  return (
    <aside className="glass chat-panel">
      <header className="chat-panel__header">
        <div>
          <h2>Ask your vault</h2>
          <span className="muted">Answers only from your notes · {p.aiStatus?.source === 'api' ? 'API' : 'Pro plan'}</span>
        </div>
        <div className="chat-panel__actions">
          {p.messages.length > 0 && (
            <button className="text-button" onClick={p.onClear} title="Start a new conversation">
              New chat
            </button>
          )}
          <button className="icon-button" onClick={p.onClose} aria-label="Close" title="Close (Ctrl+J)">
            ✕
          </button>
        </div>
      </header>

      <div className="chat-panel__messages" ref={listRef}>
        {p.messages.length === 0 && (
          <div className="chat-panel__intro">
            <p>Ask anything about your notes. Answers link to the notes they come from, and tell you when something isn't in your vault.</p>
            {EXAMPLES.map((e) => (
              <button key={e} className="chat-example" onClick={() => p.onAsk(e)} disabled={!p.aiReady}>
                {e}
              </button>
            ))}
          </div>
        )}
        {p.messages.map((m) => (
          <Message key={m.id} message={m} find={find} colorOf={p.colorOf} onOpenNote={p.onOpenNote} />
        ))}
      </div>

      {unavailable && <p className="chat-panel__unavailable">{unavailable}</p>}

      <div className="chat-panel__input">
        <textarea
          ref={inputRef}
          className="field"
          rows={2}
          placeholder={p.aiReady ? 'Ask a question… (Enter to send, Shift+Enter for a new line)' : 'AI is not available right now'}
          value={draft}
          disabled={!p.aiReady}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        {p.busy ? (
          <button className="button" onClick={p.onStop}>
            Stop
          </button>
        ) : (
          <button className="button button--primary" onClick={send} disabled={!draft.trim() || !p.aiReady}>
            Ask
          </button>
        )}
      </div>
    </aside>
  )
}

function Message(props: {
  message: ChatMessage
  find: ReturnType<typeof makeNoteFinder>
  colorOf(subjectId: string): string
  onOpenNote(id: string): void
}) {
  const { message: m } = props
  const linked = useMemo(() => linkCitations(m.text, props.find), [m.text, props.find])

  if (m.role === 'user') return <div className="chat-msg chat-msg--user">{m.text}</div>

  return (
    <div className="chat-msg chat-msg--assistant">
      {m.text && (
        <div className="markdown">
          <NoteMarkdown markdown={linked.markdown} onOpenNote={props.onOpenNote} />
        </div>
      )}
      {m.pending && (
        <div className="chat-msg__status">
          <span className="spinner" aria-hidden /> {m.status ?? 'Writing…'}
        </div>
      )}
      {m.error && <p className="error">{m.error}</p>}
      {!m.pending && linked.cited.length > 0 && (
        <div className="chat-msg__sources">
          <span className="muted">Sources</span>
          {linked.cited.map((n) => (
            <button key={n.id} className="link-chip" onClick={() => props.onOpenNote(n.id)}>
              <span className="swatch" style={{ background: props.colorOf(n.subject), color: props.colorOf(n.subject) }} />
              {n.title}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
