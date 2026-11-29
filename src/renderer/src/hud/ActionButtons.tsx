// Top-right buttons: Upload, New note, Calm.
import { CalmToggle } from './CalmToggle'

interface Props {
  calm: boolean
  onCalmChange(calm: boolean): void
  onUpload(): void
  onNewNote(): void
  onSearch(): void
}

export function ActionButtons({ calm, onCalmChange, onUpload, onNewNote, onSearch }: Props) {
  return (
    <div className="actions">
      <button className="glass pill pill--search" onClick={onSearch} title="Search by words and meaning (Ctrl+K)">
        <span className="pill__icon" aria-hidden>
          ⌕
        </span>
        Search
        <kbd>Ctrl K</kbd>
      </button>
      <button className="glass pill" onClick={onUpload} title="Add files (Ctrl+O) — or drag them onto the window">
        <span className="pill__icon" aria-hidden>
          ⇪
        </span>
        Upload
      </button>
      <button className="glass pill" onClick={onNewNote} title="Write a quick note (Ctrl+N)">
        <span className="pill__icon" aria-hidden>
          ✎
        </span>
        New note
      </button>
      <CalmToggle calm={calm} onChange={onCalmChange} />
    </div>
  )
}
