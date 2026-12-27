import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Actor, type Point, type Step } from './actor'
import { load } from './assets'

/** One camera shot, from `t` until the next. It drifts from `pos` to `pos2` while it lasts. */
export interface Shot { t: number; pos: Point; look: Point; pos2?: Point; look2?: Point; fov?: number; fov2?: number; /** Settles at the end instead of drifting on. */ ease?: boolean }
export interface Look {
  exposure?: number; env?: number
  /** Light from above, from the ground, and how strong. */ sky: [string, string, number]
  /** Position, strength, colour, and half the width of ground that its shadows cover. */ sun: [Point, number, string, number]
  background?: string; fog?: [string, number, number]
}

const V = new THREE.Vector3(), W = new THREE.Vector3(), { lerp, clamp, smoothstep } = THREE.MathUtils
const blob = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  f.addColorStop(0, '#1a1030b0'); f.addColorStop(0.5, '#1a103058'); f.addColorStop(1, '#1a103000')
  g.fillStyle = f; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
/** Where a rider stands so that they sit on a horse. */
const SADDLE: Point = [0, 0.56, -0.13]
let shade: THREE.MeshBasicMaterial | undefined

/** One scene on the stage: a place, its light, the characters and the camera. Everything follows from the time. */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.08, 1500)
  readonly sun = new THREE.DirectionalLight()
  readonly sky = new THREE.HemisphereLight()
  readonly actors: Actor[] = []
  private places: THREE.Object3D[] = []
  private blobs: [THREE.Mesh, Actor][] = []
  private each: ((t: number) => void)[] = []
  exposure = 1
  shots: Shot[] = []
  /** Turns the camera a little with the pointer. */
  sway = new THREE.Vector2()

  constructor() { this.scene.add(this.sun, this.sun.target, this.sky) }
  /** The light of the scene. */
  stageLook(look: Look) {
    const { scene, sun, sky } = this
    this.exposure = look.exposure ?? 1
    scene.environmentIntensity = look.env ?? 0.35
    sky.color.set(look.sky[0]); sky.groundColor.set(look.sky[1]); sky.intensity = look.sky[2]
    const [at, power, color, wide] = look.sun
    sun.position.set(...at); sun.intensity = power; sun.color.set(color)
    sun.castShadow = power > 0
    Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: 0.1, far: 160 })
    sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004
    if (look.background) scene.background = new THREE.Color(look.background)
    if (look.fog) scene.fog = new THREE.Fog(...look.fog)
  }

  async place(name: string, at: Point = [0, 0, 0], shadows = true) {
    const o = (await load(name)).scene.clone()
    o.position.set(...at)
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return
      const a = m.material as THREE.Material, plain = a instanceof THREE.MeshBasicMaterial
      m.castShadow = shadows && !a.transparent && !plain; m.receiveShadow = !plain
    })
    this.scene.add(o); this.places.push(o)
    return o
  }
  async actor(name: string, steps: Step[], size = 1) {
    const a = new Actor(await load(name), steps, this.actors.length + 1, size)
    this.actors.push(a); this.scene.add(a.group)
    shade ??= new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * size, 0.95 * size).rotateX(-Math.PI / 2), shade)
    b.renderOrder = 1; this.scene.add(b); this.blobs.push([b, a])
    return a
  }
  /** A rider and the horse under them, which go together. The steps are the horse's. */
  async rider(name: string, horse: string, steps: Step[]) {
    const h = await this.actor(horse, steps), r = new Actor(await load(name), [{ t: 0, at: SADDLE, do: 'ride' }], this.actors.length + 1)
    h.group.add(r.group); this.actors.push(r)
    const hips = h.bone('hips')!, rest = hips.position.y
    this.on(() => { r.group.position.y += hips.position.y - rest })
    return h
  }
  lamp(color: string, power: number, at: Point, reach: number) {
    const l = new THREE.PointLight(color, power, reach, 2)
    l.position.set(...at); this.scene.add(l)
    return l
  }
  /** Gives one material of a place its own copy for this scene, so it can be changed here alone. */
  material(place: THREE.Object3D, name: string) {
    let own: THREE.MeshStandardMaterial | undefined
    place.traverse((m) => { if (m instanceof THREE.Mesh && m.material.name === name) m.material = own ??= m.material.clone() })
    if (!own) throw new Error(`no material ${name}`)
    return own
  }
  /** Shows one set of things until `t` and another after it, where a scene moves to a second place. */
  swap(t: number, before: THREE.Object3D[], after: THREE.Object3D[], also?: (second: boolean) => void) {
    let was: boolean | null = null
    this.on((now) => {
      const second = now >= t
      for (const o of before) o.visible = !second
      for (const o of after) o.visible = second
      if (second !== was) { was = second; also?.(second); this.sun.shadow.needsUpdate = true }
    })
  }
  /** Runs at every moment of the scene. */
  on(act: (t: number) => void) { this.each.push(act) }

  /** Puts everything where it is at `t`. */
  pose(t: number, live: boolean, aspect: number) {
    for (const a of this.actors) a.pose(t)
    for (const f of this.each) f(t)
    for (const [b, a] of this.blobs) { b.visible = !live && a.group.visible; b.position.copy(a.group.position); b.position.y += 0.012 }
    if (this.fly) this.fly(this.camera, t, aspect)
    else this.film(t, aspect)
    const c = this.camera
    c.rotateY(-this.sway.x * 0.03); c.rotateX(-this.sway.y * 0.02)
    c.aspect = aspect; c.updateProjectionMatrix()
  }
  /** Moves the camera itself, instead of the shots. */
  fly: ((camera: THREE.PerspectiveCamera, t: number, aspect: number) => void) | null = null
  private film(t: number, aspect: number) {
    const i = Math.max(0, this.shots.findLastIndex((s) => s.t <= t)), s = this.shots[i], end = this.shots[i + 1]?.t ?? this.length
    let k = clamp((t - s.t) / Math.max(0.1, end - s.t), 0, 1)
    if (s.ease) k = smoothstep(k, 0, 1)
    const c = this.camera
    c.position.set(...s.pos).lerp(W.set(...(s.pos2 ?? s.pos)), k)
    V.set(...s.look).lerp(W.set(...(s.look2 ?? s.look)), k)
    c.lookAt(V)
    // On a tall screen the picture opens up, so nobody falls off its sides.
    const wide = Math.min(Math.max(1, 1.5 / aspect), 1.75), fov = lerp(s.fov ?? 50, s.fov2 ?? s.fov ?? 50, k)
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * wide))
  }
  length = 10

  /** Drawn once with the place alone: on a small graphics card the characters get a soft spot instead. */
  still() {
    for (const a of this.actors) a.group.traverse((o) => { o.castShadow = false })
    this.sun.shadow.autoUpdate = false; this.sun.shadow.needsUpdate = true
  }
  dispose() {
    this.sun.shadow.map?.dispose()
    this.scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
  }
}

