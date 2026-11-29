// A field to paste an API key. The key is checked with Anthropic, then saved in your system
// keychain; afterwards only its last 4 characters are ever shown.
import { useState } from 'react'
import type { AiStatus } from '@shared/ai'

interface Props {
  label: string
  help: string
  placeholder: string
  /** "…a1b2" when a key is saved. */
  savedHint?: string
  saved: boolean
  keychainOk: boolean
  onSave(key: string): Promise<AiStatus>
  onRemove(): Promise<AiStatus>
  onStatus(status: AiStatus): void
}

export function KeyField(p: Props) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      p.onStatus(await p.onSave(value.trim()))
      setValue('')
    } catch (e) {
      // Electron prefixes errors from the Node side; show only the friendly part.
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="key-field">
      <div className="key-field__label">
        <span>{p.label}</span>
        <small className="muted">{p.help}</small>
      </div>
      {p.saved ? (
        <div className="key-field__row">
          <span className="health is-ok">✓ Saved in your keychain ({p.savedHint})</span>
          <button className="text-button" onClick={async () => p.onStatus(await p.onRemove())}>
            Remove
          </button>
        </div>
      ) : (
        <form
          className="key-field__row"
          onSubmit={(e) => {
            e.preventDefault()
            if (value.trim()) save()
          }}
        >
          <input
            className="field"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={p.keychainOk ? p.placeholder : 'No secure keychain found'}
            disabled={!p.keychainOk || busy}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button className="button" type="submit" disabled={!value.trim() || busy || !p.keychainOk}>
            {busy ? 'Checking…' : 'Save'}
          </button>
        </form>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
