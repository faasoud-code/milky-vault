// Ctrl+K: the search box. Finds notes by words and by meaning, entirely on this computer.
// ↑/↓ to choose, Enter to fly to the note, Esc to close. Results light up in the galaxy.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { NoteMeta, SearchResult, SearchStatus, SubjectInfo } from '@shared/types'
import { Highlight } from './Highlight'
import { SearchStatusLine } from './SearchStatusLine'

interface Props {
  notes: NoteMeta[]
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  onOpen(id: string): void
  onClose(): void
  /** The ids currently shown, so the galaxy can light up their stars. */
  onResultsChange(ids: string[]): void
}

const MATCH_LABEL = { words: 'words', meaning: 'meaning', both: 'words + meaning' }
const MATCH_TITLE = {
  words: 'Contains the words you typed',
  meaning: 'About the same thing, even without the same words',
  both: 'Contains your words and is about the same thing'
}

export function SearchPalette({ notes, subjects, colorOf, onOpen, onClose, onResultsChange }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  /** The query the current results belong to (so "No notes found" doesn't flash while typing). */
  const [resultsFor, setResultsFor] = useState('')
  const [active, setActive] = useState(0)
  const [status, setStatus] = useState<SearchStatus | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const onResultsRef = useRef(onResultsChange)
  onResultsRef.current = onResultsChange

  // Nothing typed yet: show the most recently changed notes.
  const recent = useMemo<SearchResult[]>(
    () =>
      [...notes]
        .sort((a, b) => b.modified - a.modified)
        .slice(0, 8)
        .map((n) => ({ id: n.id, title: n.title, subject: n.subject, snippet: n.summary ?? '', match: 'words', score: 0 })),
    [notes]
  )
  const shown = query.trim() ? results : recent

  useEffect(() => {
    window.vault.searchStatus().then(setStatus)
    return window.vault.onSearchStatus(setStatus)
  }, [])

  // Search while typing, waiting a moment after the last key.
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      window.vault.search(q).then((r) => {
        if (cancelled) return
        setResults(r)
        setResultsFor(q)
        setActive(0)
      })
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    onResultsRef.current(query.trim() ? results.map((r) => r.id) : [])
  }, [query, results])
  useEffect(() => () => onResultsRef.current([]), []) // un-light stars when closing

  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? id

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && shown[active]) {
      e.preventDefault()
      onOpen(shown[active].id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
  }

  return (
    <div className="search-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass search" role="dialog" aria-label="Search" onKeyDown={onKeyDown}>
        <div className="search__input-row">
          <span className="search__icon" aria-hidden>
            ⌕
          </span>
          <input
            className="search__input"
            placeholder="Search your galaxy…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>

        <ul className="search__results" ref={listRef}>
          {!query.trim() && shown.length > 0 && <li className="search__section">Recently changed</li>}
          {shown.map((r, i) => (
            <li
              key={r.id}
              className={`search__result ${i === active ? 'is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => onOpen(r.id)}
            >
              <span className="swatch" style={{ background: colorOf(r.subject), color: colorOf(r.subject) }} />
              <div className="search__text">
                <div className="search__title-row">
                  <span className="search__title">{r.title}</span>
                  <span className="search__subject">{subjectName(r.subject)}</span>
                  {query.trim() && (
                    <span className={`search__match search__match--${r.match}`} title={MATCH_TITLE[r.match]}>
                      {MATCH_LABEL[r.match]}
                    </span>
                  )}
                </div>
                {r.snippet && (
                  <div className="search__snippet">
                    <Highlight text={r.snippet} />
                  </div>
                )}
              </div>
            </li>
          ))}
          {query.trim() && resultsFor === query.trim() && results.length === 0 && (
            <li className="search__empty">No notes found for “{query.trim()}”.</li>
          )}
        </ul>

        <footer className="search__footer">
          <SearchStatusLine status={status} />
          <span className="search__keys">
            <kbd>↑</kbd>
            <kbd>↓</kbd> choose <kbd>Enter</kbd> open
          </span>
        </footer>
      </div>
    </div>
  )
}
