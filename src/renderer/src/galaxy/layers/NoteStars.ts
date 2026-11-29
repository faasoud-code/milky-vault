// The stars you can hover and click: one per note.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { rgb } from '../color'
import type { GalaxyLayout } from '../layout'
import { hashString } from '../random'
import { createPointGeometry, createStarMaterial } from '../shaders'
import type { Layer } from './Layer'

export class NoteStars implements Layer {
  readonly object: THREE.Points
  /** Star positions inside the galaxy (x, y, z, x, y, z, ...), used for mouse picking. */
  readonly positions: Float32Array
  private material: THREE.ShaderMaterial

  constructor(layout: GalaxyLayout, colors: Map<string, string>, theme: Theme) {
    const count = layout.stars.length
    this.positions = new Float32Array(count * 3)
    const colorArr = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    layout.stars.forEach((s, i) => {
      this.positions.set([s.x, s.y, s.z], i * 3)
      colorArr.set(rgb(colors.get(s.subject) ?? '#ffffff'), i * 3)
      sizes[i] = s.size
      phases[i] = (hashString(s.id) % 1000) / 1000
    })
    this.material = createStarMaterial({
      glow: theme.galaxy.glowStrength,
      opacity: 1,
      twinkle: theme.galaxy.twinkle,
      minSize: 4 // note stars never shrink to nothing, so you can always click them
    })
    const geometry = createPointGeometry({ positions: this.positions, colors: colorArr, sizes, phases })
    this.object = new THREE.Points(geometry, this.material)
    this.object.frustumCulled = false
  }

  get uniforms(): Record<string, THREE.IUniform> {
    return this.material.uniforms
  }

  setHover(index: number): void {
    this.material.uniforms.uHover.value = index
  }

  setSelected(index: number): void {
    this.material.uniforms.uSelected.value = index
  }

  /** Lights up these stars (e.g. search results); all others go back to normal. */
  setMarked(indices: number[]): void {
    const attr = this.object.geometry.getAttribute('aMark') as THREE.BufferAttribute
    ;(attr.array as Float32Array).fill(0)
    for (const i of indices) attr.setX(i, 1)
    attr.needsUpdate = true
  }

  /** Makes star `index` flash as if it was just born (used in phase 2). */
  setBorn(index: number, time: number): void {
    const attr = this.object.geometry.getAttribute('aBorn') as THREE.BufferAttribute
    attr.setX(index, time)
    attr.needsUpdate = true
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time
  }

  dispose(): void {
    this.object.geometry.dispose()
    this.material.dispose()
  }
}
