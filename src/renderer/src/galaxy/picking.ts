// Finds the star closest to the mouse on screen. Fast enough for tens of thousands of stars.
import * as THREE from 'three'

const v = new THREE.Vector3()

/**
 * @param positions star positions inside `object` (x, y, z, ...)
 * @param mouse mouse position in pixels, relative to the canvas
 * @returns index of the nearest star within `radiusPx`, or -1
 */
export function pickStar(
  positions: Float32Array,
  object: THREE.Object3D,
  camera: THREE.Camera,
  mouse: { x: number; y: number },
  width: number,
  height: number,
  radiusPx: number
): number {
  const matrix = object.matrixWorld
  const maxDist2 = radiusPx * radiusPx
  let best = -1
  let bestScore = Infinity
  for (let i = 0, n = positions.length / 3; i < n; i++) {
    v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]).applyMatrix4(matrix).project(camera)
    if (v.z < -1 || v.z > 1) continue // behind the camera or too far
    const dx = (v.x * 0.5 + 0.5) * width - mouse.x
    const dy = (-v.y * 0.5 + 0.5) * height - mouse.y
    const d2 = dx * dx + dy * dy
    if (d2 > maxDist2) continue
    // Prefer the star nearest the mouse; when two overlap, prefer the closer one.
    const score = d2 + v.z * 40
    if (score < bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}

/** Screen position (pixels) of star `index`, or null when it is behind the camera. */
export function starScreenPosition(
  positions: Float32Array,
  index: number,
  object: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number
): { x: number; y: number } | null {
  v.set(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]).applyMatrix4(object.matrixWorld).project(camera)
  if (v.z < -1 || v.z > 1) return null
  return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height }
}
