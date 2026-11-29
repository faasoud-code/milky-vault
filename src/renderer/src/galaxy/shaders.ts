// GPU code (GLSL) that draws each star as a soft glowing dot.
// One shader is shared by note stars, dust and background stars.
import * as THREE from 'three'

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uTwinkle;
  uniform float uMinSize;
  uniform float uHover;     // index of the star under the mouse, or -1
  uniform float uSelected;  // index of the open note's star, or -1
  uniform float uBirthDuration; // seconds a new star takes to travel from the core to its place
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;   // 0..1, makes each star twinkle at its own rhythm
  attribute float aIndex;
  attribute float aBorn;    // time (uTime seconds) the star was born, or -1000
  attribute float aMark;    // 1 = lit up (e.g. a search result), 0 = normal
  varying vec3 vColor;
  varying float vBright;
  varying float vFlash;

  void main() {
    float age = uTime - aBorn;
    vColor = aColor;
    vBright = 0.0;
    vFlash = 0.0;
    if (age < 0.0) {
      // Waiting to be born (when many notes arrive at once they appear one after another).
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    // Star birth: a flash at the galaxy core, then the star drifts out to its place in its arm.
    vec3 pos = position;
    float flash = 0.0;
    if (age < uBirthDuration) {
      float t = age / uBirthDuration;
      float travel = smoothstep(0.12, 1.0, t);
      pos = mix(vec3(0.0), position, travel);
      pos.y += sin(travel * 3.14159) * length(position.xz) * 0.12; // a gentle arc
      flash = exp(-age * 2.2) + 0.35 * (1.0 - t);
    }

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float twinkle = 1.0 + uTwinkle * sin(uTime * (0.6 + aPhase * 1.8) + aPhase * 40.0);
    float focus = (abs(aIndex - uHover) < 0.5 || abs(aIndex - uSelected) < 0.5) ? 1.9 : 1.0;
    focus = max(focus, 1.0 + aMark * (0.7 + 0.25 * sin(uTime * 3.0 + aPhase * 6.28))); // search results pulse

    float size = aSize * uSizeScale * focus * twinkle * (1.0 + flash * 5.0);
    gl_PointSize = max(uMinSize, size * uPixelRatio * (300.0 / -mv.z));
    gl_Position = projectionMatrix * mv;
    vBright = twinkle * (focus > 1.0 ? 1.4 : 1.0);
    vFlash = min(flash, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform float uGlow;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vBright;
  varying float vFlash;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 16.0);
    float halo = exp(-d * d * 4.0) * 0.6 * uGlow;
    float alpha = (core + halo) * (1.0 - d) * vBright * uOpacity + vFlash * (1.0 - d);
    vec3 color = mix(vColor, vec3(1.0), min(1.0, core * 0.7 + vFlash));
    gl_FragColor = vec4(color, alpha);
  }
`

export interface StarMaterialOptions {
  glow: number
  opacity: number
  twinkle: number
  sizeScale?: number
  minSize?: number
}

export function createStarMaterial(o: StarMaterialOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSizeScale: { value: o.sizeScale ?? 1 },
      uTwinkle: { value: o.twinkle },
      uMinSize: { value: o.minSize ?? 1 },
      uHover: { value: -1 },
      uSelected: { value: -1 },
      uBirthDuration: { value: 3 },
      uGlow: { value: o.glow },
      uOpacity: { value: o.opacity }
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
}

export interface PointArrays {
  positions: Float32Array
  colors: Float32Array
  sizes: Float32Array
  phases: Float32Array
  born?: Float32Array
}

/** Builds a geometry for any set of points using the shared star shader's attributes. */
export function createPointGeometry(a: PointArrays): THREE.BufferGeometry {
  const count = a.sizes.length
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(a.positions, 3))
  geometry.setAttribute('aColor', new THREE.BufferAttribute(a.colors, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(a.sizes, 1))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(a.phases, 1))
  const index = new Float32Array(count)
  for (let i = 0; i < count; i++) index[i] = i
  geometry.setAttribute('aIndex', new THREE.BufferAttribute(index, 1))
  geometry.setAttribute('aBorn', new THREE.BufferAttribute(a.born ?? new Float32Array(count).fill(-1000), 1))
  geometry.setAttribute('aMark', new THREE.BufferAttribute(new Float32Array(count), 1))
  return geometry
}
