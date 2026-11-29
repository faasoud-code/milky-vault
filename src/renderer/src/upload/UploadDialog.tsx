// Shown after you drop or pick files: check titles and subjects, then add them to the vault.
// (In phase 4 the AI will fill in the subject, tags and a summary for you.)
import { useState } from 'react'
import type { SubjectInfo, UploadCandidate, UploadResult } from '@shared/types'
import { Modal } from '../components/Modal'
import { SubjectPicker } from '../components/SubjectPicker'
import { usePersistentState } from '../lib/usePersistentState'

const KIND_ICON: Record<string, string> = { pdf: '📄', docx: '📝', markdown: '🗒️', text: '🗒️', image: '🖼️' }

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface Row extends UploadCandidate {
  title: string
  subject: string
}

interface Props {
  /** When true, an empty subject means "let the AI choose". */
  aiFiles: boolean
  candidates: UploadCandidate[]
  subjects: SubjectInfo[]
  onClose(): void
  /** Called with the results after importing (the galaxy updates by itself). */
  onImported(results: UploadResult[]): void
}

export function UploadDialog({ aiFiles, candidates, subjects, onClose, onImported }: Props) {
  const emptyLabel = aiFiles ? '✨ AI decides' : undefined
  const [lastSubject, setLastSubject] = usePersistentState('lastSubject', '')
  const [rows, setRows] = useState<Row[]>(() =>
    candidates.map((c) => ({ ...c, title: c.suggestedTitle, subject: lastSubject }))
  )
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<UploadResult[] | null>(null)

  const supported = rows.filter((r) => r.kind)
  const update = (index: number, change: Partial<Row>) =>
    setRows((list) => list.map((r, i) => (i === index ? { ...r, ...change } : r)))
  const setAllSubjects = (subject: string) => setRows((list) => list.map((r) => ({ ...r, subject })))

  async function add() {
    setBusy(true)
    try {
      const res = await window.vault.importFiles(
        supported.map((r) => ({ path: r.path, title: r.title.trim(), subject: r.subject.trim() }))
      )
      if (supported[0]) setLastSubject(supported[supported.length - 1].subject.trim())
      setResults(res)
      onImported(res)
      if (res.every((r) => r.ok && !r.warning)) onClose()
    } catch (e) {
      setResults(supported.map((r) => ({ path: r.path, title: r.title, ok: false, error: (e as Error).message })))
    } finally {
      setBusy(false)
    }
  }

  if (results) {
    return (
      <Modal
        title="Upload finished"
        onClose={onClose}
        footer={<button className="button button--primary" onClick={onClose}>Done</button>}
      >
        <ul className="upload-results">
          {results.map((r) => (
            <li key={r.path} className={r.ok ? (r.warning ? 'is-warning' : 'is-ok') : 'is-error'}>
              <span>{r.ok ? (r.warning ? '⚠️' : '✅') : '❌'}</span>
              <div>
                <strong>{r.title}</strong>
                {(r.error || r.warning) && <p className="muted">{r.error ?? r.warning}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Modal>
    )
  }

  return (
    <Modal
      title={`Add ${supported.length} ${supported.length === 1 ? 'file' : 'files'} to your vault`}
      onClose={busy ? () => undefined : onClose}
      width={720}
      footer={
        <>
          <span className="muted modal__hint">
            {aiFiles
              ? 'Leave the subject empty and the AI files it, with tags and a summary.'
              : 'Originals are kept in vault/files. Text becomes a Markdown note.'}
          </span>
          <button className="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="button button--primary" onClick={add} disabled={busy || supported.length === 0}>
            {busy ? 'Adding…' : 'Add to vault'}
          </button>
        </>
      }
    >
      {supported.length > 1 && (
        <label className="upload-all">
          <span>Subject for all</span>
          <SubjectPicker value={rows[0]?.subject ?? ''} subjects={subjects} onChange={setAllSubjects} placeholder={emptyLabel} />
        </label>
      )}
      <ul className="upload-list">
        {rows.map((row, i) => (
          <li key={row.path} className={row.kind ? '' : 'is-disabled'}>
            <span className="upload-list__icon" aria-hidden>
              {row.kind ? KIND_ICON[row.kind] : '🚫'}
            </span>
            <div className="upload-list__main">
              <div className="upload-list__file">
                {row.name} <span className="muted">· {formatSize(row.size)}</span>
              </div>
              {row.kind ? (
                <div className="upload-list__fields">
                  <input
                    className="field"
                    value={row.title}
                    placeholder="Title"
                    onChange={(e) => update(i, { title: e.target.value })}
                  />
                  <SubjectPicker
                    value={row.subject}
                    subjects={subjects}
                    onChange={(subject) => update(i, { subject })}
                    placeholder={emptyLabel}
                  />
                </div>
              ) : (
                <p className="muted">This file type can't be added (PDF, Word .docx, Markdown, text and images can).</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
