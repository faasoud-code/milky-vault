// Top-right: turns "calm mode" (less animation) on and off.
interface Props {
  calm: boolean
  onChange(calm: boolean): void
}

export function CalmToggle({ calm, onChange }: Props) {
  return (
    <button
      className={`glass pill ${calm ? 'pill--on' : ''}`}
      onClick={() => onChange(!calm)}
      title="Calm mode: slower rotation, no twinkling, quick camera moves"
    >
      <span className="pill__icon" aria-hidden>
        {calm ? '◐' : '○'}
      </span>
      <span className="pill__label">Calm</span>
    </button>
  )
}
