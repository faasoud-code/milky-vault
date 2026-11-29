// Where every star goes. Each subject is one spiral arm; inside an arm, older notes sit
// near the core and newer notes further out, so the galaxy grows outward as you add notes.
// Pure math, no drawing, so it is easy to test and change.
import type { NoteMeta, SubjectInfo } from '@shared/types'
import { gaussian, hashString, seededRandom } from './random'

export interface LayoutParams {
  coreRadius: number
  armSpacing: number
  armTwist: number
  armWidth: number
  thickness: number
  starSize: number
}

export interface PlacedStar {
  id: string
  subject: string
  x: number
  y: number
  z: number
  size: number
}

export interface Arm {
  subject: string
  /** Direction the arm leaves the core, in radians. */
  angle: number
  /** Distance from the centre to the arm's last star. */
  length: number
  count: number
}

export interface GalaxyLayout {
  stars: PlacedStar[]
  arms: Arm[]
  /** Distance from the centre to the furthest star. */
  radius: number
  indexById: Map<string, number>
}

/** Distance from the centre of the n-th star (0 = oldest) in an arm. Starts just outside the core glow. */
export function radiusForIndex(n: number, p: LayoutParams): number {
  return p.coreRadius * 1.6 + p.armSpacing * Math.pow(n + 1, 0.6)
}

/** The centre line of an arm at distance r: a logarithmic spiral. Returns [x, z] and the curl angle. */
export function spiralAt(armAngle: number, r: number, p: LayoutParams): { x: number; z: number; theta: number } {
  const theta = armAngle + Math.log(Math.max(r, 1) / p.coreRadius + 1) * p.armTwist
  return { x: Math.cos(theta) * r, z: Math.sin(theta) * r, theta }
}

/** Places a point near an arm at distance r. `spread` widens it (used for dust). */
export function scatterNearArm(
  armAngle: number,
  r: number,
  rand: () => number,
  p: LayoutParams,
  spread = 1
): [number, number, number] {
  const { theta } = spiralAt(armAngle, r, p)
  const width = p.armWidth * spread * (0.6 + 0.8 * Math.min(1, r / 120))
  const across = gaussian(rand) * width
  const along = gaussian(rand) * width * 0.6
  const rr = r + along
  // Move sideways (across the arm) by turning a little.
  const t = theta + across / Math.max(rr, 1)
  const flat = 1 - 0.6 * Math.min(1, r / 300) // thinner towards the edge
  const y = gaussian(rand) * p.thickness * spread * flat
  return [Math.cos(t) * rr, y, Math.sin(t) * rr]
}

export function layoutGalaxy(notes: NoteMeta[], subjects: SubjectInfo[], p: LayoutParams): GalaxyLayout {
  const order = subjects.map((s) => s.id)
  const armCount = Math.max(order.length, 1)
  const armAngle = new Map(order.map((id, i) => [id, (i / armCount) * Math.PI * 2 + 0.4]))

  // Group notes by subject, oldest first.
  const bySubject = new Map<string, NoteMeta[]>()
  for (const n of notes) {
    const list = bySubject.get(n.subject) ?? []
    list.push(n)
    bySubject.set(n.subject, list)
  }

  const stars: PlacedStar[] = []
  const arms: Arm[] = []
  let radius = p.coreRadius

  for (const subject of order) {
    const list = (bySubject.get(subject) ?? []).sort((a, b) => a.created - b.created || a.id.localeCompare(b.id))
    const angle = armAngle.get(subject) ?? 0
    let length = p.coreRadius
    list.forEach((note, n) => {
      const rand = seededRandom(hashString(note.id))
      const r = radiusForIndex(n, p)
      const [x, y, z] = scatterNearArm(angle, r, rand, p)
      // Bigger notes and notes with more links shine a little bigger.
      const size =
        p.starSize *
        (0.75 + rand() * 0.5) *
        (1 + Math.min(note.links.length, 8) * 0.05) *
        (1 + Math.min(note.words / 3000, 0.4))
      stars.push({ id: note.id, subject, x, y, z, size })
      length = r
    })
    radius = Math.max(radius, length)
    arms.push({ subject, angle, length, count: list.length })
  }

  const indexById = new Map(stars.map((s, i) => [s.id, i]))
  return { stars, arms, radius, indexById }
}
