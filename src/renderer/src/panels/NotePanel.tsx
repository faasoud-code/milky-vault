// The glass side panel that shows the note you clicked.
import { useEffect, useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { NOTE_LINK_PREFIX } from '@shared/api'
import type { NoteContent, NoteMeta, SubjectInfo } from '@shared/types'

interface Props {
  noteId: string
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  canOpenFiles: boolean
  onOpenNote(id: string): void
  onClose(): void
}

export function NotePanel({ noteId, notes, subjects, colorOf, canOpenFiles, onOpenNote, onClose }: Props) {
  const [content, setContent] = useState<NoteContent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const meta = notes.find((n) => n.id === noteId)

  useEffect(() => {
    let cancelled = false
    setError(null)
    window.vault
      .readNote(noteId)
      .then((c) => !cancelled && setContent(c))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [noteId])

  // Notes that link here ("backlinks").
  const backlinks = useMemo(() => notes.filter((n) => n.links.includes(noteId)), [notes, noteId])
  const outgoing = useMemo(
    () => (meta?.links ?? []).map((id) => notes.find((n) => n.id === id)).filter((n): n is NoteMeta => !!n),
    [meta, notes]
  )

  if (!meta) return null
  const subject = subjects.find((s) => s.id === meta.subject)
  const color = colorOf(meta.subject)

  return (
    <aside className="glass note-panel" key={noteId}>
      <header className="note-panel__header">
        <div className="note-panel__subject">
          <span className="swatch" style={{ background: color, color }} />
          {subject?.name ?? meta.subject}
          <span className="note-panel__path">{meta.id}</span>
        </div>
        <button className="icon-button" onClick={onClose} title="Close (Esc)" aria-label="Close">
          ✕
        </button>
      </header>

      <h1 className="note-panel__title">{meta.title}</h1>
      <div className="note-panel__meta">
        <span>{new Date(meta.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
        <span className="dot-sep">·</span>
        <span>{meta.words.toLocaleString()} words</span>
      </div>
      {meta.tags.length > 0 && (
        <div className="tags">
          {meta.tags.map((t) => (
            <span key={t} className="tag">
              #{t}
            </span>
          ))}
        </div>
      )}
      {meta.summary && <p className="note-panel__summary">{meta.summary}</p>}

      <div className="note-panel__body markdown">
        {error && <p className="error">Could not open this note: {error}</p>}
        {!error && !content && <p className="muted">Loading…</p>}
        {content && (
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href, children }) => (
                <a
                  href={href}
                  onClick={(e) => {
                    e.preventDefault()
                    if (!href) return
                    if (href.startsWith(NOTE_LINK_PREFIX)) {
                      onOpenNote(decodeURIComponent(href.slice(NOTE_LINK_PREFIX.length)))
                    } else if (/^https?:\/\//i.test(href)) {
                      window.vault.openExternal(href)
                    }
                  }}
                >
                  {children}
                </a>
              ),
              // Images from the vault come in phase 2; for now just show their description.
              img: ({ alt }) => <span className="muted">[image{alt ? `: ${alt}` : ''}]</span>
            }}
          >
            {content.displayMarkdown}
          </Markdown>
        )}
      </div>

      {(outgoing.length > 0 || backlinks.length > 0) && (
        <section className="note-panel__links">
          {outgoing.length > 0 && <LinkList title="Links to" notes={outgoing} colorOf={colorOf} onOpen={onOpenNote} />}
          {backlinks.length > 0 && (
            <LinkList title="Linked from" notes={backlinks} colorOf={colorOf} onOpen={onOpenNote} />
          )}
        </section>
      )}

      {canOpenFiles && (
        <footer className="note-panel__footer">
          <button className="text-button" onClick={() => window.vault.openNoteFile(noteId)}>
            Open in editor
          </button>
          <button className="text-button" onClick={() => window.vault.showNoteInFolder(noteId)}>
            Show in folder
          </button>
        </footer>
      )}
    </aside>
  )
}

function LinkList(props: { title: string; notes: NoteMeta[]; colorOf(s: string): string; onOpen(id: string): void }) {
  return (
    <div>
      <h3>{props.title}</h3>
      <ul>
        {props.notes.map((n) => (
          <li key={n.id}>
            <button className="link-chip" onClick={() => props.onOpen(n.id)}>
              <span className="swatch" style={{ background: props.colorOf(n.subject), color: props.colorOf(n.subject) }} />
              {n.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
