// The glass side panel that shows the note you clicked.
import { useEffect, useMemo, useState } from 'react'
import type { NoteContent, NoteMeta, SubjectInfo } from '@shared/types'
import { NoteMarkdown } from '../components/NoteMarkdown'
import { SubjectPicker } from '../components/SubjectPicker'

interface Props {
  noteId: string
  /** Changes whenever the vault changes, so an edited note is shown fresh. */
  version: number
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  /** False in demo mode: nothing can be opened or changed. */
  canEdit: boolean
  /** False when the AI can't be used right now (not installed, limit reached...). */
  aiReady: boolean
  onOpenNote(id: string): void
  /** Opens the study window for this note (or practises it, when the note is a flashcards deck). */
  onStudy(noteId: string, isDeck: boolean): void
  onClose(): void
  /** Shows a short message at the bottom of the window. */
  notify(text: string, tone?: 'info' | 'success' | 'warning' | 'error'): void
}

export function NotePanel(props: Props) {
  const { noteId, version, notes, subjects, colorOf, canEdit, aiReady, onOpenNote, onStudy, onClose, notify } = props
  const [content, setContent] = useState<NoteContent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null) // the subject being typed, while changing it
  const [tagging, setTagging] = useState(false)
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
  }, [noteId, version])

  useEffect(() => setMoving(null), [noteId])

  // Notes that link here ("backlinks").
  const backlinks = useMemo(() => notes.filter((n) => n.links.includes(noteId)), [notes, noteId])
  const outgoing = useMemo(
    () => (meta?.links ?? []).map((id) => notes.find((n) => n.id === id)).filter((n): n is NoteMeta => !!n),
    [meta, notes]
  )

  if (!meta) return null
  const subject = subjects.find((s) => s.id === meta.subject)
  const color = colorOf(meta.subject)

  async function move() {
    if (moving === null) return
    try {
      const newId = await window.vault.moveNote(noteId, moving.trim())
      setMoving(null)
      onOpenNote(newId) // keep showing the same note at its new place
    } catch (e) {
      notify(`Could not move the note: ${(e as Error).message}`, 'error')
    }
  }

  async function tagWithAi() {
    setTagging(true)
    try {
      const result = await window.vault.aiTagNote(noteId)
      if (result) {
        notify(`✨ Added ${result.tags.length} tags${result.summary ? ' and a summary' : ''}`, 'success')
        if (result.movedTo) onOpenNote(result.movedTo)
      }
    } catch (e) {
      notify((e as Error).message, 'error')
    } finally {
      setTagging(false)
    }
  }

  return (
    <aside className="glass note-panel" key={noteId}>
      <header className="note-panel__header">
        {moving === null ? (
          <button
            className="note-panel__subject"
            onClick={() => canEdit && setMoving(meta.subject === 'general' ? '' : meta.subject)}
            title={canEdit ? 'Change subject (moves the note to another folder)' : undefined}
          >
            <span className="swatch" style={{ background: color, color }} />
            {subject?.name ?? meta.subject}
            {canEdit && <span className="note-panel__edit">change</span>}
          </button>
        ) : (
          <form
            className="note-panel__move"
            onSubmit={(e) => {
              e.preventDefault()
              move()
            }}
          >
            <SubjectPicker value={moving} subjects={subjects} onChange={setMoving} autoFocus />
            <button className="button button--primary button--small" type="submit">
              Move
            </button>
            <button className="button button--small" type="button" onClick={() => setMoving(null)}>
              Cancel
            </button>
          </form>
        )}
        <button className="icon-button" onClick={onClose} title="Close (Esc)" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="note-panel__path">{meta.id}</div>

      <h1 className="note-panel__title">{meta.title}</h1>
      <div className="note-panel__meta">
        <span>{new Date(meta.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
        <span className="dot-sep">·</span>
        <span>
          {meta.words.toLocaleString()} {meta.words === 1 ? 'word' : 'words'}
        </span>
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
        {content && <NoteMarkdown markdown={content.displayMarkdown} onOpenNote={onOpenNote} />}
      </div>

      {(outgoing.length > 0 || backlinks.length > 0) && (
        <section className="note-panel__links">
          {outgoing.length > 0 && <LinkList title="Links to" notes={outgoing} colorOf={colorOf} onOpen={onOpenNote} />}
          {backlinks.length > 0 && (
            <LinkList title="Linked from" notes={backlinks} colorOf={colorOf} onOpen={onOpenNote} />
          )}
        </section>
      )}

      {canEdit && (
        <footer className="note-panel__footer">
          {meta.tags.includes('flashcards') ? (
            <button className="text-button text-button--ai" onClick={() => onStudy(noteId, true)}>
              🃏 Practise cards
            </button>
          ) : (
            <button className="text-button text-button--ai" onClick={() => onStudy(noteId, false)} title="Flashcards or a quiz from this note">
              🎓 Study
            </button>
          )}
          <button
            className="text-button text-button--ai"
            onClick={tagWithAi}
            disabled={tagging || !aiReady}
            title={aiReady ? 'Let the AI add tags, a summary and links to related notes' : 'AI is not available right now'}
          >
            {tagging ? '✨ Tagging…' : '✨ Tag with AI'}
          </button>
          {meta.source && (
            <button className="text-button" onClick={() => window.vault.openVaultFile(meta.source!)}>
              Open original
            </button>
          )}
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
