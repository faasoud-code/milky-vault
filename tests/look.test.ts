import { describe, expect, it } from 'vitest'
import { sanitizeLook } from '../src/shared/look'
import { ALL_FIELDS, buildTheme, defaultValue, PRESETS } from '../src/renderer/src/theme/look'
import { theme } from '../src/renderer/src/theme/theme'

describe('look settings', () => {
  it('puts your changes on top of the defaults without changing the defaults', () => {
    const t = buildTheme({ values: { 'galaxy.glowStrength': 1.5, 'ui.accent': '#ff0000' }, subjectColors: { 'school/math': '#00ff00' } })
    expect(t.galaxy.glowStrength).toBe(1.5)
    expect(t.ui.accent).toBe('#ff0000')
    expect(t.galaxy.subjectColors['school/math']).toBe('#00ff00')
    expect(t.galaxy.subjectColors.investments).toBe(theme.galaxy.subjectColors.investments)
    expect(theme.galaxy.glowStrength).toBe(1) // the defaults stay untouched
    expect(theme.galaxy.subjectColors['school/math']).toBeUndefined()
  })

  it('ignores values that are unknown, out of range or the wrong type', () => {
    const t = buildTheme({ values: { 'galaxy.glowStrength': 99, 'ui.accent': 5, 'galaxy.noSuchThing': 1 }, subjectColors: {} })
    expect(t.galaxy.glowStrength).toBe(theme.galaxy.glowStrength)
    expect(t.ui.accent).toBe(theme.ui.accent)
  })

  it('cleans a hand-edited look.json', () => {
    expect(
      sanitizeLook({ values: { 'galaxy.twinkle': 0.2, 'galaxy.x': 'red', '__proto__.a': 1, 'ui.accent': '#abcdef' }, subjectColors: { a: '#123456', b: 'blue' } })
    ).toEqual({ values: { 'galaxy.twinkle': 0.2, 'ui.accent': '#abcdef' }, subjectColors: { a: '#123456' } })
    expect(sanitizeLook('nonsense')).toEqual({ values: {}, subjectColors: {} })
  })

  it('every slider and preset points at a real theme value within its range', () => {
    for (const f of ALL_FIELDS) {
      const d = defaultValue(f.path)
      expect(d, f.path).toBeDefined()
      if (f.kind === 'range') expect((d as number) >= f.min && (d as number) <= f.max, f.path).toBe(true)
    }
    for (const p of PRESETS) {
      for (const [path, v] of Object.entries(p.values)) {
        const field = ALL_FIELDS.find((f) => f.path === path)
        expect(field, `${p.name}: ${path}`).toBeDefined()
        const [section, key] = path.split('.') as ['galaxy', 'glowStrength']
        expect(buildTheme({ values: { [path]: v }, subjectColors: {} })[section][key], `${p.name}: ${path}`).toBe(v)
      }
    }
  })
})
