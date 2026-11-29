// Smoothly flies the camera from where it is to a new spot, looking at a new target.
import * as THREE from 'three'

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export class CameraFlight {
  private fromPos = new THREE.Vector3()
  private toPos = new THREE.Vector3()
  private fromTarget = new THREE.Vector3()
  private toTarget = new THREE.Vector3()
  private elapsed = 0
  private duration = 0
  active = false

  start(camera: THREE.Camera, target: THREE.Vector3, toPos: THREE.Vector3, toTarget: THREE.Vector3, duration: number): void {
    this.fromPos.copy(camera.position)
    this.fromTarget.copy(target)
    this.toPos.copy(toPos)
    this.toTarget.copy(toTarget)
    this.elapsed = 0
    this.duration = Math.max(duration, 0.001)
    this.active = true
  }

  /** Moves camera and target one step. Returns true while still flying. */
  update(dt: number, camera: THREE.Camera, target: THREE.Vector3): boolean {
    if (!this.active) return false
    this.elapsed += dt
    const t = ease(Math.min(1, this.elapsed / this.duration))
    camera.position.lerpVectors(this.fromPos, this.toPos, t)
    target.lerpVectors(this.fromTarget, this.toTarget, t)
    if (t >= 1) this.active = false
    return this.active
  }
}
