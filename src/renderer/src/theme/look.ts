// What Settings → Look lets you change, a few ready-made styles, and how your changes are put on top
// of the defaults in theme.ts. To add a slider: add a line to LOOK_FIELDS (the path must exist in theme.ts).
import { isHexColor, type LookSettings } from '@shared/look'
import { theme as defaults, type Theme } from './theme'

export type LookField =
  | { path: string; label: string; kind: 'color'; help?: string }
  | { path: string; label: string; kind: 'range'; min: number; max: number; step: number; help?: string }

export interface LookGroup {
  title: string
  fields: LookField[]
}

export const LOOK_GROUPS: LookGroup[] = [
  {
    title: 'Colors',
    fields: [
      { path: 'ui.accent', label: 'Accent (buttons, highlights)', kind: 'color' },
      { path: 'galaxy.background', label: 'Space', kind: 'color' },
      { path: 'galaxy.coreColor', label: 'Galaxy core', kind: 'color' },
      { path: 'ui.panelColor', label: 'Panels', kind: 'color' }
    ]
  },
  {
    title: 'Stars and glow',
    fields: [
      { path: 'galaxy.starSize', label: 'Star size', kind: 'range', min: 3, max: 16, step: 0.5 },
      { path: 'galaxy.glowStrength', label: 'Glow', kind: 'range', min: 0, max: 2, step: 0.05 },
      { path: 'galaxy.twinkle', label: 'Twinkle', kind: 'range', min: 0, max: 0.5, step: 0.01 },
      { path: 'galaxy.linkOpacity', label: 'Link lines', kind: 'range', min: 0, max: 0.5, step: 0.01 },
      { path: 'galaxy.nebulaOpacity', label: 'Colored haze', kind: 'range', min: 0, max: 0.3, step: 0.01 },
      { path: 'galaxy.dustPerNote', label: 'Dust per note', kind: 'range', min: 0, max: 40, step: 1, help: 'Tiny decorative stars' },
      { path: 'galaxy.backgroundStars', label: 'Far-away stars', kind: 'range', min: 0, max: 15000, step: 500 }
    ]
  },
  {
    title: 'Shape',
    fields: [
      { path: 'galaxy.armTwist', label: 'Arm curl', kind: 'range', min: 0.3, max: 3, step: 0.05 },
      { path: 'galaxy.armWidth', label: 'Arm width', kind: 'range', min: 1, max: 12, step: 0.5 },
      { path: 'galaxy.armSpacing', label: 'Arm length', kind: 'range', min: 2, max: 10, step: 0.5 },
      { path: 'galaxy.thickness', label: 'Thickness', kind: 'range', min: 0.5, max: 8, step: 0.25 }
    ]
  },
  {
    title: 'Motion',
    fields: [
      { path: 'galaxy.rotationSpeed', label: 'Rotation speed', kind: 'range', min: 0, max: 0.06, step: 0.002 },
      { path: 'animation.flyDuration', label: 'Camera flight (seconds)', kind: 'range', min: 0.3, max: 3, step: 0.1 },
      { path: 'animation.birthDuration', label: 'Star birth (seconds)', kind: 'range', min: 0.8, max: 6, step: 0.1 }
    ]
  },
  {
    title: 'Panels',
    fields: [
      { path: 'ui.panelOpacity', label: 'Panel solidness', kind: 'range', min: 0.2, max: 1, step: 0.05, help: 'Lower = more see-through' },
      { path: 'ui.panelBlur', label: 'Panel blur', kind: 'range', min: 0, max: 40, step: 1 },
      { path: 'ui.radius', label: 'Corner roundness', kind: 'range', min: 0, max: 24, step: 1 },
      { path: 'ui.fontSize', label: 'Text size', kind: 'range', min: 12, max: 18, step: 1 }
    ]
  }
]

/** Ready-made styles. Choosing one replaces your slider/color changes (your subject colors stay). */
export const PRESETS: Array<{ name: string; description: string; values: LookSettings['values'] }> = [
  { name: 'Milky Way', description: 'The default', values: {} },
  {
    name: 'Nebula',
    description: 'Pink and violet, extra glow',
    values: { 'ui.accent': '#ffb3e6', 'galaxy.coreColor': '#ffc2f0', 'galaxy.background': '#07020c', 'galaxy.nebulaOpacity': 0.2, 'galaxy.glowStrength': 1.4, 'ui.panelColor': '#1a0c22' }
  },
  {
    name: 'Deep ocean',
    description: 'Cool blues and cyan',
    values: { 'ui.accent': '#7fe3ff', 'galaxy.coreColor': '#a8f0ff', 'galaxy.background': '#010812', 'galaxy.nebulaOpacity': 0.14, 'ui.panelColor': '#061624' }
  },
  {
    name: 'Minimal',
    description: 'Calm and clean: little glow, no haze',
    values: { 'galaxy.glowStrength': 0.35, 'galaxy.twinkle': 0, 'galaxy.nebulaOpacity': 0, 'galaxy.dustPerNote': 3, 'galaxy.backgroundStars': 1500, 'galaxy.linkOpacity': 0.2, 'galaxy.rotationSpeed': 0.004 }
  }
]

export const ALL_FIELDS = LOOK_GROUPS.flatMap((g) => g.fields)

/** The default value at a path, e.g. "galaxy.glowStrength" -> 1. */
export function defaultValue(path: string): number | string | undefined {
  const [section, key] = path.split('.') as [keyof Theme, string]
  return (defaults[section] as Record<string, unknown> | undefined)?.[key] as number | string | undefined
}

/** The theme with your changes on top of the defaults. Unknown or wrong-typed values are ignored. */
export function buildTheme(look: LookSettings): Theme {
  const t: Theme = structuredClone(defaults)
  for (const field of ALL_FIELDS) {
    const v = look.values[field.path]
    if (v === undefined) continue
    const ok = field.kind === 'color' ? isHexColor(v) : typeof v === 'number' && v >= field.min && v <= field.max
    if (!ok) continue
    const [section, key] = field.path.split('.') as [keyof Theme, string]
    ;(t[section] as Record<string, unknown>)[key] = v
  }
  t.galaxy.subjectColors = { ...t.galaxy.subjectColors, ...look.subjectColors }
  return t
}
