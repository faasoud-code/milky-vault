// Top-left: "128 stars · 6 subjects". Click it to see the subjects and their colors.
import { useState } from 'react'
import type { SubjectInfo } from '@shared/types'
import { useCountUp } from '../lib/useCountUp'

interface Props {
  starCount: number
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  demo: boolean
}

export function StatsCounter({ starCount, subjects, colorOf, demo }: Props) {
  const [open, setOpen] = useState(false)
  const stars = useCountUp(starCount)
  return (
    <div className="glass stats">
      <button className="stats__summary" onClick={() => setOpen(!open)} title="Show subjects">
        <strong>{stars.toLocaleString()}</strong> {starCount === 1 ? 'star' : 'stars'}
        <span className="dot-sep">·</span>
        <strong>{subjects.length}</strong> {subjects.length === 1 ? 'subject' : 'subjects'}
        {demo && <span className="badge">demo</span>}
      </button>
      {open && subjects.length > 0 && (
        <ul className="stats__legend">
          {subjects.map((s) => (
            <li key={s.id} title={s.id}>
              <span className="swatch" style={{ background: colorOf(s.id), color: colorOf(s.id) }} />
              <span className="stats__name">{s.name}</span>
              <span className="stats__count">{s.noteCount}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
