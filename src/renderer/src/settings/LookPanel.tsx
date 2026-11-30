// Settings → Look: ready-made styles, color pickers, sliders and a color per subject.
// Every change shows in the galaxy straight away. Defaults live in theme/theme.ts.
import type { LookSettings } from '@shared/look'
import type { SubjectInfo } from '@shared/types'
import { defaultValue, LOOK_GROUPS, PRESETS, type LookField } from '../theme/look'

interface Props {
  look: LookSettings
  subjects: SubjectInfo[]
  colorOf(subjectId: string): string
  onChange(look: LookSettings): void
}

/** Shows numbers like 0.012 or 1500 without long decimals. */
function shortNumber(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString() : String(Number(n.toFixed(3)))
}

export function LookPanel({ look, subjects, colorOf, onChange }: Props) {
  const value = (f: LookField) => look.values[f.path] ?? defaultValue(f.path)
  const setValue = (path: string, v: number | string) => onChange({ ...look, values: { ...look.values, [path]: v } })
  const resetValue = (path: string) => {
    const { [path]: _removed, ...rest } = look.values
    onChange({ ...look, values: rest })
  }
  const activePreset = PRESETS.find((p) => JSON.stringify(p.values) === JSON.stringify(look.values))
  const changed = Object.keys(look.values).length + Object.keys(look.subjectColors).length

  return (
    <>
      <section className="settings-section">
        <h3>Style</h3>
        <div className="preset-row">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              className={`choice ${activePreset === p ? 'is-on' : ''}`}
              onClick={() => onChange({ ...look, values: { ...p.values } })}
            >
              <strong>{p.name}</strong>
              <span className="muted">{p.description}</span>
            </button>
          ))}
        </div>
      </section>

      {LOOK_GROUPS.map((group) => (
        <section key={group.title} className="settings-section">
          <h3>{group.title}</h3>
          <div className={group.fields[0].kind === 'color' ? 'look-colors' : 'look-sliders'}>
            {group.fields.map((f) => {
              const v = value(f)
              const isChanged = look.values[f.path] !== undefined
              return (
                <label key={f.path} className="look-field" title={f.help}>
                  <span className="look-field__label">
                    {f.label}
                    {isChanged && (
                      <button className="look-reset" onClick={(e) => (e.preventDefault(), resetValue(f.path))} title="Back to the default">
                        ↺
                      </button>
                    )}
                  </span>
                  {f.kind === 'color' ? (
                    <input type="color" value={String(v)} onChange={(e) => setValue(f.path, e.target.value)} />
                  ) : (
                    <span className="look-field__range">
                      <input
                        type="range"
                        min={f.min}
                        max={f.max}
                        step={f.step}
                        value={Number(v)}
                        onChange={(e) => setValue(f.path, Number(e.target.value))}
                      />
                      <span className="look-field__value">{shortNumber(Number(v))}</span>
                    </span>
                  )}
                </label>
              )
            })}
          </div>
        </section>
      ))}

      {subjects.length > 0 && (
        <section className="settings-section">
          <h3>Subject colors</h3>
          <div className="look-colors">
            {subjects.map((s) => (
              <label key={s.id} className="look-field">
                <span className="look-field__label">
                  {s.name}
                  {look.subjectColors[s.id] && (
                    <button
                      className="look-reset"
                      title="Back to the automatic color"
                      onClick={(e) => {
                        e.preventDefault()
                        const { [s.id]: _removed, ...rest } = look.subjectColors
                        onChange({ ...look, subjectColors: rest })
                      }}
                    >
                      ↺
                    </button>
                  )}
                </span>
                <input
                  type="color"
                  value={look.subjectColors[s.id] ?? colorOf(s.id)}
                  onChange={(e) => onChange({ ...look, subjectColors: { ...look.subjectColors, [s.id]: e.target.value } })}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="look-footer">
        <span className="muted small">
          Saved automatically. For fonts and more, see <code>CUSTOMIZING.md</code>.
        </span>
        <button className="button button--small" disabled={changed === 0} onClick={() => onChange({ values: {}, subjectColors: {} })}>
          Reset everything
        </button>
      </div>
    </>
  )
}
