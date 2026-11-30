// ─────────────────────────────────────────────────────────────────────────────
//  THE THEME FILE: every color, font, glow and speed in the app lives here.
//  Change a value, save, and the app updates. Colors are CSS colors ('#rrggbb').
// ─────────────────────────────────────────────────────────────────────────────

export const theme = {
  /** The flat UI: panels, text, buttons. */
  ui: {
    fontFamily: "'Inter Variable', 'Inter', system-ui, sans-serif",
    fontSize: 14, // px
    text: '#e8ecff',
    textDim: 'rgba(232, 236, 255, 0.58)',
    accent: '#a9bcff',
    chartColor: '#6f8dff', // bars in the usage charts (checked for contrast on the dark panels)
    good: '#8affc8', // right answers, gains
    bad: '#ff9b9b', // wrong answers, losses, errors
    warning: '#ffd27a', // "are you sure?" messages
    /** Glass panels: a see-through color plus a blur of what is behind it. */
    panelColor: '#0c1022',
    panelOpacity: 0.55, // 0 = fully see-through, 1 = solid
    panelBorder: 'rgba(170, 190, 255, 0.14)',
    panelBlur: 18, // px
    radius: 14, // px, how round the panel corners are
    noteWidth: 460, // px, width of the note side panel
    chatWidth: 430 // px, width of the AI chat panel
  },

  /** The 3D galaxy. */
  galaxy: {
    background: '#02030a', // deep space
    /** Subjects get these colors in order (alphabetical by folder). */
    subjectPalette: [
      '#7ab8ff', // blue
      '#ff8fbf', // pink
      '#8affc8', // mint
      '#c9a2ff', // violet
      '#ffb36e', // orange
      '#6ee8ff', // cyan
      '#f3ff8a', // lime
      '#ff7a7a' // coral
    ],
    /** Fixed colors for specific subjects (they win over the palette). */
    subjectColors: {
      investments: '#ffd27a', // gold
      inbox: '#9aa3b8', // grey: notes waiting for the AI to file them
      general: '#dfe6ff' // pale white
    } as Record<string, string>,
    coreColor: '#ffd9a8', // warm glowing centre

    starSize: 8, // size of a note star
    glowStrength: 1, // 0 = no halo, 2 = very glowy
    twinkle: 0.18, // 0 = still, 0.5 = strong twinkle
    rotationSpeed: 0.012, // how fast the galaxy turns (radians per second)

    // Shape of the spiral arms
    coreRadius: 14, // empty-ish space around the centre
    armSpacing: 5, // distance between stars along an arm (bigger = longer arms)
    armTwist: 1.5, // how tightly the arms curl
    armWidth: 5, // how wide each arm is
    thickness: 2.5, // how flat the galaxy is (smaller = flatter)

    linkOpacity: 0.1, // faint lines between linked notes
    selectedLinkOpacity: 0.7, // lines of the note you clicked
    nebulaOpacity: 0.1, // colored haze
    dustPerNote: 12, // decorative tiny stars per note (galaxy grows as you add)
    minDust: 5000, // decorative stars even in an empty vault
    backgroundStars: 5000, // far-away stars around everything
    maxPixelRatio: 2 // lower to 1 if the galaxy feels slow on a big screen
  },

  /** Movement and timing. */
  animation: {
    flyDuration: 1.4, // seconds for the camera to fly to a star
    flyDistance: 26, // how close the camera stops to a star
    birthDuration: 3.2, // seconds a new star takes to fly from the core to its place
    birthStagger: 0.25, // seconds between births when many notes arrive at once
    hoverRadius: 14 // px, how close the mouse must be to a star to select it
  },

  /** "Calm mode": what changes when you turn it on. */
  calm: {
    rotationFactor: 0.2, // galaxy turns at 20% speed
    twinkle: 0,
    flyDuration: 0.5,
    birthDuration: 1.2
  }
}

export type Theme = typeof theme
