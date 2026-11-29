// Color helpers. Our star shader uses colors exactly as written ('#rrggbb' -> 0..1 numbers).
import * as THREE from 'three'

/** '#7ab8ff' -> [0.48, 0.72, 1.0] as written (sRGB), for the custom star shader. */
export function rgb(hex: string): [number, number, number] {
  const c = new THREE.Color()
  c.setStyle(hex, THREE.LinearSRGBColorSpace) // "linear" here means: keep the numbers unchanged
  return [c.r, c.g, c.b]
}

/** Mixes two colors; t = 0 gives a, t = 1 gives b. */
export function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
