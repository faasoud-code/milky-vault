// A friendly banner when the AI can't be used: Claude Code missing, not logged in, or limit reached.
import { useState } from 'react'
import type { AiStatus } from '@shared/ai'

export function AiNotice({ status, onRecheck }: { status: AiStatus | null; onRecheck(): Promise<void> }) {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  if (!status) return null

  let key: string
  let title: string
  let text: string
  if (status.limitReached) {
    key = `limit-${status.limitReached.resetsAt}`
    title = 'Pro limit reached'
    text = `${status.limitReached.message} AI features are paused until then; search and everything else keep working.`
  } else if (!status.health.installed || !status.health.loggedIn) {
    key = `health-${status.health.installed}-${status.health.loggedIn}`
    title = !status.health.installed ? 'Claude Code is not installed' : 'Claude Code is not logged in'
    text = status.health.problem ?? ''
    if (/demo mode/i.test(text)) return null
  } else {
    return null
  }
  if (dismissed === key) return null

  return (
    <div className="glass ai-notice" role="status">
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
      <div className="ai-notice__actions">
        {!status.limitReached && (
          <button
            className="button button--small"
            disabled={checking}
            onClick={async () => {
              setChecking(true)
              await onRecheck()
              setChecking(false)
            }}
          >
            {checking ? 'Checking…' : 'Check again'}
          </button>
        )}
        <button className="icon-button icon-button--small" onClick={() => setDismissed(key)} aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  )
}
