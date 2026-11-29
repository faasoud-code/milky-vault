// The soft glowing centre of the galaxy. It gets bigger and brighter as you add notes.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { glowTexture } from '../textures'
import type { Layer } from './Layer'

export class Core implements Layer {
  readonly object = new THREE.Group()
  private sprites: THREE.Sprite[] = []
  private texture = glowTexture()
  private baseScale: number

  constructor(noteCount: number, theme: Theme) {
    const growth = 1 + Math.log2(1 + noteCount) * 0.12
    this.baseScale = theme.galaxy.coreRadius * 5 * growth
    const brightness = Math.min(1, 0.45 + Math.log2(1 + noteCount) * 0.05) * theme.galaxy.glowStrength
    // Three glows on top of each other: a tight hot centre, a halo, and a wide faint haze.
    const layers: Array<[number, number]> = [
      [0.35, 0.9],
      [1, 0.45],
      [2.6, 0.12]
    ]
    for (const [scale, opacity] of layers) {
      const material = new THREE.SpriteMaterial({
        map: this.texture,
        color: theme.galaxy.coreColor,
        transparent: true,
        opacity: Math.min(1, opacity * brightness),
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
      const sprite = new THREE.Sprite(material)
      sprite.scale.setScalar(this.baseScale * scale)
      sprite.userData.scale = scale
      this.sprites.push(sprite)
      this.object.add(sprite)
    }
  }

  /** A very slow "breathing" pulse. */
  update(time: number): void {
    const pulse = 1 + Math.sin(time * 0.5) * 0.03
    for (const s of this.sprites) s.scale.setScalar(this.baseScale * s.userData.scale * pulse)
  }

  dispose(): void {
    for (const s of this.sprites) s.material.dispose()
    this.texture.dispose()
  }
}
