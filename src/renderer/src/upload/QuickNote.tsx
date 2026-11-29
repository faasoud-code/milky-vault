// Ctrl+N: write a note fast. Ctrl+Enter saves, Esc cancels.
import { useState } from 'react'
import type { SubjectInfo } from '@shared/types'
import { Modal } from '../components/Modal'
import { SubjectPicker } from '../components/SubjectPicker'
import { usePersistentState } from '../lib/usePersistentState'

interface Props {
  subjects: SubjectInfo[]
  onClose(): void
  onSaved(id: string, title: string): void
}

export function QuickNote({ subjects, onClose, onSaved }: Props) {
  const [subject, setSubject] = usePersistentState('lastSubject', '')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const empty = !title.trim() && !body.trim()

  async function save() {
    if (empty || busy) return
    setBusy(true)
    setError(null)
    try {
      // No title? Use the first line of the text.
      const finalTitle = title.trim() || body.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 80)
      const id = await window.vault.createNote({
        title: finalTitle,
        subject: subject.trim(),
        body,
        tags: tags.split(/[,\s]+/).map((t) => t.replace(/^#/, '').trim()).filter(Boolean)
      })
      onSaved(id, finalTitle)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Quick note"
      onClose={onClose}
      footer={
        <>
          <span className="muted modal__hint">Ctrl+Enter to save</span>
          <button className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button--primary" onClick={save} disabled={empty || busy}>
            {busy ? 'Saving…' : 'Save note'}
          </button>
        </>
      }
    >
      <div
        className="quick-note"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            save()
          }
        }}
      >
        <input
          className="field field--title"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
        <textarea
          className="field field--body"
          placeholder="Write in Markdown… link other notes with [[note name]]"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={10}
        />
        <div className="quick-note__row">
          <label>
            <span>Subject</span>
            <SubjectPicker value={subject} subjects={subjects} onChange={setSubject} />
          </label>
          <label>
            <span>Tags</span>
            <input className="field" placeholder="exam, chapter-3" value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    </Modal>
  )
}
