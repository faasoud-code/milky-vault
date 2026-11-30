// The 3D galaxy engine. It owns the camera, the mouse handling and the animation loop,
// and puts the layers (stars, links, dust, nebula, core, background) together.
// React talks to it only through the public methods below.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { NoteMeta, SubjectInfo } from '@shared/types'
import { subjectColors } from '../theme/applyTheme'
import type { Theme } from '../theme/theme'
import { CameraFlight } from './CameraFlight'
import { layoutGalaxy, type GalaxyLayout, type LayoutParams } from './layout'
import { BackgroundStars } from './layers/BackgroundStars'
import { Core } from './layers/Core'
import { Dust } from './layers/Dust'
import type { Layer } from './layers/Layer'
import { Links } from './layers/Links'
import { Nebula } from './layers/Nebula'
import { NoteStars } from './layers/NoteStars'
import { pickStar, starScreenPosition } from './picking'

export interface GalaxyCallbacks {
  /** The mouse moved onto a star (its note id) or off all stars (null). */
  onHoverChange(id: string | null): void
  /** Every frame while hovering: where the hovered star is on screen (for the label). */
  onHoverMove(pos: { x: number; y: number } | null): void
  /** A star was clicked. */
  onSelect(id: string): void
  /** Frames per second, reported twice a second. */
  onFps?(fps: number): void
}

