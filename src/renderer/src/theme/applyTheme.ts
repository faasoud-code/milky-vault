// Copies the UI part of the theme into CSS variables (--text, --accent, ...),
// so the stylesheets can use them. You should not need to change this file.
import type { Theme } from './theme'

export function applyTheme(t: Theme): void {
  const vars: Record<string, string> = {
    '--font-ui': t.ui.fontFamily,
    '--font-size': `${t.ui.fontSize}px`,
    '--text': t.ui.text,
    '--text-dim': t.ui.textDim,
    '--accent': t.ui.accent,
    '--chart': t.ui.chartColor,
    '--good': t.ui.good,
    '--bad': t.ui.bad,
    '--warning': t.ui.warning,
    '--panel-bg': withOpacity(t.ui.panelColor, t.ui.panelOpacity),
    '--panel-border': t.ui.panelBorder,
    '--panel-blur': `${t.ui.panelBlur}px`,
    '--radius': `${t.ui.radius}px`,
    '--note-width': `${t.ui.noteWidth}px`,
    '--chat-width': `${t.ui.chatWidth}px`,
    '--space': t.galaxy.background
  }
  const root = document.documentElement
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
}

/** "#0c1022" + 0.55 -> "rgba(12, 16, 34, 0.55)" */
export function withOpacity(hex: string, opacity: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${opacity})`
}

/**
 * Gives every subject a color: its fixed color from the theme if it has one
 * (e.g. "investments", or anything inside it), otherwise the next palette color.
 */
export function subjectColors(t: Theme, subjectIds: string[]): Map<string, string> {
  const colors = new Map<string, string>()
  const palette = t.galaxy.subjectPalette
  let next = 0
  for (const id of subjectIds) {
    const fixed = t.galaxy.subjectColors[id] ?? t.galaxy.subjectColors[id.split('/')[0]]
    colors.set(id, fixed ?? palette[next++ % palette.length])
  }
  return colors
}
