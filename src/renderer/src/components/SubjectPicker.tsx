// A text box for the subject (folder) with suggestions from your existing subjects.
// Typing a new one, like "school/chemistry", creates that folder.
import { useId } from 'react'
import type { SubjectInfo } from '@shared/types'

/** Suggested even before they exist, so the first notes land in a sensible place. */
const STARTER_SUBJECTS = ['school/math', 'school/history', 'school/biology', 'school/english', 'investments']

interface Props {
  value: string
  subjects: SubjectInfo[]
  onChange(value: string): void
  autoFocus?: boolean
}

export function SubjectPicker({ value, subjects, onChange, autoFocus }: Props) {
  const listId = useId()
  const options = [...new Set([...subjects.map((s) => s.id).filter((s) => s !== 'general'), ...STARTER_SUBJECTS])]
  return (
    <>
      <input
        className="field"
        list={listId}
        value={value}
        placeholder="general (vault root)"
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        spellCheck={false}
      />
      <datalist id={listId}>
        {options.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  )
}
