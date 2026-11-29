// Far-away stars all around, like the sky behind the galaxy. They don't rotate with it.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { seededRandom } from '../random'
import { createPointGeometry, createStarMaterial } from '../shaders'
import type { Layer } from './Layer'

const TINTS: Array<[number, number, number]> = [
  [1, 1, 1],
  [0.75, 0.85, 1],
  [1, 0.9, 0.75],
  [0.85, 0.8, 1]
]

export class BackgroundStars implements Layer {
  readonly object: THREE.Points
  private material: THREE.ShaderMaterial

  constructor(theme: Theme) {
    const count = theme.galaxy.backgroundStars
    const rand = seededRandom(3)
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      // A random point on a big sphere.
      const u = rand() * 2 - 1
      const a = rand() * Math.PI * 2
      const r = 2600 + rand() * 900
      const s = Math.sqrt(1 - u * u)
      positions.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3)
      colors.set(TINTS[Math.floor(rand() * TINTS.length)], i * 3)
      sizes[i] = 10 + Math.pow(rand(), 6) * 40 // mostly tiny, a few bright ones
      phases[i] = rand()
    }
    this.material = createStarMaterial({ glow: 0.6, opacity: 0.8, twinkle: theme.galaxy.twinkle, minSize: 1 })
    this.object = new THREE.Points(createPointGeometry({ positions, colors, sizes, phases }), this.material)
    this.object.frustumCulled = false
  }

  get uniforms(): Record<string, THREE.IUniform> {
    return this.material.uniforms
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time
  }

  dispose(): void {
    this.object.geometry.dispose()
    this.material.dispose()
  }
}
