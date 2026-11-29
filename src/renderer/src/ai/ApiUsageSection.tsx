// The Usage page's API part: what you spent (today, week, month, all time), a chart per day,
// where it went (models, features), the priciest requests, your credit and budget.
import { FEATURE_LABELS, type AiSettings, type AiStatus, type UsageSummary } from '@shared/ai'
import { money, SpendChart } from '../components/SpendChart'

const BILLING_URL = 'https://console.anthropic.com/settings/billing'

interface Props {
  usage: UsageSummary | null
  status: AiStatus | null
  settings: AiSettings
  onOpenSettings(): void
}

function ago(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`
}

function HBars({ rows }: { rows: Array<{ label: string; usd: number; requests: number }> }) {
  const max = Math.max(0.000001, ...rows.map((r) => r.usd))
  return (
    <ul className="bars bars--money">
      {rows.map((r) => (
        <li key={r.label} title={`${r.requests} requests`}>
          <span className="bars__label">{r.label}</span>
          <span className="bars__bar">
            <span style={{ width: `${(r.usd / max) * 100}%` }} />
          </span>
          <span className="bars__value">{money(r.usd)}</span>
        </li>
      ))}
    </ul>
  )
}

export function ApiUsageSection({ usage, status, settings, onOpenSettings }: Props) {
  const api = usage?.api
  const inUse = settings.source === 'api' || settings.apiForBackground
  const budget = status?.budget

  if (!status?.api.keySet && !api?.allTimeUsd) {
    return (
      <section className="usage-section">
        <h3>Anthropic API</h3>
        <p className="muted">
          Optional: pay per request with your own API key, for example when your Pro limit is reached. Nothing is set up
          yet.
        </p>
        <button className="button" onClick={onOpenSettings}>
          Set up the API…
        </button>
      </section>
    )
  }

  return (
    <section className="usage-section">
      <div className="usage-section__title">
        <h3>Anthropic API</h3>
        <span className="badge">{settings.source === 'api' ? 'in use' : settings.apiForBackground ? 'background tasks' : 'not in use'}</span>
      </div>
      <p className="muted small">
        These dollar amounts are the app's close estimate (tokens × the prices in pricing.ts). Your official bill is on the
        Anthropic console.
      </p>

      <div className="stat-row">
        <div className="stat">
          <strong>{money(usage?.today.costUsd ?? 0)}</strong>
          <span>today</span>
        </div>
        <div className="stat">
          <strong>{money(usage?.week.costUsd ?? 0)}</strong>
          <span>this week</span>
        </div>
        <div className="stat">
          <strong>{money(usage?.month.costUsd ?? 0)}</strong>
          <span>this month</span>
        </div>
        <div className="stat">
          <strong>{money(api?.allTimeUsd ?? 0)}</strong>
          <span>all time</span>
        </div>
      </div>

      {budget && (
        <div className="meter">
          <div className="meter__row">
            <span>Monthly budget</span>
            <span>
              <strong>{money(budget.spentUsd)}</strong> of {money(budget.budgetUsd)}
              {budget.paused && <span className="error"> · API paused</span>}
            </span>
          </div>
          <div className={`meter__bar ${budget.spentUsd >= budget.budgetUsd ? 'is-high' : budget.spentUsd >= budget.budgetUsd * 0.8 ? 'is-mid' : ''}`}>
            <span style={{ width: `${Math.min(100, (budget.spentUsd / budget.budgetUsd) * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="stat-row">
        {api?.creditRemainingUsd !== null && api?.creditRemainingUsd !== undefined ? (
          <div className="stat" title="The credit you typed in Settings, minus what the app spent since then">
            <strong className={api.creditRemainingUsd < 1 ? 'heavy heavy--3' : ''}>{money(api.creditRemainingUsd)}</strong>
            <span>credit left (estimate)</span>
          </div>
        ) : (
          <button className="stat stat--button" onClick={onOpenSettings}>
            <strong>+</strong>
            <span>enter your credit balance</span>
          </button>
        )}
        {api?.official ? (
          <div className="stat" title="Anthropic's own numbers, from the Usage & Cost API (Admin key)">
            <strong>{api.official.error ? '—' : money(api.official.monthUsd)}</strong>
            <span>
              {api.official.error
                ? api.official.error
                : `this month per Anthropic${api.official.dataUntil ? ` (data up to ${new Date(api.official.dataUntil).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})` : ''}`}
            </span>
          </div>
        ) : (
          <div className="stat" title="Add an Admin API key in Settings to see Anthropic's own numbers here">
            <strong className="muted">—</strong>
            <span>official numbers: add an Admin key (optional)</span>
          </div>
        )}
      </div>
      {api?.official && !api.official.error && (
        <p className="muted small">
          Anthropic's numbers lag 4 to 24 hours behind (updated every 15 minutes, last {ago(api.official.fetchedAt)}), so the
          app's estimate above is the live one.
        </p>
      )}

      {api && (
        <>
          <h4>Spending per day (last 30 days)</h4>
          <SpendChart days={api.perDay} />
        </>
      )}

      {api && api.byModelMonth.length > 0 && (
        <div className="two-col">
          <div>
            <h4>By model (this month)</h4>
            <HBars rows={api.byModelMonth.map((m) => ({ label: m.model.replace(/^claude-/, ''), usd: m.costUsd, requests: m.requests }))} />
          </div>
          <div>
            <h4>By feature (this month)</h4>
            <HBars rows={api.byFeatureMonth.map((f) => ({ label: FEATURE_LABELS[f.feature] ?? f.feature, usd: f.costUsd, requests: f.requests }))} />
          </div>
        </div>
      )}

      {api && api.mostExpensive.length > 0 && (
        <>
          <h4>Most expensive requests (last 30 days)</h4>
          <table className="usage-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Feature</th>
                <th>Model</th>
                <th>Tokens</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody>
              {api.mostExpensive.map((r) => (
                <tr key={`${r.time}-${r.feature}`}>
                  <td>{ago(r.time)}</td>
                  <td>{FEATURE_LABELS[r.feature]}</td>
                  <td>{r.model.replace(/^claude-/, '')}</td>
                  <td>{(r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens).toLocaleString()}</td>
                  <td>{money(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="row usage-actions">
        <span className="muted small">{inUse ? '' : 'Not in use right now; switch in Settings.'}</span>
        <button className="button" onClick={() => window.vault.openExternal(BILLING_URL)}>
          Open billing on console.anthropic.com ↗
        </button>
      </div>
    </section>
  )
}