export class GalaxyScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private galaxy = new THREE.Group() // everything that rotates
  private flight = new CameraFlight()

  private layers: Layer[] = []
  private stars: NoteStars | null = null
  private links: Links | null = null
  private background: BackgroundStars
  private layout: GalaxyLayout | null = null
  private colors = new Map<string, string>()

  private hovered = -1
  private selected = -1
  private calm = false
  private rightInset = 0
  private leftInset = 0
  private hasData = false
  /** Notes already in the galaxy (null before the first load), to spot new ones. */
  private knownIds: Set<string> | null = null
  /** Birth time (scene seconds) of stars that are still being born. */
  private bornAt = new Map<string, number>()
  /** Notes whose stars are lit up (search results). */
  private markedIds: string[] = []
  /** The notes last shown, so a theme change can rebuild the galaxy. */
  private lastData: { notes: NoteMeta[]; subjects: SubjectInfo[] } | null = null

  private mouse = { x: 0, y: 0, inside: false }
  private down = { x: 0, y: 0, active: false, moved: false }
  private width = 1
  private height = 1
  private time = 0
  private last = performance.now()
  private raf = 0
  private fps = { frames: 0, since: 0 }
  private resizeObserver: ResizeObserver

  constructor(
    private container: HTMLElement,
    private theme: Theme,
    private cb: GalaxyCallbacks
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    this.renderer.setClearColor(theme.galaxy.background)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, theme.galaxy.maxPixelRatio))
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.5, 12000)
    this.camera.position.set(0, 160, 300)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minDistance = 4
    this.controls.maxDistance = 2200
    this.controls.zoomSpeed = 0.8
    this.controls.rotateSpeed = 0.6

    this.background = new BackgroundStars(theme)
    this.scene.add(this.background.object, this.galaxy)

    const el = this.renderer.domElement
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerleave', this.onPointerLeave)
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('dblclick', this.onDoubleClick)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.raf = requestAnimationFrame(this.frame)
  }

  // ── Public methods (used by GalaxyView.tsx) ────────────────────────────────

  /**
   * Rebuilds the galaxy from the notes. Call again whenever notes change:
   * notes that were not there before are born with the star-birth animation.
   * The first call is the starting galaxy (no births), so only call it once the vault has loaded.
   */
  setData(notes: NoteMeta[], subjects: SubjectInfo[]): void {
    this.lastData = { notes, subjects }
    this.scheduleBirths(notes)
    const selectedId = this.selected >= 0 ? this.layout?.stars[this.selected]?.id : undefined
    for (const layer of this.layers) {
      this.galaxy.remove(layer.object)
      layer.dispose()
    }

    const params = this.layoutParams()
    this.colors = subjectColors(this.theme, subjects.map((s) => s.id))
    this.layout = layoutGalaxy(notes, subjects, params)
    this.stars = new NoteStars(this.layout, this.colors, this.theme)
    this.links = new Links(notes, this.layout, this.colors, this.theme)
    this.layers = [
      new Nebula(this.layout, this.colors, this.theme, params),
      new Dust(this.layout, this.colors, this.theme, params),
      new Core(notes.length, this.theme),
      this.links,
      this.stars
    ]
    for (const layer of this.layers) this.galaxy.add(layer.object)

    this.hovered = -1
    this.selected = selectedId ? (this.layout.indexById.get(selectedId) ?? -1) : -1
    this.stars.setSelected(this.selected)
    this.links.setSelected(this.selected)
    for (const [id, time] of this.bornAt) {
      const index = this.layout.indexById.get(id)
      if (index !== undefined) this.stars.setBorn(index, time)
    }
    this.setMarked(this.markedIds)
    this.applyCalm()

    // Frame the whole galaxy the first time real notes arrive.
    if (!this.hasData && notes.length > 0) {
      this.hasData = true
      this.resetView(true)
    }
  }

  /**
   * Switches to a new theme (Settings → Look) and rebuilds the galaxy with it.
   * The camera stays where it is, and no stars are "born" again.
   */
  setTheme(theme: Theme): void {
    this.theme = theme
    this.renderer.setClearColor(theme.galaxy.background)
    this.scene.remove(this.background.object)
    this.background.dispose()
    this.background = new BackgroundStars(theme)
    this.scene.add(this.background.object)
    if (this.lastData) this.setData(this.lastData.notes, this.lastData.subjects)
  }

  /** Color of a subject as used in the galaxy (for the legend). */
  colorOf(subjectId: string): string {
    return this.colors.get(subjectId) ?? '#ffffff'
  }

  /** Highlights a star and flies the camera to it. null = nothing selected. */
  select(id: string | null): void {
    const index = id && this.layout ? (this.layout.indexById.get(id) ?? -1) : -1
    this.selected = index
    this.stars?.setSelected(index)
    this.links?.setSelected(index)
    if (index >= 0) this.flyToStar(index)
  }

  /** Lights up the stars of these notes (used by search). Empty list = none. */
  setMarked(ids: string[]): void {
    this.markedIds = ids
    if (!this.stars || !this.layout) return
    const indices = ids.map((id) => this.layout!.indexById.get(id)).filter((i): i is number => i !== undefined)
    this.stars.setMarked(indices)
  }

  setCalm(calm: boolean): void {
    this.calm = calm
    this.applyCalm()
  }

  /** Space covered by side panels (chat on the left, note on the right), so the galaxy centres in what is left. */
  setInsets(left: number, right: number): void {
    this.leftInset = left
    this.rightInset = right
    this.applyViewOffset()
  }

  /** Flies back to the overview of the whole galaxy. */
  resetView(instant = false): void {
    const r = this.layout?.radius ?? 100
    const dist = Math.max(140, r * 1.7)
    const toPos = new THREE.Vector3(0, dist * 0.55, dist)
    const toTarget = new THREE.Vector3(0, 0, 0)
    if (instant) {
      this.camera.position.copy(toPos)
      this.controls.target.copy(toTarget)
      this.controls.update()
    } else {
      this.flight.start(this.camera, this.controls.target, toPos, toTarget, this.flyDuration())
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.resizeObserver.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerleave', this.onPointerLeave)
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('dblclick', this.onDoubleClick)
    this.controls.dispose()
    for (const layer of [...this.layers, this.background]) layer.dispose()
    this.renderer.dispose()
    el.remove()
  }

  // ── Inside the engine ───────────────────────────────────────────────────────

  private layoutParams(): LayoutParams {
    const g = this.theme.galaxy
    return {
      coreRadius: g.coreRadius,
      armSpacing: g.armSpacing,
      armTwist: g.armTwist,
      armWidth: g.armWidth,
      thickness: g.thickness,
      starSize: g.starSize
    }
  }

  /** Gives every new note a birth time; several new notes are born one after another. */
  private scheduleBirths(notes: NoteMeta[]): void {
    const duration = this.birthDuration()
    for (const [id, time] of this.bornAt) if (this.time - time > duration) this.bornAt.delete(id)
    if (this.knownIds) {
      const stagger = this.calm ? 0.08 : this.theme.animation.birthStagger
      let n = 0
      for (const note of notes) {
        if (this.knownIds.has(note.id)) continue
        this.bornAt.set(note.id, this.time + 0.15 + Math.min(n++, 40) * stagger)
      }
    }
    this.knownIds = new Set(notes.map((n) => n.id))
  }

  private birthDuration(): number {
    return this.calm ? this.theme.calm.birthDuration : this.theme.animation.birthDuration
  }

  private flyDuration(): number {
    return this.calm ? this.theme.calm.flyDuration : this.theme.animation.flyDuration
  }

  private applyCalm(): void {
    const twinkle = this.calm ? this.theme.calm.twinkle : this.theme.galaxy.twinkle
    const uniforms = [this.stars?.uniforms, this.background.uniforms]
    for (const u of uniforms) if (u) u.uTwinkle.value = twinkle
    if (this.stars) this.stars.uniforms.uBirthDuration.value = this.birthDuration()
    for (const layer of this.layers) {
      if (layer instanceof Dust) layer.uniforms.uTwinkle.value = twinkle * 0.6
    }
  }

  private flyToStar(index: number): void {
    if (!this.stars) return
    this.galaxy.updateMatrixWorld()
    const p = this.stars.positions
    const star = new THREE.Vector3(p[index * 3], p[index * 3 + 1], p[index * 3 + 2]).applyMatrix4(
      this.galaxy.matrixWorld
    )
    const direction = this.camera.position.clone().sub(star).normalize()
    const toPos = star.clone().addScaledVector(direction, this.theme.animation.flyDistance)
    this.flight.start(this.camera, this.controls.target, toPos, star, this.flyDuration())
  }

  private resize(): void {
    this.width = Math.max(1, this.container.clientWidth)
    this.height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(this.width, this.height)
    this.camera.aspect = this.width / this.height
    this.applyViewOffset()
  }

  private applyViewOffset(): void {
    // Shift the picture by half the panel widths, so the centre is in the visible part.
    const shift = (this.rightInset - this.leftInset) / 2
    if (shift !== 0) {
      this.camera.setViewOffset(this.width, this.height, shift, 0, this.width, this.height)
    } else {
      this.camera.clearViewOffset()
    }
    this.camera.updateProjectionMatrix()
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    this.time += dt

    // Slow rotation, paused while a note is open (so its star stays put).
    if (this.selected < 0 && !this.flight.active) {
      const factor = this.calm ? this.theme.calm.rotationFactor : 1
      this.galaxy.rotation.y += this.theme.galaxy.rotationSpeed * factor * dt
    }

    if (this.flight.active) {
      this.controls.enabled = false
      this.flight.update(dt, this.camera, this.controls.target)
      this.camera.lookAt(this.controls.target)
      if (!this.flight.active) this.controls.enabled = true
    } else {
      this.controls.update()
    }
    this.galaxy.updateMatrixWorld()

    // Pixel ratio uniform for every point layer (dust is set here because it is rebuilt).
    const pr = this.renderer.getPixelRatio()
    for (const layer of this.layers) {
      if (layer instanceof Dust || layer instanceof NoteStars) layer.uniforms.uPixelRatio.value = pr
      layer.update?.(this.time, dt)
    }
    this.background.uniforms.uPixelRatio.value = pr
    this.background.update(this.time)

    this.updateHover()
    this.renderer.render(this.scene, this.camera)
    this.reportFps(dt)
  }

  private updateHover(): void {
    if (!this.stars) return
    let index = -1
    if (this.mouse.inside && !this.down.moved) {
      index = pickStar(
        this.stars.positions,
        this.galaxy,
        this.camera,
        this.mouse,
        this.width,
        this.height,
        this.theme.animation.hoverRadius
      )
    }
    if (index !== this.hovered) {
      this.hovered = index
      this.stars.setHover(index)
      this.renderer.domElement.style.cursor = index >= 0 ? 'pointer' : ''
      this.cb.onHoverChange(index >= 0 ? this.layout!.stars[index].id : null)
    }
    this.cb.onHoverMove(
      index >= 0
        ? starScreenPosition(this.stars.positions, index, this.galaxy, this.camera, this.width, this.height)
        : null
    )
  }

  private reportFps(dt: number): void {
    this.fps.frames++
    this.fps.since += dt
    if (this.fps.since >= 0.5) {
      this.cb.onFps?.(Math.round(this.fps.frames / this.fps.since))
      this.fps.frames = 0
      this.fps.since = 0
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.mouse.x = e.clientX - rect.left
    this.mouse.y = e.clientY - rect.top
    this.mouse.inside = true
    if (this.down.active && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) this.down.moved = true
  }

  private onPointerLeave = (): void => {
    this.mouse.inside = false
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.down = { x: e.clientX, y: e.clientY, active: true, moved: false }
    if (this.flight.active) this.flight.active = false // grabbing the galaxy stops a flight
    this.controls.enabled = true
  }

  private onPointerUp = (e: PointerEvent): void => {
    const wasClick = this.down.active && !this.down.moved && e.button === 0
    this.down = { x: 0, y: 0, active: false, moved: false }
    if (wasClick && this.hovered >= 0 && this.layout) this.cb.onSelect(this.layout.stars[this.hovered].id)
  }

  private onDoubleClick = (): void => {
    if (this.hovered < 0) this.resetView()
  }
}
