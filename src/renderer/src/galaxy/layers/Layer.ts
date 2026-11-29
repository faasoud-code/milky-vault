// Every visual part of the galaxy (stars, links, dust, ...) is a "layer" with this shape.
import type * as THREE from 'three'

export interface Layer {
  /** The 3D thing to add to the scene. */
  object: THREE.Object3D
  /** Called every frame. `time` and `dt` are in seconds. */
  update?(time: number, dt: number): void
  /** Frees GPU memory when the layer is replaced. */
  dispose(): void
}
