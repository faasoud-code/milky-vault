// A friendly banner when the AI can't be used: Claude Code missing, not logged in, limit reached,
// or API budget used up. When the Pro limit is reached and an API key is saved, it OFFERS the API
// (it never switches by itself, because the API costs money).
import { useState } from 'react'
import type { AiStatus } from '@shared/ai'
import { money } from '../components/SpendChart'

interface Props {
  status: AiStatus | null
  onRecheck(): Promise<void>
  onStatus(status: AiStatus): void
}

function timeText(ms?: number): string {
  if (!ms) return 'the reset'
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function AiNotice({ status, onRecheck, onStatus }: Props) {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!status) return null

  let key: string
  let title: string
  let text: string
  let offerApi = false
  if (status.limitReached) {
    key = `limit-${status.source}-${status.limitReached.resetsAt}`
    title = status.source === 'api' ? 'API rate limit' : 'Pro limit reached'
    text = `${status.limitReached.message} AI features are paused until then; search and everything else keep working.`
    offerApi = status.source === 'pro' && status.api.keySet
  } else if (status.source === 'api' && status.budget?.paused) {
    key = `budget-${status.budget.budgetUsd}`
    title = 'Monthly API budget used up'
    text = `You've spent ${money(status.budget.spentUsd)} of your ${money(status.budget.budgetUsd)} budget, so API requests are paused. Raise the budget in Settings, or switch to Pro.`
  } else if (!status.health.installed || !status.health.loggedIn) {
    key = `health-${status.source}-${status.health.installed}-${status.health.loggedIn}`
    title =
      status.source === 'api' ? 'Anthropic API not set up' : !status.health.installed ? 'Claude Code is not installed' : 'Claude Code is not logged in'
    text = status.health.problem ?? ''
    if (/demo mode/i.test(text)) return null
  } else {
    return null
  }
  if (dismissed === key) return null

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass ai-notice" role="status">
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
        {offerApi && (
          <p className="ai-notice__offer">
            You have an API key saved. You can use the Anthropic API until {timeText(status.limitReached?.resetsAt)} (this
            costs money; the app switches back to Pro by itself afterwards).
          </p>
        )}
      </div>
      <div className="ai-notice__actions">
        {offerApi && (
          <button className="button button--small" disabled={busy} onClick={() => run(async () => onStatus(await window.vault.useApiUntilReset()))}>
            Use the API until then
          </button>
        )}
        {!status.limitReached && !status.budget?.paused && (
          <button className="button button--small" disabled={busy} onClick={() => run(onRecheck)}>
            {busy ? 'Checking…' : 'Check again'}
          </button>
        )}
        <button className="icon-button icon-button--small" onClick={() => setDismissed(key)} aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  )
}
