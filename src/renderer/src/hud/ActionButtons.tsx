// Top-right buttons: Search, Ask AI, Study, Investments, Upload, New note, Calm, Settings.
import { CalmToggle } from './CalmToggle'

interface Props {
  calm: boolean
  onCalmChange(calm: boolean): void
  onUpload(): void
  onNewNote(): void
  onSearch(): void
  onChat(): void
  onStudy(): void
  onInvestments(): void
  onSettings(): void
}

export function ActionButtons(props: Props) {
  const { calm, onCalmChange, onUpload, onNewNote, onSearch, onChat, onStudy, onInvestments, onSettings } = props
  return (
    <div className="actions">
      <button className="glass pill pill--search" onClick={onSearch} title="Search by words and meaning (Ctrl+K)">
        <span className="pill__icon" aria-hidden>
          ⌕
        </span>
        <span className="pill__label">Search</span>
        <kbd>Ctrl K</kbd>
      </button>
      <button className="glass pill" onClick={onChat} title="Ask questions about your notes (Ctrl+J)">
        <span className="pill__icon" aria-hidden>
          ✦
        </span>
        <span className="pill__label">Ask AI</span>
      </button>
      <button className="glass pill" onClick={onStudy} title="Flashcards and quizzes from your notes (Ctrl+L)">
        <span className="pill__icon" aria-hidden>
          🎓
        </span>
        <span className="pill__label">Study</span>
      </button>
      <button className="glass pill" onClick={onInvestments} title="What you own, and a note per stock">
        <span className="pill__icon" aria-hidden>
          ◈
        </span>
        <span className="pill__label">Investments</span>
      </button>
      <button className="glass pill" onClick={onUpload} title="Add files (Ctrl+O) — or drag them onto the window">
        <span className="pill__icon" aria-hidden>
          ⇪
        </span>
        <span className="pill__label">Upload</span>
      </button>
      <button className="glass pill" onClick={onNewNote} title="Write a quick note (Ctrl+N)">
        <span className="pill__icon" aria-hidden>
          ✎
        </span>
        <span className="pill__label">New note</span>
      </button>
      <CalmToggle calm={calm} onChange={onCalmChange} />
      <button className="glass pill pill--icon" onClick={onSettings} title="Settings" aria-label="Settings">
        ⚙
      </button>
    </div>
  )
}
