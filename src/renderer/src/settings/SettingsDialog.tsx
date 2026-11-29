// Settings → AI. (Phase 7 adds the look: colors, fonts, glow.)
import { PRO_MODELS, type AiSettings, type AiStatus, type ProModel } from '@shared/ai'
import { Modal } from '../components/Modal'

const MODEL_LABELS: Record<ProModel, string> = {
  default: 'Claude Code default (strongest)',
  opus: 'Opus (strongest, uses limits fastest)',
  sonnet: 'Sonnet (balanced)',
  haiku: 'Haiku (light, saves your limits)'
}

interface Props {
  settings: AiSettings
  status: AiStatus | null
  onChange(changes: Partial<AiSettings>): void
  onClose(): void
}

export function SettingsDialog({ settings, status, onChange, onClose }: Props) {
  const h = status?.health
  return (
    <Modal title="Settings" onClose={onClose} width={600}>
      <section className="settings-section">
        <h3>AI source</h3>
        <div className="choice-row">
          <label className={`choice ${settings.source === 'pro' ? 'is-on' : ''}`}>
            <input type="radio" name="source" checked={settings.source === 'pro'} onChange={() => onChange({ source: 'pro' })} />
            <strong>Pro plan via Claude Code</strong>
            <span className="muted">Free with your Pro subscription; uses your Pro limits.</span>
            <span className={`health ${h?.loggedIn ? 'is-ok' : 'is-bad'}`}>
              {h?.loggedIn ? `✓ Connected${h.plan ? ` (${h.plan})` : ''}${h.version ? ` · Claude Code ${h.version}` : ''}` : (h?.problem ?? 'Checking…')}
            </span>
          </label>
          <label className="choice is-disabled" title="Coming in phase 5">
            <input type="radio" name="source" disabled />
            <strong>Anthropic API</strong>
            <span className="muted">Pay per request with your own key. Coming in phase 5.</span>
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h3>Models (Pro plan)</h3>
        <label className="setting">
          <span>
            Chat and study tools
            <small className="muted">Your questions; quality matters most here.</small>
          </span>
          <select className="field" value={settings.proChatModel} onChange={(e) => onChange({ proChatModel: e.target.value as ProModel })}>
            {PRO_MODELS.map((m) => (
              <option key={m} value={m}>
                {MODEL_LABELS[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="setting">
          <span>
            Background tasks
            <small className="muted">Tagging and summaries of uploads; a light model saves your limits.</small>
          </span>
          <select className="field" value={settings.proBackgroundModel} onChange={(e) => onChange({ proBackgroundModel: e.target.value as ProModel })}>
            {PRO_MODELS.map((m) => (
              <option key={m} value={m}>
                {MODEL_LABELS[m]}
              </option>
            ))}
          </select>
        </label>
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
