// Bottom-left corner: always shows what the AI is using. Click it for the Usage page.
//   Pro:        "Pro · 23 requests today · $0 extra"
//   API:        "API · $1.24 this month"
//   Pro + API:  "Pro + API · 23 requests today · $0.12 this month"
// It glows briefly whenever the numbers go up.
import { useEffect, useRef, useState } from 'react'
import type { AiSettings, AiStatus, UsageSummary } from '@shared/ai'
import { money } from '../components/SpendChart'

interface Props {
  status: AiStatus | null
  settings: AiSettings | null
  proUsage: UsageSummary | null
  apiUsage: UsageSummary | null
  onOpen(): void
}

export function UsageBadge({ status, settings, proUsage, apiUsage, onOpen }: Props) {
  const [glow, setGlow] = useState(false)
  const requests = (proUsage?.today.requests ?? 0) + (apiUsage?.today.requests ?? 0)
  const apiMonth = apiUsage?.month.costUsd ?? 0
  const previous = useRef({ requests, apiMonth })

  // Glow for a moment when a number goes up.
  useEffect(() => {
    const before = previous.current
    previous.current = { requests, apiMonth }
    if (requests <= before.requests && apiMonth <= before.apiMonth) return
    setGlow(true)
    const t = setTimeout(() => setGlow(false), 1600)
    return () => clearTimeout(t)
  }, [requests, apiMonth])

  if (!status || !settings) return null
  const fiveHour = status.limits?.fiveHour
  const q = status.queue
  const budget = status.budget
  const problem = status.limitReached
    ? 'limit reached'
    : status.source === 'api' && budget?.paused
      ? 'budget used up'
      : !status.health.loggedIn
        ? 'not connected'
        : null

  return (
    <button
      className={`glass usage-badge ${glow ? 'usage-badge--glow' : ''} ${problem ? 'usage-badge--problem' : ''}`}
      onClick={onOpen}
      title="AI usage: click for details"
    >
      <span className="usage-badge__source">{status.label}</span>
      {problem ? (
        <span>{problem}</span>
      ) : settings.source === 'api' ? (
        <span className="usage-badge__cost">{money(apiMonth)} this month</span>
      ) : (
        <>
          <span>
            {requests} {requests === 1 ? 'request' : 'requests'} today
          </span>
          <span className="dot-sep">·</span>
          <span className="usage-badge__cost">{settings.apiForBackground ? `${money(apiMonth)} this month` : '$0 extra'}</span>
        </>
      )}
      {settings.source === 'pro' && fiveHour && !problem && (
        <span className="usage-meter" title={`Claude Code last reported ${Math.round(fiveHour.utilization * 100)}% of your 5-hour Pro window used`}>
          <span style={{ width: `${Math.min(100, fiveHour.utilization * 100)}%` }} />
        </span>
      )}
      {budget && (settings.source === 'api' || settings.apiForBackground) && (
        <span className="usage-meter usage-meter--budget" title={`${money(budget.spentUsd)} of your ${money(budget.budgetUsd)} monthly budget`}>
          <span style={{ width: `${Math.min(100, (budget.spentUsd / budget.budgetUsd) * 100)}%` }} />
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