/** The renderer that all of the story shares. */
export class Theatre {
  readonly renderer: THREE.WebGLRenderer
  private room: THREE.Texture
  private stage: Stage | null = null
  /** Characters cast real shadows. Off on small graphics cards. */
  live: boolean
  private ratio: number
  private slow = 0
  private seen = 0

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    r.toneMapping = THREE.NeutralToneMapping
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info')
    const card = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')
    this.live = !/intel|mali|adreno [1-5]|swiftshader|llvmpipe/i.test(card) || /iris|arc/i.test(card)
    this.ratio = Math.min(devicePixelRatio, this.live ? 2 : 1.25)
    const pm = new THREE.PMREMGenerator(r)
    this.room = pm.fromScene(new RoomEnvironment()).texture
    pm.dispose()
    this.resize()
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h, false)
  }
  show(stage: Stage) {
    if (this.stage === stage) return
    this.stage = stage
    stage.scene.environment = this.room
    stage.sun.shadow.mapSize.setScalar(this.live ? 4096 : 2048)
    if (!this.live) stage.still()
  }
  /** Compiles and uploads a scene before it is needed, so its first frame is not late. */
  async ready(stage: Stage) {
    stage.scene.environment = this.room
    stage.pose(0, this.live, 16 / 9)
    await this.renderer.compileAsync(stage.scene, stage.camera)
  }
  draw(t: number, stage = this.stage) {
    if (!stage) return
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.renderer.toneMappingExposure = stage.exposure
    stage.pose(t, this.live, w / Math.max(1, h))
    this.renderer.render(stage.scene, stage.camera)
  }
  /** Told how long each frame took; gives up detail when they come late. */
  pace(ms: number) {
    if (ms <= 0 || ms > 250) return
    this.slow += ms; this.seen++
    if (this.seen < 45) return
    const mean = this.slow / this.seen
    this.slow = this.seen = 0
    if (mean < 27) return
    if (this.live) { this.live = false; if (this.stage) this.stage.still() } else if (this.ratio > 0.7) this.ratio *= 0.85
    else return
    this.resize()
  }
  dispose() { this.room.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss() }
}
