// Colored haze clouds drifting along the spiral arms.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { scatterNearArm, type GalaxyLayout, type LayoutParams } from '../layout'
import { hashString, seededRandom } from '../random'
import { nebulaTexture } from '../textures'
import type { Layer } from './Layer'

export class Nebula implements Layer {
  readonly object = new THREE.Group()
  private textures = [nebulaTexture(1), nebulaTexture(2), nebulaTexture(3)]
  private materials: THREE.SpriteMaterial[] = []

  constructor(layout: GalaxyLayout, colors: Map<string, string>, theme: Theme, params: LayoutParams) {
    const arms = layout.arms.length
      ? layout.arms
      : [{ subject: '', angle: 0.4, length: params.coreRadius * 5, count: 0 }]
    const outer = Math.max(layout.radius, params.coreRadius * 5)

    for (const arm of arms) {
      const rand = seededRandom(hashString(arm.subject) ^ 99) // same clouds for a subject every time
      const clouds = 2 + Math.min(6, Math.floor(Math.sqrt(arm.count)))
      for (let k = 0; k < clouds; k++) {
        const r = params.coreRadius * 1.5 + rand() * Math.max(arm.length, outer * 0.6)
        const [x, y, z] = scatterNearArm(arm.angle, r, rand, params, 1.5)
        const material = new THREE.SpriteMaterial({
          map: this.textures[k % this.textures.length],
          color: colors.get(arm.subject) ?? '#8fa6ff',
          transparent: true,
          opacity: theme.galaxy.nebulaOpacity * (0.6 + rand() * 0.8),
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
        material.rotation = rand() * Math.PI * 2
        this.materials.push(material)
        const sprite = new THREE.Sprite(material)
        sprite.position.set(x, y * 0.3, z)
        sprite.scale.setScalar(params.armWidth * (5 + rand() * 7) * (0.6 + r / outer))
        this.object.add(sprite)
      }
    }
  }

  dispose(): void {
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
  }
}
