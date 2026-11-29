// Soft glow and cloudy "nebula" images, painted once on a hidden canvas.
import * as THREE from 'three'
import { seededRandom } from './random'

function canvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** A round soft glow, bright in the middle (used for the galaxy core). */
export function glowTexture(): THREE.Texture {
  return canvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.15, 'rgba(255,255,255,0.55)')
    g.addColorStop(0.45, 'rgba(255,255,255,0.12)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  })
}

/** A cloudy blob made of many overlapping soft circles. */
export function nebulaTexture(seed: number): THREE.Texture {
  const rand = seededRandom(seed)
  return canvasTexture(256, (ctx, s) => {
    for (let i = 0; i < 40; i++) {
      const angle = rand() * Math.PI * 2
      const dist = Math.pow(rand(), 0.7) * s * 0.28
      const x = s / 2 + Math.cos(angle) * dist
      const y = s / 2 + Math.sin(angle) * dist
      const r = s * (0.08 + rand() * 0.18)
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(255,255,255,${0.05 + rand() * 0.08})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, s, s)
    }
  })
}
