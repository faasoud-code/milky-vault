// Bar chart of API spending per day (last 30 days), drawn as plain SVG.
// One color (amounts only, so no legend), quiet axis, a tooltip on every bar, and a table view.
import { useState } from 'react'

interface Day {
  day: string // "2026-11-29"
  costUsd: number
  requests: number
}

const W = 560
const H = 150
const PAD = { top: 10, right: 8, bottom: 22, left: 44 }

export function money(usd: number): string {
  if (usd === 0) return '$0'
  if (Math.abs(usd) < 0.01) return '<$0.01'
  return `${usd < 0 ? '-' : ''}$${Math.abs(usd).toFixed(2)}`
}

/** A tidy top value for the axis: 0.01, 0.025, 0.05, 0.1, 0.25, ... */
function niceMax(v: number): number {
  const steps = [1, 2.5, 5, 10]
  let base = 0.01
  for (;;) {
    for (const s of steps) if (base * s >= v) return base * s
    base *= 10
  }
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

/** A bar with a 4px rounded top and a square bottom on the baseline. */
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

export function SpendChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const max = niceMax(Math.max(0.01, ...days.map((d) => d.costUsd)))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / days.length
  const barW = Math.max(2, slot - 2) // 2px gap between bars
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH
  const total = days.reduce((s, d) => s + d.costUsd, 0)

  if (asTable) {
    const withSpend = [...days].reverse().filter((d) => d.requests > 0)
    return (
      <div className="spend-chart">
        <button className="text-button spend-chart__toggle" onClick={() => setAsTable(false)}>
          Show chart
        </button>
        {withSpend.length === 0 ? (
          <p className="muted small">No API requests in the last 30 days.</p>
        ) : (
          <table className="usage-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Requests</th>
                <th>Spent</th>
              </tr>
            </thead>
            <tbody>
              {withSpend.map((d) => (
                <tr key={d.day}>
                  <td>{dayLabel(d.day)}</td>
                  <td>{d.requests}</td>
                  <td>{money(d.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  const h = hover !== null ? days[hover] : null
  return (
    <div className="spend-chart">
      <button className="text-button spend-chart__toggle" onClick={() => setAsTable(true)}>
        Show as table
      </button>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`API spending per day over the last 30 days, ${money(total)} in total`}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} className={f === 0 ? 'axis-line' : 'grid-line'} />
            <text x={PAD.left - 6} y={y(max * f) + 3.5} className="axis-text" textAnchor="end">
              {money(max * f)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2
          const top = y(d.costUsd)
          const height = PAD.top + innerH - top
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)}>
              {/* Invisible full-height hit area, so thin bars are easy to hover */}
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH} fill="transparent" />
              {height > 0.5 && (
                <path className={`bar ${hover === i ? 'is-hover' : ''}`} d={roundedTop(x, top, barW, height, Math.min(4, barW / 2, height))} />
              )}
            </g>
          )
        })}
        {[0, Math.floor(days.length / 2), days.length - 1].map((i) => (
          <text key={i} x={PAD.left + i * slot + slot / 2} y={H - 6} className="axis-text" textAnchor="middle">
            {days[i] ? dayLabel(days[i].day) : ''}
          </text>
        ))}
      </svg>
      {h && hover !== null && (
        <div className="chart-tooltip" style={{ left: `${((PAD.left + hover * slot + slot / 2) / W) * 100}%` }}>
          <strong>{money(h.costUsd)}</strong>
          <span>
            {dayLabel(h.day)} · {h.requests} {h.requests === 1 ? 'request' : 'requests'}
          </span>
        </div>
      )}
    </div>
  )
}
