// Faint glowing lines between notes that link to each other.
// The lines of the note you have open are drawn brighter on top.
import * as THREE from 'three'
import type { NoteMeta } from '@shared/types'
import type { Theme } from '../../theme/theme'
import type { GalaxyLayout } from '../layout'
import type { Layer } from './Layer'

export class Links implements Layer {
  readonly object = new THREE.Group()
  private all: THREE.LineSegments
  private highlight: THREE.LineSegments
  private pairs: Array<[number, number]> = []

  constructor(
    notes: NoteMeta[],
    private layout: GalaxyLayout,
    private colors: Map<string, string>,
    private theme: Theme
  ) {
    const seen = new Set<string>()
    for (const n of notes) {
      const a = layout.indexById.get(n.id)
      if (a === undefined) continue
      for (const target of n.links) {
        const b = layout.indexById.get(target)
        if (b === undefined || a === b) continue
        const key = a < b ? `${a}-${b}` : `${b}-${a}`
        if (seen.has(key)) continue
        seen.add(key)
        this.pairs.push([a, b])
      }
    }
    this.all = this.makeLines(this.pairs, theme.galaxy.linkOpacity)
    this.highlight = this.makeLines([], theme.galaxy.selectedLinkOpacity)
    this.object.add(this.all, this.highlight)
  }

  private makeLines(pairs: Array<[number, number]>, opacity: number): THREE.LineSegments {
    const positions = new Float32Array(pairs.length * 6)
    const colors = new Float32Array(pairs.length * 6)
    const c = new THREE.Color()
    pairs.forEach(([a, b], i) => {
      for (const [k, idx] of [a, b].entries()) {
        const s = this.layout.stars[idx]
        positions.set([s.x, s.y, s.z], i * 6 + k * 3)
        c.set(this.colors.get(s.subject) ?? '#ffffff')
        colors.set([c.r, c.g, c.b], i * 6 + k * 3)
      }
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    const lines = new THREE.LineSegments(geometry, material)
    lines.frustumCulled = false
    return lines
  }

  /** Brightens the links of one star (index), or none with -1. */
  setSelected(index: number): void {
    const selected = index < 0 ? [] : this.pairs.filter(([a, b]) => a === index || b === index)
    this.object.remove(this.highlight)
    this.disposeLines(this.highlight)
    this.highlight = this.makeLines(selected, this.theme.galaxy.selectedLinkOpacity)
    this.object.add(this.highlight)
  }

  private disposeLines(l: THREE.LineSegments): void {
    l.geometry.dispose()
    ;(l.material as THREE.Material).dispose()
  }

  dispose(): void {
    this.disposeLines(this.all)
    this.disposeLines(this.highlight)
  }
}
