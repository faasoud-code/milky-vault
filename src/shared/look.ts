// Your changes to the look (colors, glow, speeds), made in Settings → Look.
// Only the CHANGES are saved (in look.json in the app's data folder); everything else comes from
// the defaults in src/renderer/src/theme/theme.ts. Delete look.json to go back to the defaults.

export interface LookSettings {
  /** Theme values by path, e.g. { "galaxy.glowStrength": 1.4, "ui.accent": "#ffb3e6" }. */
  values: Record<string, number | string>
  /** Your own color per subject, e.g. { "school/math": "#7ab8ff" }. */
  subjectColors: Record<string, string>
}

export const EMPTY_LOOK: LookSettings = { values: {}, subjectColors: {} }

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

/** Keeps only sensible entries (a hand-edited look.json can't break the app). */
export function sanitizeLook(raw: unknown): LookSettings {
  const r = (raw ?? {}) as Partial<LookSettings>
  const values: LookSettings['values'] = {}
  for (const [key, v] of Object.entries(r.values ?? {}).slice(0, 100)) {
    if (!/^(ui|galaxy|animation)\.[a-zA-Z]+$/.test(key)) continue
    if ((typeof v === 'number' && isFinite(v)) || isHexColor(v)) values[key] = v
  }
  const subjectColors: LookSettings['subjectColors'] = {}
  for (const [id, color] of Object.entries(r.subjectColors ?? {}).slice(0, 200)) {
    if (id.length <= 200 && isHexColor(color)) subjectColors[id] = color
  }
  return { values, subjectColors }
}
