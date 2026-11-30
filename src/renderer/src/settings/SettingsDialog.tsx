// Settings → AI: where requests go (Pro plan or API), models, the API key, budget and credit.
// (Phase 7 adds the look: colors, fonts, glow.)
import { useEffect, useState } from 'react'
import { API_MODEL_IDS, PRO_MODELS, type AiSettings, type AiStatus, type ApiModel, type ProModel } from '@shared/ai'
import { Modal } from '../components/Modal'
import { KeyField } from './KeyField'

// Kept short so they fit in narrow windows; the help text explains the rest.
const PRO_LABELS: Record<ProModel, string> = {
  default: 'Default (strongest)',
  opus: 'Opus',
  sonnet: 'Sonnet',
  haiku: 'Haiku (saves limits)'
}

/** Price in dollars per million input / output tokens (from pricing.ts). */
const API_LABELS: Record<ApiModel, string> = {
  'claude-opus-5-5': 'Opus 5.5 · $4/$20',
  'claude-sonnet-5-5': 'Sonnet 5.5 · $2/$10',
  'claude-haiku-5-5': 'Haiku 5.5 · $0.10/$0.50'
}

interface Props {
  settings: AiSettings
  status: AiStatus | null
  onChange(changes: Partial<AiSettings>): void
  onStatus(status: AiStatus): void
  onClose(): void
}

/** A number box that saves when you leave it (empty = no value). */
function MoneyInput({ value, onCommit, placeholder }: { value: number | null; onCommit(v: number | null): void; placeholder: string }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  useEffect(() => setText(value === null ? '' : String(value)), [value])
  const commit = () => {
    const n = Number(text.replace(',', '.').replace(/[$\s]/g, ''))
    onCommit(text.trim() === '' || !isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100)
  }
  return (
    <div className="money-input">
      <span>$</span>
      <input
        className="field"
        inputMode="decimal"
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </div>
  )
}

