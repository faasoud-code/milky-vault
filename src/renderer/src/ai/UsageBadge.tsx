// Bottom-left corner: always shows what the AI is using. Click it for the Usage page.
// Pro mode: "Pro · 23 requests today · $0 extra". It glows briefly whenever the numbers go up.
import { useEffect, useRef, useState } from 'react'
import type { AiStatus, UsageSummary } from '@shared/ai'

interface Props {
  status: AiStatus | null
  usage: UsageSummary | null
  onOpen(): void
}

export function UsageBadge({ status, usage, onOpen }: Props) {
  const [glow, setGlow] = useState(false)
  const requests = usage?.today.requests ?? 0
  const previous = useRef(requests)

  // Glow for a moment when the number goes up.
  useEffect(() => {
    const wentUp = requests > previous.current
    previous.current = requests
    if (!wentUp) return
    setGlow(true)
    const t = setTimeout(() => setGlow(false), 1600)
    return () => clearTimeout(t)
  }, [requests])

  if (!status) return null
  const source = status.source === 'api' ? 'API' : 'Pro'
  const fiveHour = status.limits?.fiveHour
  const q = status.queue
  const problem = status.limitReached ? 'limit reached' : !status.health.loggedIn ? 'not connected' : null

  return (
    <button className={`glass usage-badge ${glow ? 'usage-badge--glow' : ''} ${problem ? 'usage-badge--problem' : ''}`} onClick={onOpen} title="AI usage — click for details">
      <span className="usage-badge__source">{source}</span>
      {problem ? (
        <span>{problem}</span>
      ) : (
        <>
          <span>
            {requests} {requests === 1 ? 'request' : 'requests'} today
          </span>
          <span className="dot-sep">·</span>
          <span className="usage-badge__cost">{status.source === 'pro' ? '$0 extra' : `$${(usage?.month.costUsd ?? 0).toFixed(2)} this month`}</span>
        </>
      )}
      {status.source === 'pro' && fiveHour && !problem && (
        <span className="usage-meter" title={`Claude Code last reported ${Math.round(fiveHour.utilization * 100)}% of your 5-hour Pro window used`}>
          <span style={{ width: `${Math.min(100, fiveHour.utilization * 100)}%` }} />
        </span>
      )}
      {(q.waiting > 0 || q.running) && (
        <span className="usage-badge__queue">
          {q.paused ? '⏸' : '✨'} {q.waiting} waiting
        </span>
      )}
    </button>
  )
}
