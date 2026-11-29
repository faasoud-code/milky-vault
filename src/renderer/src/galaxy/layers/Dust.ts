// Decorative tiny stars along the arms and around the core. They are not notes, but they
// make the galaxy look full. More notes = more dust, so the galaxy grows brighter.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { mix, rgb } from '../color'
import { scatterNearArm, type GalaxyLayout, type LayoutParams } from '../layout'
import { gaussian, seededRandom } from '../random'
import { createPointGeometry, createStarMaterial } from '../shaders'
import type { Layer } from './Layer'

export class Dust implements Layer {
  readonly object: THREE.Points
  private material: THREE.ShaderMaterial

  constructor(layout: GalaxyLayout, colors: Map<string, string>, theme: Theme, params: LayoutParams) {
    const g = theme.galaxy
    const rand = seededRandom(7)
    const white: [number, number, number] = [1, 1, 1]
    const core = rgb(g.coreColor)

    // A galaxy needs at least two arms to look balanced: add pale "ghost" arms while there are few subjects.
    const ghost: [number, number, number] = [0.75, 0.8, 1]
    const arms = layout.arms.map((a) => ({ angle: a.angle, count: a.count, color: rgb(colors.get(a.subject) ?? '#ffffff') }))
    if (arms.length === 0) arms.push({ angle: 0.4, count: 0, color: ghost })
    if (arms.length === 1) arms.push({ angle: arms[0].angle + Math.PI, count: 0, color: ghost })
    const noteCount = layout.stars.length
    const total = Math.max(g.minDust, noteCount * g.dustPerNote)
    const coreCount = Math.floor(total * 0.25)
    const armTotal = total - coreCount
    const outer = Math.max(layout.radius * 1.15, params.coreRadius * 6)

    const positions = new Float32Array(total * 3)
    const colorArr = new Float32Array(total * 3)
    const sizes = new Float32Array(total)
    const phases = new Float32Array(total)
    let i = 0

    // Core bulge: a warm, dense, slightly flattened ball.
    for (let k = 0; k < coreCount; k++, i++) {
      const r = Math.abs(gaussian(rand)) * params.coreRadius * 1.1
      const a = rand() * Math.PI * 2
      const y = gaussian(rand) * params.coreRadius * 0.35
      positions.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3)
      colorArr.set(mix(core, white, rand() * 0.5), i * 3)
      sizes[i] = 1 + rand() * 2.2
      phases[i] = rand()
    }

    // Arm dust: spread between arms by note count (with a minimum so small arms still glow).
    const weights = arms.map((a) => a.count + 3)
    const weightSum = weights.reduce((s, w) => s + w, 0)
    arms.forEach((arm, ai) => {
      const n = ai === arms.length - 1 ? total - i : Math.floor((armTotal * weights[ai]) / weightSum)
      for (let k = 0; k < n; k++, i++) {
        const r = params.coreRadius * 0.6 + Math.pow(rand(), 0.8) * outer
        const [x, y, z] = scatterNearArm(arm.angle, r, rand, params, 1.5)
        positions.set([x, y, z], i * 3)
        // Near the core dust is warm, further out it takes the arm's color.
        const towardArm = Math.min(1, r / (params.coreRadius * 4))
        colorArr.set(mix(mix(core, arm.color, towardArm), white, rand() * 0.35), i * 3)
        sizes[i] = 0.6 + rand() * 1.4
        phases[i] = rand()
      }
    })

    this.material = createStarMaterial({ glow: g.glowStrength * 0.5, opacity: 0.5, twinkle: g.twinkle * 0.6, minSize: 1 })
    const geometry = createPointGeometry({ positions, colors: colorArr, sizes, phases })
    this.object = new THREE.Points(geometry, this.material)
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