export function SettingsDialog({ settings, status, onChange, onStatus, onClose }: Props) {
  const h = status?.health
  const api = status?.api
  const proHealth = settings.source === 'pro' ? h : undefined

  return (
    <Modal title="Settings" onClose={onClose} width={640}>
      <section className="settings-section">
        <h3>AI source</h3>
        <div className="choice-row">
          <label className={`choice ${settings.source === 'pro' ? 'is-on' : ''}`}>
            <input type="radio" name="source" checked={settings.source === 'pro'} onChange={() => onChange({ source: 'pro', returnToProAt: null })} />
            <strong>Pro plan via Claude Code</strong>
            <span className="muted">No extra cost; uses your Pro limits.</span>
            {proHealth && (
              <span className={`health ${proHealth.loggedIn ? 'is-ok' : 'is-bad'}`}>
                {proHealth.loggedIn
                  ? `✓ Connected${proHealth.plan ? ` (${proHealth.plan})` : ''}${proHealth.version ? ` · Claude Code ${proHealth.version}` : ''}`
                  : proHealth.problem}
              </span>
            )}
          </label>
          <label className={`choice ${settings.source === 'api' ? 'is-on' : ''} ${api?.keySet ? '' : 'is-disabled'}`} title={api?.keySet ? '' : 'Save an API key below first'}>
            <input
              type="radio"
              name="source"
              disabled={!api?.keySet}
              checked={settings.source === 'api'}
              onChange={() => onChange({ source: 'api', returnToProAt: null })}
            />
            <strong>Anthropic API</strong>
            <span className="muted">Pay per request with your own key.</span>
            <span className={`health ${api?.keySet ? 'is-ok' : 'is-bad'}`}>{api?.keySet ? '✓ Key saved' : 'Needs an API key (below)'}</span>
          </label>
        </div>
        {settings.source === 'pro' && (
          <label className={`setting setting--toggle ${api?.keySet ? '' : 'is-disabled'}`}>
            <span>
              Use the API only for background tasks
              <small className="muted">Chat stays on Pro; tagging uploads goes to the API (cheap with Haiku) to save your Pro limits.</small>
            </span>
            <input
              type="checkbox"
              disabled={!api?.keySet}
              checked={settings.apiForBackground}
              onChange={(e) => onChange({ apiForBackground: e.target.checked })}
            />
          </label>
        )}
        {settings.returnToProAt && settings.source === 'api' && (
          <p className="muted small">
            Using the API until your Pro limit resets ({new Date(settings.returnToProAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}), then back to Pro automatically.
          </p>
        )}
      </section>

      <section className="settings-section">
        <h3>Models</h3>
        <p className="muted small">API prices are dollars per million tokens read / written (about 750,000 words).</p>
        <div className="settings-grid">
          <span />
          <span className="settings-grid__head">Pro plan</span>
          <span className="settings-grid__head">API</span>
          <span>
            Chat and study tools
            <small className="muted">Quality matters most here.</small>
          </span>
          <select className="field" value={settings.proChatModel} onChange={(e) => onChange({ proChatModel: e.target.value as ProModel })}>
            {PRO_MODELS.map((m) => (
              <option key={m} value={m}>
                {PRO_LABELS[m]}
              </option>
            ))}
          </select>
          <select className="field" value={settings.apiChatModel} onChange={(e) => onChange({ apiChatModel: e.target.value as ApiModel })}>
            {API_MODEL_IDS.map((m) => (
              <option key={m} value={m}>
                {API_LABELS[m]}
              </option>
            ))}
          </select>
          <span>
            Background tasks
            <small className="muted">Tagging and summaries; a light model is plenty.</small>
          </span>
          <select className="field" value={settings.proBackgroundModel} onChange={(e) => onChange({ proBackgroundModel: e.target.value as ProModel })}>
            {PRO_MODELS.map((m) => (
              <option key={m} value={m}>
                {PRO_LABELS[m]}
              </option>
            ))}
          </select>
          <select className="field" value={settings.apiBackgroundModel} onChange={(e) => onChange({ apiBackgroundModel: e.target.value as ApiModel })}>
            {API_MODEL_IDS.map((m) => (
              <option key={m} value={m}>
                {API_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="settings-section">
        <h3>Anthropic API (optional)</h3>
        {api && !api.keychainOk && (
          <p className="error small">No secure keychain (GNOME Keyring) is available, so keys can't be saved safely.</p>
        )}
        <KeyField
          label="API key"
          help="From console.anthropic.com → API keys. Stored encrypted in your system keychain, never in the vault or Git."
          placeholder="sk-ant-api…"
          saved={!!api?.keySet}
          savedHint={api?.keyHint}
          keychainOk={!!api?.keychainOk}
          onSave={(k) => window.vault.setApiKey(k)}
          onRemove={() => window.vault.removeKey('api')}
          onStatus={onStatus}
        />

        <div className="setting">
          <span>
            Monthly budget
            <small className="muted">Gentle warnings at 50%, 80% and 100%. Empty = no budget.</small>
          </span>
          <MoneyInput value={settings.monthlyBudgetUsd} placeholder="e.g. 5" onCommit={(v) => onChange({ monthlyBudgetUsd: v })} />
        </div>
        <label className="setting setting--toggle">
          <span>
            Pause API requests when the budget is used up
            <small className="muted">Pro-plan features keep working.</small>
          </span>
          <input type="checkbox" checked={settings.pauseApiAtBudget} onChange={(e) => onChange({ pauseApiAtBudget: e.target.checked })} />
        </label>
        <div className="setting">
          <span>
            Credit balance now
            <small className="muted">
              Type what console.anthropic.com shows; the app subtracts what it spends from here on.
              {settings.creditSetAt ? ` Last entered ${new Date(settings.creditSetAt).toLocaleDateString()}.` : ''}
            </small>
          </span>
          <MoneyInput
            value={settings.creditBalanceUsd}
            placeholder="e.g. 10"
            onCommit={(v) => onChange({ creditBalanceUsd: v, creditSetAt: v === null ? null : Date.now() })}
          />
        </div>

        <details className="settings-more">
          <summary>Official cost numbers (Admin key, optional)</summary>
          <KeyField
            label="Admin API key"
            help="Lets the app read Anthropic's own cost records every 15 minutes, shown next to the app's estimate. Admin keys start with sk-ant-admin; create one at console.anthropic.com → Settings → Admin keys."
            placeholder="sk-ant-admin…"
            saved={!!api?.adminKeySet}
            savedHint="admin key"
            keychainOk={!!api?.keychainOk}
            onSave={(k) => window.vault.setAdminKey(k)}
            onRemove={() => window.vault.removeKey('admin')}
            onStatus={onStatus}
          />
        </details>
      </section>

      <section className="settings-section">
        <h3>Uploads</h3>
        <label className="setting setting--toggle">
          <span>
            Let the AI file new uploads
            <small className="muted">Chooses the subject, adds tags and a summary, and links related notes.</small>
          </span>
          <input type="checkbox" checked={settings.autoTagUploads} onChange={(e) => onChange({ autoTagUploads: e.target.checked })} />
        </label>
        <label className="setting setting--toggle">
          <span>
            Pause background AI work
            <small className="muted">Waiting tasks stay in line until you resume.</small>
          </span>
          <input type="checkbox" checked={settings.backgroundPaused} onChange={(e) => onChange({ backgroundPaused: e.target.checked })} />
        </label>
      </section>
    </Modal>
  )
}
