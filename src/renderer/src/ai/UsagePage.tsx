// The Usage page: what the AI used today and this week, and what Claude Code reports about
// your Pro limits. (The API section with dollars and budgets comes in phase 5.)
import { FEATURE_LABELS, type AiSettings, type AiStatus, type UsageSummary } from '@shared/ai'
import { Modal } from '../components/Modal'
import { ApiUsageSection } from './ApiUsageSection'

const CLAUDE_USAGE_URL = 'https://claude.ai/settings/usage'

interface Props {
  status: AiStatus | null
  /** Pro plan usage. */
  usage: UsageSummary | null
  apiUsage: UsageSummary | null
  settings: AiSettings | null
  onUpdateSettings(changes: Partial<AiSettings>): void
  onOpenSettings(): void
  onClose(): void
}

function timeText(ms: number): string {
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return sameDay ? `today ${time}` : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`
}

function ago(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`
}

/** A rough feel for how heavy today was, from the number of requests and tokens. */
function heaviness(u: UsageSummary): { label: string; level: number } {
  const score = u.today.requests + u.today.tokens / 20_000
  if (score === 0) return { label: 'Nothing yet today', level: 0 }
  if (score < 10) return { label: 'Light', level: 1 }
  if (score < 40) return { label: 'Moderate', level: 2 }
  return { label: 'Heavy', level: 3 }
}

export function UsagePage({ status, usage, apiUsage, settings, onUpdateSettings, onOpenSettings, onClose }: Props) {
  const five = status?.limits?.fiveHour
  const week = status?.limits?.sevenDay
  const heavy = usage ? heaviness(usage) : null
  const maxFeature = Math.max(1, ...(usage?.byFeatureWeek.map((f) => f.requests) ?? [1]))

  return (
    <Modal title="AI usage" onClose={onClose} width={680}>
      <section className="usage-section">
        <div className="usage-section__title">
          <h3>Claude Pro plan</h3>
          <span className="badge">{settings?.source === 'pro' ? 'in use' : 'not in use'}</span>
        </div>
        <p className="muted">
          Pro requests cost nothing extra: they come out of your normal Pro usage limits.
        </p>

        <div className="stat-row">
          <div className="stat">
            <strong>{usage?.today.requests ?? 0}</strong>
            <span>requests today</span>
          </div>
          <div className="stat">
            <strong>{usage?.week.requests ?? 0}</strong>
            <span>this week</span>
          </div>
          <div className="stat">
            <strong>$0</strong>
            <span>extra cost</span>
          </div>
          {heavy && (
            <div className="stat">
              <strong className={`heavy heavy--${heavy.level}`}>{heavy.label}</strong>
              <span>today's use</span>
            </div>
          )}
        </div>

        <h4>Your Pro limits</h4>
        {five || week ? (
          <>
            {five && <Meter label="5-hour window" value={five.utilization} note={`resets ${timeText(five.resetsAt)}`} />}
            {week && <Meter label="Weekly" value={week.utilization} note={`resets ${timeText(week.resetsAt)}`} />}
            <p className="muted small">
              As reported by Claude Code with your last AI request ({ago(status!.limits!.reportedAt)}). Other use of your
              Pro plan (the Claude app, claude.ai) also counts, so the live numbers can be higher. The exact current
              numbers are on claude.ai.
            </p>
          </>
        ) : (
          <p className="muted small">
            The app can't see your remaining Pro limit until it makes its first AI request; Claude Code then reports it.
            The exact numbers are always on claude.ai.
          </p>
        )}
        {status?.limitReached && <p className="error">{status.limitReached.message} AI features are paused until then.</p>}
        <button className="button" onClick={() => window.vault.openExternal(CLAUDE_USAGE_URL)}>
          Open my usage on claude.ai ↗
        </button>

        {usage && usage.byFeatureWeek.length > 0 && (
          <>
            <h4>What used the most this week</h4>
            <ul className="bars">
              {usage.byFeatureWeek.map((f) => (
                <li key={f.feature}>
                  <span className="bars__label">{FEATURE_LABELS[f.feature]}</span>
                  <span className="bars__bar">
                    <span style={{ width: `${(f.requests / maxFeature) * 100}%` }} />
                  </span>
                  <span className="bars__value">{f.requests}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {usage && usage.recent.length > 0 && (
          <>
            <h4>Recent requests</h4>
            <table className="usage-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Feature</th>
                  <th>Model</th>
                  <th>Tokens</th>
                </tr>
              </thead>
              <tbody>
                {usage.recent.slice(0, 8).map((r) => (
                  <tr key={r.time + r.feature} className={r.ok ? '' : 'is-failed'} title={r.error}>
                    <td>{ago(r.time)}</td>
                    <td>{FEATURE_LABELS[r.feature]}</td>
                    <td>{r.ok ? r.model.replace(/^claude-/, '') : 'failed'}</td>
                    <td>{(r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      {settings && (
        <section className="usage-section">
          <h3>Background work</h3>
          <p className="muted">
            New uploads are tagged one at a time with a light model, so many uploads don't use up your limits at once.
          </p>
          <div className="row">
            <span>
              {status?.queue.waiting ?? 0} waiting{status?.queue.running ? ' · working on one now' : ''}
            </span>
            <button className="button" onClick={() => onUpdateSettings({ backgroundPaused: !settings.backgroundPaused })}>
              {settings.backgroundPaused ? '▶ Resume' : '⏸ Pause'}
            </button>
          </div>
        </section>
      )}

      {settings && <ApiUsageSection usage={apiUsage} status={status} settings={settings} onOpenSettings={onOpenSettings} />}
    </Modal>
  )
}

function Meter({ label, value, note }: { label: string; value: number; note: string }) {
  const pct = Math.round(value * 100)
  return (
    <div className="meter">
      <div className="meter__row">
        <span>{label}</span>
        <span>
          <strong>{pct}%</strong> used · <span className="muted">{note}</span>
        </span>
      </div>
      <div className={`meter__bar ${pct >= 90 ? 'is-high' : pct >= 70 ? 'is-mid' : ''}`}>
        <span style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  )
}
