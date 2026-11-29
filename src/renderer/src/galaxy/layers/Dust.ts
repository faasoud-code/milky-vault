// Decorative tiny stars. They are not notes, but they make the galaxy look full.
// Every note brings its own little cloud of dust along its arm, so the galaxy grows and
// brightens as you add notes, and adding one note never moves the dust of the others.
import * as THREE from 'three'
import type { Theme } from '../../theme/theme'
import { mix, rgb, type RGB } from '../color'
import { scatterNearArm, type GalaxyLayout, type LayoutParams } from '../layout'
import { gaussian, hashString, seededRandom } from '../random'
import { createPointGeometry, createStarMaterial } from '../shaders'
import type { Layer } from './Layer'

const WHITE: RGB = [1, 1, 1]
const GHOST: RGB = [0.75, 0.8, 1]

export class Dust implements Layer {
  readonly object: THREE.Points
  private material: THREE.ShaderMaterial

  constructor(layout: GalaxyLayout, colors: Map<string, string>, theme: Theme, params: LayoutParams) {
    const g = theme.galaxy
    const core = rgb(g.coreColor)
    const noteCount = layout.stars.length

    // How many of each kind. The "ghost" arms fade out as real notes bring their own dust.
    const coreCount = Math.floor(g.minDust * 0.3) + noteCount * 2
    const ghostCount = Math.max(Math.floor(g.minDust * 0.25), g.minDust - noteCount * g.dustPerNote)
    const total = coreCount + ghostCount + noteCount * g.dustPerNote

    const positions = new Float32Array(total * 3)
    const colorArr = new Float32Array(total * 3)
    const sizes = new Float32Array(total)
    const phases = new Float32Array(total)
    let i = 0
    const put = (p: [number, number, number], c: RGB, size: number, phase: number) => {
      positions.set(p, i * 3)
      colorArr.set(c, i * 3)
      sizes[i] = size
      phases[i] = phase
      i++
    }

    // 1. Core bulge: a warm, dense, slightly flattened ball.
    const coreRand = seededRandom(7)
    for (let k = 0; k < coreCount; k++) {
      const r = Math.abs(gaussian(coreRand)) * params.coreRadius * 1.1
      const a = coreRand() * Math.PI * 2
      const y = gaussian(coreRand) * params.coreRadius * 0.35
      put([Math.cos(a) * r, y, Math.sin(a) * r], mix(core, WHITE, coreRand() * 0.5), 1 + coreRand() * 2.2, coreRand())
    }

    // 2. Two pale ghost arms, so even an empty vault looks like a galaxy.
    const ghostRand = seededRandom(11)
    const ghostOuter = params.coreRadius * 7
    for (let k = 0; k < ghostCount; k++) {
      const angle = k % 2 === 0 ? 0.4 : 0.4 + Math.PI
      const r = params.coreRadius * 0.6 + Math.pow(ghostRand(), 0.8) * ghostOuter
      const towardArm = Math.min(1, r / (params.coreRadius * 4))
      put(
        scatterNearArm(angle, r, ghostRand, params, 1.5),
        mix(mix(core, GHOST, towardArm), WHITE, ghostRand() * 0.35),
        0.6 + ghostRand() * 1.4,
        ghostRand()
      )
    }

    // 3. Each note's own dust, scattered around it along its arm.
    const armAngle = new Map(layout.arms.map((a) => [a.subject, a.angle]))
    for (const star of layout.stars) {
      const rand = seededRandom(hashString(star.id) ^ 0x9e3779b9)
      const angle = armAngle.get(star.subject) ?? 0
      const color = rgb(colors.get(star.subject) ?? '#ffffff')
      const starR = Math.hypot(star.x, star.z)
      for (let k = 0; k < g.dustPerNote; k++) {
        const r = Math.max(params.coreRadius * 0.6, starR + gaussian(rand) * params.armSpacing * 3)
        const towardArm = Math.min(1, r / (params.coreRadius * 4))
        put(
          scatterNearArm(angle, r, rand, params, 1.6),
          mix(mix(core, color, towardArm), WHITE, rand() * 0.35),
          0.6 + rand() * 1.4,
          rand()
        )
      }
    }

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
