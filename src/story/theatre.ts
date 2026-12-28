import * as THREE from 'three'
import { breathe, frame, share } from '../pace'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { beyond } from './beyond'
import { Actor, type Point, type Step } from './actor'
import { isLent, load } from './assets'
import { Explorer, type Roam } from './explore'
import { warmGround, weatherAll } from './ground'
import { crown } from './kit'
import { gaze, unarmed } from './hands'
import { texturesOf } from '../scene/bitmaps'
import { isSmall } from '../scene/stage'

/** One camera shot, from `t` until the next. It drifts from `pos` to `pos2` while it lasts. */
export interface Shot { t: number; pos: Point; look: Point; pos2?: Point; look2?: Point; fov?: number; fov2?: number; /** Settles at the end instead of drifting on. */ ease?: boolean; /** Where the camera flies along, from 0 to 1, instead of straight from `pos` to `pos2`. */ path?: (k: number) => Point }
export interface Look {
  exposure?: number; env?: number
  /** Light from above, from the ground, and how strong. */ sky: [string, string, number]
  /** Position, strength, colour, and half the width of ground that its shadows cover. */ sun: [Point, number, string, number]
  background?: string; fog?: [string, number, number]
}

/** A part of a scene that has a place of its own. Things in several parts stay. */
export interface Part { t: number; look: Look; things: THREE.Object3D[]; roam: Roam }

/** One stop on the round of someone who lives here: what they do there, for how long, and which way they face. */
export interface Stop { at: Point; do?: string; for?: number; face?: number; rate?: number }
export interface Folk { /** Metres a second. */ speed?: number; size?: number; /** Colours their clothes. */ tint?: string; /** Carries nothing. */ bare?: boolean; run?: boolean; /** Where in their round they are when the story begins, in seconds. */ shift?: number }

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

const find = (o: THREE.Object3D, name: string) => { let is: THREE.Object3D | undefined; o.traverse((m) => { if (m instanceof THREE.Mesh && (m.material as THREE.Material).name === name) is ??= m }); return is }
const ends = new WeakMap<THREE.Texture, THREE.Color>()
/** The mean colour along the lower edge of a painted sky. */
function horizon(map: THREE.Texture | null) {
  if (!map?.image) return new THREE.Color('#ffffff')
  let c = ends.get(map)
  if (!c) {
    const p = document.createElement('canvas'); p.width = 1; p.height = 16
    const g = p.getContext('2d', { willReadFrequently: true })!; g.drawImage(map.image as CanvasImageSource, 0, 0, 1, 16)
    const [r, green, b] = g.getImageData(0, 15, 1, 1).data
    ends.set(map, (c = new THREE.Color().setRGB(r / 255, green / 255, b / 255, THREE.SRGBColorSpace)))
  }
  return c
}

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
  /** Everyone by name, to know whose head a speech bubble belongs to. */
  readonly cast: Record<string, Actor> = {}
  private folks: { actor: Actor; look: number; /** How far they have stepped aside for someone. */ aside: THREE.Vector2 }[] = []
  private crowd = new Set<Actor>()
  private others: { actor: Actor; aside: THREE.Vector2 }[] = []
  /** The player's own camera, on planets that can be walked around. */
  explorer: Explorer | null = null
  private last = 0; private seen = new THREE.Frustum(); private ball = new THREE.Sphere(); private all = new THREE.Matrix4()
  exposure = 1
  shots: Shot[] = []
  /** Turns the camera a little with the pointer. */
  sway = new THREE.Vector2()
  /** How hard the ground shakes the camera. The scene sets it at every moment. */
  shake = 0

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
    const file = await load(name); await breathe()
    const o = file.scene.clone()
    o.position.set(...at)
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return
      if ((m.material as THREE.Material).name === 'leaf' && m.geometry.attributes.uv) m.material = crown(m.material as THREE.MeshStandardMaterial)
      const a = m.material as THREE.Material, plain = a instanceof THREE.MeshBasicMaterial
      m.castShadow = shadows && !a.transparent && !plain; m.receiveShadow = !plain
    })
    // The mountains stand in a ring that does not close. A second one behind it, turned a little, fills the gap.
    const ring = o.getObjectByName('mountains')
    if (ring) { const back = ring.clone(); back.name = 'behind'; back.rotation.y += 0.16; back.scale.multiplyScalar(1.03); ring.parent!.add(back) }
    // The sky is a dome that ends below the horizon. Someone who flies up sees past its edge: there it goes on in the colour it ends in.
    const dome = o.getObjectByName('sky') ?? find(o, 'sky')
    if (dome instanceof THREE.Mesh && dome.material instanceof THREE.MeshBasicMaterial) {
      const sky = dome.material, end = horizon(sky.map), deep = new THREE.Mesh(new THREE.SphereGeometry(178, 24, 12, 0, Math.PI * 2, Math.PI * 0.45), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: sky.toneMapped, fog: false }))
      o.add(deep); this.on(() => deep.material.color.copy((dome.material as THREE.MeshBasicMaterial).color).multiply(end))
    }
    const hills = beyond(name, o)
    if (hills) o.add(hills)
    this.scene.add(o); this.places.push(o)
    return o
  }
  async actor(name: string, steps: Step[], size = 1) {
    const file = await load(name); await breathe()
    const a = new Actor(file, steps, this.actors.length + 1, size)
    this.actors.push(a); this.scene.add(a.group); this.cast[name] ??= a
    shade ??= new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * size, 0.95 * size).rotateX(-Math.PI / 2), shade)
    b.renderOrder = 1; this.scene.add(b); this.blobs.push([b, a])
    return a
  }
  /** A rider and the horse under them, which go together. The steps are the horse's. */
  async rider(name: string, horse: string, steps: Step[]) {
    const h = await this.actor(horse, steps), file = await load(name); await breathe()
    const r = new Actor(file, [{ t: 0, at: SADDLE, do: 'ride' }], this.actors.length + 1)
    h.group.add(r.group); this.actors.push(r); this.cast[name] ??= r
    const hips = h.bone('hips')!, rest = hips.position.y
    this.on(() => { r.group.position.y += hips.position.y - rest })
    return h
  }
  /** Someone who goes about their own day, round and round, whatever the story does. */
  async folk(name: string, round: Stop[], o: Folk = {}) {
    const steps: Step[] = [], speed = o.speed ?? 1.05
    let t = 0
    round.forEach((s, i) => {
      const next = round[(i + 1) % round.length], way = Math.hypot(next.at[0] - s.at[0], next.at[2] - s.at[2])
      if (s.for) { steps.push({ t, at: s.at, do: s.do ?? 'idle', face: s.face, rate: s.rate, soft: 0.6 }); t += s.for }
      if (way > 0.05) { steps.push({ t, at: s.at, do: o.run ? 'run' : 'walk', soft: 0.45 }); t += way / speed }
    })
    steps.push({ t, at: round[0].at, do: round[0].do ?? 'idle', face: round[0].face })
    const a = await this.actor(name, steps, o.size)
    a.loop = t; a.shift = o.shift ?? (this.actors.length * 7.3) % t
    if (o.bare) unarmed(a)
    if (o.tint) { const tint = new THREE.Color(o.tint); a.body.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.multiply(tint) } }) }
    this.folks.push({ actor: a, look: 0, aside: new THREE.Vector2() }); this.crowd.add(a)
    return a
  }
  /** People with a small part of their own, who still make room for the others. */
  polite(...all: Actor[]) { for (const actor of all) this.others.push({ actor, aside: new THREE.Vector2() }) }
  /** Lets the player walk around here. */
  open(roam: Roam) { this.explorer = new Explorer(roam, () => this.places) }
  /** Where a character's words come from. */
  mouth(name: string, out: THREE.Vector3) {
    const a = this.cast[name]
    if (!a?.group.visible) return false
    a.bone('head')!.getWorldPosition(out); out.y += 0.42 * a.group.scale.x
    return true
  }
  /** The heads that can be seen, as boxes on a screen of this size: left, top, right, bottom. */
  heads(width: number, height: number) {
    const all: { names: string[]; box: [number, number, number, number] }[] = [], met = new Map<Actor, string[]>(), foot = new THREE.Vector3(), top = new THREE.Vector3()
    for (const [name, a] of Object.entries(this.cast)) {
      // One character can have several names.
      const names = met.get(a)
      if (names) { names.push(name); continue }
      if (!a.group.visible) continue
      a.bone('head')!.getWorldPosition(foot); top.copy(foot).y += 0.42 * a.group.scale.x
      if (W.copy(foot).applyMatrix4(this.camera.matrixWorldInverse).z > -0.1) continue
      foot.project(this.camera); top.project(this.camera)
      const x = (foot.x + top.x + 2) / 4 * width, y = (1 - top.y) / 2 * height, low = (1 - foot.y) / 2 * height, half = Math.hypot((top.x - foot.x) / 2 * width, low - y) * 0.42
      met.set(a, [name]); all.push({ names: met.get(a)!, box: [x - half, Math.min(y, low), x + half, Math.max(y, low)] })
    }
    return all
  }
  /** One character looks at another, or at a place, from one moment until another. */
  look(who: Actor, at: Actor | Point, from = -1, to = 1e9) {
    const p = new THREE.Vector3()
    this.on((t) => {
      const k = smoothstep(t, from, from + 0.7) * (1 - smoothstep(t, to, to + 0.7))
      if (k <= 0 || !who.group.visible) return
      if (at instanceof Actor) at.bone('head')!.getWorldPosition(p); else p.set(...at)
      gaze(who, p, k * 0.9)
    })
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
    this.marks.push(t)
    let was: boolean | null = null
    this.on((now) => {
      const second = now >= t
      for (const o of before) o.visible = !second
      for (const o of after) o.visible = second
      if (second !== was) { was = second; also?.(second); this.sun.shadow.needsUpdate = true }
    })
  }
  /**
   * A story told in more than one place. Each part shows its own things in its own light, and the picture
   * darkens for a moment between them. Someone who is walking around is taken along.
   */
  parts(all: Part[]) {
    this.marks.push(...all.map((p) => p.t))
    const things = new Set(all.flatMap((p) => p.things)), folk = new Set(this.folks.map((f) => f.actor.group as THREE.Object3D))
    let was: Part | null = null
    this.on((t) => {
      const now = all.findLast((p) => t >= p.t) ?? all[0]
      if (now !== was) {
        was = now; this.stageLook(now.look); this.sun.shadow.needsUpdate = true
        for (const o of now.things) if (!folk.has(o)) o.visible = true
        for (const o of things) if (!now.things.includes(o)) o.visible = false
        this.explorer?.move(now.roam)
        if (this.explorer?.on) { this.film(t, this.camera.aspect); this.explorer.begin(this.camera, this.aim) }
      }
      for (const o of folk) if (things.has(o) && !now.things.includes(o)) o.visible = false
      let light = 1
      for (const p of all) if (p.t > 0) light = Math.min(light, smoothstep(Math.abs(t - p.t), 0.02, 0.5))
      this.exposure = (now.look.exposure ?? 1) * light
    })
  }
  /** Runs at every moment of the scene. */
  on(act: (t: number) => void) { this.each.push(act) }

  /** Puts everything where it is at `t`. */
  pose(t: number, live: boolean, aspect: number) {
    const now = performance.now(), dt = clamp((now - this.last) / 1000, 0, 0.1), free = !!this.explorer?.on
    this.last = now
    // People out of sight are left as they are. The camera of the frame before is near enough to tell.
    this.seen.setFromProjectionMatrix(this.all.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse))
    // Those who are not in this part of the story only keep their place.
    const away: Actor[] = []
    for (const a of this.actors) { if (this.crowd.has(a)) continue; if (a.group.visible && a.group.parent?.visible) a.pose(t); else { a.place(t); away.push(a) } }
    for (const f of this.folks) {
      const g = f.actor.group
      f.actor.place(t); this.apart(f, t)
      if (!(g.visible = this.seen.intersectsSphere(this.ball.set(V.copy(g.position).setY(g.position.y + 0.9), 2)))) continue
      f.actor.pose(t); g.position.x += f.aside.x; g.position.z += f.aside.y
      // Someone who comes close is looked at.
      const near = free && V.copy(this.camera.position).sub(g.position).length() < 3.6 ? 1 : 0
      f.look += (near - f.look) * (1 - Math.exp(-dt * 3))
      if (f.look > 0.02) gaze(f.actor, this.camera.position, f.look * 0.9)
    }
    for (const f of this.others) if (f.actor.group.visible) { this.apart(f, t); f.actor.group.position.x += f.aside.x; f.actor.group.position.z += f.aside.y }
    this.apartAt = t
    for (const f of this.each) f(t)
    // Someone who has just come in has to be seen in the right pose at once.
    let come = false
    for (const a of away) if (a.group.visible && a.group.parent?.visible) come = true
    if (come) { for (const a of this.actors) if (!this.crowd.has(a) && a.group.visible && a.group.parent?.visible) a.pose(t); for (const f of this.each) f(t) }
    for (const a of this.actors) if (a.group.visible && a.group.parent?.visible) { a.plant(t); a.settle(); a.follow(t) }
    for (const [b, a] of this.blobs) { b.visible = !live && a.group.visible; b.position.copy(a.group.position); b.position.y += 0.012 }
    if (free) this.explorer!.apply(this.camera, dt, aspect)
    else if (this.fly) this.fly(this.camera, t, aspect)
    else { this.film(t, aspect); this.toSpeaker(t, dt, aspect) }
    const c = this.camera
    if (!free) { c.rotateY(-this.sway.x * 0.03); c.rotateX(-this.sway.y * 0.02) }
    if (!free && this.shake > 0) { const k = this.shake; c.position.y += k * 0.5 * Math.sin(t * 61); c.rotateX(k * 0.09 * Math.sin(t * 53)); c.rotateY(k * 0.07 * Math.sin(t * 47 + 1)); c.rotateZ(k * 0.12 * Math.sin(t * 41 + 2)) }
    c.aspect = aspect; c.updateProjectionMatrix()
  }
  /**
   * Nobody walks through anybody. Those who go about their own day make room: they pass beside whoever stands in
   * their way, and step aside for someone who comes towards them. The story's own people keep to their marks.
   */
  private apart(f: { actor: Actor; aside: THREE.Vector2 }, t: number) {
    const me = f.actor, g = me.group, dt = t - this.apartAt; let x = 0, z = 0
    for (const o of this.actors) {
      const at = o.group.position
      if (o === me || !o.group.visible || o.group.parent !== this.scene) continue
      const rx = g.position.x - at.x, rz = g.position.z - at.z
      if (Math.abs(rx) > 2.4 || Math.abs(rz) > 2.4 || Math.abs(g.position.y - at.y) > 1) continue
      const horse = o.tall > 1.7, room = 0.2 * (me.tall * g.scale.x + o.tall * o.group.scale.x) + (horse ? 0.5 : 0.02), leads = o.doing.moves ? o.group.rotation.y : me.doing.moves ? g.rotation.y : Math.atan2(-rz, rx)
      const ax = Math.sin(leads), az = Math.cos(leads), ahead = rx * ax + rz * az, beside = rx * az - rz * ax, near = 1 - smoothstep(Math.abs(ahead), room * 0.7, room * 0.7 + 1.1)
      const by = Math.max(0, room - Math.abs(beside)) * near * (this.crowd.has(o) ? 0.55 : 1) * (beside < 0 ? -1 : 1)
      x += az * by; z -= ax * by
    }
    const k = dt > 0 && dt < 0.2 ? 1 - Math.exp(-dt * 5) : 1, far = Math.hypot(x, z), most = far > 0.9 ? 0.9 / far : 1
    f.aside.x += (x * most - f.aside.x) * k; f.aside.y += (z * most - f.aside.y) * k
  }
  private apartAt = NaN
  /** Moves the camera itself, instead of the shots. */
  fly: ((camera: THREE.PerspectiveCamera, t: number, aspect: number) => void) | null = null
  private film(t: number, aspect: number) {
    const i = Math.max(0, this.shots.findLastIndex((s) => s.t <= t)), s = this.shots[i], end = this.shots[i + 1]?.t ?? this.length
    let k = clamp((t - s.t) / Math.max(0.1, end - s.t), 0, 1)
    if (s.ease) k = smoothstep(k, 0, 1)
    const c = this.camera
    if (s.path) c.position.set(...s.path(k)); else c.position.set(...s.pos).lerp(W.set(...(s.pos2 ?? s.pos)), k)
    V.set(...s.look).lerp(W.set(...(s.look2 ?? s.look)), k)
    c.lookAt(V); this.aim.copy(V)
    // On a tall screen the picture opens up, so nobody falls off its sides.
    const wide = Math.min(Math.max(1, 1.5 / aspect), 1.75), fov = lerp(s.fov ?? 50, s.fov2 ?? s.fov ?? 50, k)
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * wide))
  }
  /** Whoever is speaking now. A phone held upright shows only the middle of a shot, so there the camera turns to them. */
  speaker: THREE.Vector3 | null = null
  private turned = 0; private shot = -1
  private toSpeaker(t: number, dt: number, aspect: number) {
    const c = this.camera, i = this.shots.findLastIndex((s) => s.t <= t)
    let want = 0
    if (aspect < 1 && this.speaker) {
      c.updateMatrixWorld()
      const p = V.copy(this.speaker).applyMatrix4(c.matrixWorldInverse), side = Math.atan2(p.x, -p.z), room = Math.atan(Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * aspect) * 0.45
      if (Math.abs(side) < 0.9) want = Math.sign(side) * Math.max(0, Math.abs(side) - room)
    }
    // A new shot starts where it should be; within a shot the camera turns softly.
    this.turned = i !== this.shot ? want : this.turned + (want - this.turned) * (1 - Math.exp(-dt * 2.6)); this.shot = i
    if (this.turned) c.rotateY(-this.turned)
  }
  length = 10
  /** When it moves to another place, in seconds. */
  marks: number[] = []
  /** It is not needed any more. */
  gone = false
  /** Gives the camera to the player, from where it is now, or back to the film. */
  release(yes: boolean) {
    if (!this.explorer || this.explorer.on === yes) return
    if (yes) this.explorer.begin(this.camera, this.aim); else this.explorer.on = false
  }
  private aim = new THREE.Vector3()

  /** Drawn once with the place alone: on a small graphics card the characters get a soft spot instead. */
  still() {
    for (const a of this.actors) a.group.traverse((o) => { o.castShadow = false })
    this.sun.shadow.autoUpdate = false; this.sun.shadow.needsUpdate = true
  }
  dispose() {
    this.gone = true
    this.sun.shadow.map?.dispose()
    this.scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
    // A phone gets back at once what was made for this scene alone. What several scenes use is given to the graphics card again when it is needed.
    if (!isSmall()) return
    const own = new Set<{ dispose(): void }>()
    this.scene.traverse((o) => {
      const { geometry, material } = o as THREE.Mesh
      if (geometry && !isLent(geometry)) own.add(geometry)
      for (const m of [material ?? []].flat()) if (!isLent(m)) own.add(m)
      if (o instanceof THREE.InstancedMesh) own.add(o)
    })
    for (const t of texturesOf(this.scene)) if (!isLent(t) && !(typeof ImageBitmap === 'function' && t.image instanceof ImageBitmap)) own.add(t)
    for (const x of own) x.dispose()
  }
}

/** The layer that things are on while they are given to the graphics card. */
const SCOUT = 30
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
    r.debug.checkShaderErrors = import.meta.env.DEV // asking for them makes the page wait for the graphics card
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info')
    const card = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')
    this.live = !/intel|mali|adreno [1-5]|swiftshader|llvmpipe/i.test(card) || /iris|arc/i.test(card)
    this.most = Math.min(devicePixelRatio, 2); this.ratio = Math.min(this.most, this.live ? 2 : 1.5)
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
    stage.scene.environment = this.room; weatherAll(stage.scene)
    stage.sun.shadow.mapSize.setScalar(this.live && !isSmall() ? 4096 : 2048)
    if (!this.live) stage.still()
  }
  /** Work for the graphics card that has to be done right before a picture is drawn, and how many stages are being made ready. */
  private jobs: (() => void)[] = []; private making = 0
  /** Does some of that work, as much as this frame has time for. What it leaves on the canvas is drawn over at once. */
  work() { const from = performance.now(); while (this.jobs.length && performance.now() - from < share.ms) this.jobs.shift()!() }
  /**
   * Gives a scene to the graphics card before it is needed, a little in every frame: first its shaders, which are
   * compiled side by side, then its pictures, then its shapes. Its first frame is then like any other.
   */
  async ready(stage: Stage) {
    this.making++
    try {
      await warmGround()
      const { renderer } = this, { scene, camera, sun } = stage
      scene.environment = this.room; weatherAll(scene)
      sun.shadow.mapSize.setScalar(64) // for now: `show` gives it its real size
      stage.pose(0, this.live, 16 / 9); scene.updateMatrixWorld()
      const all: THREE.Mesh[] = [], kinds = new Map<string, THREE.Mesh>(), pictures = new Set<THREE.Texture>()
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) all.push(m) })
      const of = (o: THREE.Mesh) => [o.material].flat().filter((m) => m.visible)
      for (const o of all) for (const m of of(o)) kinds.set([m.uuid, o.receiveShadow, (o as THREE.Object3D as THREE.SkinnedMesh).isSkinnedMesh, (o as THREE.Object3D as THREE.InstancedMesh).instanceColor === undefined ? '' : !!(o as THREE.Object3D as THREE.InstancedMesh).instanceColor, Object.keys(o.geometry.attributes).join()].join(), o)
      type Program = { isReady(): boolean; getUniforms(): unknown }
      const programs = new Set<Program>(), about = (m: THREE.Material) => renderer.properties.get(m) as { currentProgram?: Program; uniforms?: Record<string, THREE.IUniform> }
      // Only this one is compiled, in the light of the whole scene.
      const compile = (o: THREE.Object3D) => renderer.compile({ traverse: (f: (o: THREE.Object3D) => void) => f(o), traverseVisible() {} } as unknown as THREE.Object3D, camera, scene)
      for (const o of kinds.values()) {
        await breathe(); if (stage.gone) return
        compile(o)
        for (const m of of(o)) {
          const { currentProgram, uniforms = {} } = about(m)
          if (currentProgram) programs.add(currentProgram)
          for (const t of [...Object.values(m), ...Object.values(uniforms).map((u) => u?.value)]) if (t instanceof THREE.Texture && t.image && !t.isRenderTargetTexture) pictures.add(t)
        }
      }
      // Where the story moves on to another place, there are other lamps, or mist: that asks for other shaders.
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent))
      const light = () => { const all: string[] = [String(!!scene.fog)]; scene.traverseVisible((o) => { if (o instanceof THREE.Light) all.push(o.type + o.castShadow) }); return all.sort().join() }
      const lights = new Set([light()]), { fog, background } = scene
      const tints: [THREE.Light, THREE.Color, number][] = []; scene.traverse((o) => { if (o instanceof THREE.Light) tints.push([o, o.color.clone(), o.intensity]) })
      for (const t of stage.marks.map((t) => t + 0.05)) {
        await breathe(); if (stage.gone) return
        stage.pose(t, this.live, 16 / 9)
        if (lights.has(light())) continue
        lights.add(light())
        for (const o of kinds.values()) if (shown(o)) { await breathe(); if (stage.gone) return; compile(o); for (const m of of(o)) { const p = about(m).currentProgram; if (p) programs.add(p) } }
      }
      Object.assign(scene, { fog, background }); for (const [l, tint, power] of tints) { l.color.copy(tint); l.intensity = power }
      if (stage.marks.length) { stage.pose(0, this.live, 16 / 9); scene.updateMatrixWorld() }
      for (const p of programs) { while (!p.isReady()) { await frame(); if (stage.gone) return } await breathe(); p.getUniforms() }
      for (const t of pictures) { await breathe(); if (stage.gone) return; renderer.initTexture(t) }
      // The lamps that burn now are seen by the camera that only looks at one handful of things at a time.
      const scout = new THREE.PerspectiveCamera(), size = new THREE.Vector4(), cut = new THREE.Vector4(); scout.layers.set(SCOUT)
      scene.traverseVisible((o) => { if (o instanceof THREE.Light) o.layers.enable(SCOUT) })
      const look = (some: THREE.Mesh[]) => () => {
        if (stage.gone) return
        const hidden = new Set<THREE.Object3D>(), whole = some.map((o) => o.frustumCulled), still = renderer.getScissorTest()
        for (const m of some) { m.layers.enable(SCOUT); m.frustumCulled = false; for (let o: THREE.Object3D | null = m; o; o = o.parent) if (!o.visible) { hidden.add(o); o.visible = true } }
        renderer.getViewport(size); renderer.getScissor(cut)
        renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true)
        scene.matrixWorldAutoUpdate = false; sun.shadow.needsUpdate = true
        renderer.render(scene, scout)
        scene.matrixWorldAutoUpdate = true; sun.shadow.needsUpdate = true
        renderer.setViewport(size); renderer.setScissor(cut); renderer.setScissorTest(still)
        some.forEach((m, i) => { m.layers.disable(SCOUT); m.frustumCulled = whole[i] })
        for (const o of hidden) o.visible = false
      }
      let some: THREE.Mesh[] = [], points = 0
      const looks: (() => void)[] = []
      for (const o of all) {
        some.push(o); points += o.geometry.attributes.position?.count ?? 0
        if (points > 40000 || some.length > 7) { looks.push(look(some)); some = []; points = 0 }
      }
      if (some.length) looks.push(look(some))
      this.jobs.push(...looks)
      await new Promise<void>((done) => this.jobs.push(done))
      // Shaders are kept when the last thing that used them goes: another scene will ask for them again.
      for (const p of renderer.info.programs ?? []) if (!this.lasting.has(p)) { this.lasting.add(p); p.usedTimes++ }
    } finally { this.making-- }
  }
  private lasting = new WeakSet<object>()
  draw(t: number, stage = this.stage) {
    if (!stage) return
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.renderer.toneMappingExposure = stage.exposure
    stage.pose(t, this.live, w / Math.max(1, h))
    this.renderer.render(stage.scene, stage.camera)
  }
  /**
   * Told how long each frame took. The picture is as sharp as the computer can draw it smoothly: it gives up a
   * little when frames come late, and takes it back as soon as there is time again.
   */
  pace(ms: number) {
    // While something is being made ready, frames say nothing about how fast this computer draws.
    if (this.making || ms <= 0 || ms > 250) return
    this.slow += ms; this.seen++
    if (this.seen < 40) return
    const mean = this.slow / this.seen, was = this.ratio
    this.slow = this.seen = 0
    // Exactly 30 a second is smooth enough for a story, and all that a phone gives while it saves its battery.
    if (mean > 30 && !(isSmall() && mean > 32.4 && mean < 34.4)) {
      if (this.live && mean > 42) { this.live = false; if (this.stage) this.stage.still() } else this.ratio = Math.max(this.least, this.ratio * 0.88)
      this.calm = 0; if (was < this.most) this.tried++
    } else if (mean < 19 && ++this.calm > 2 + this.tried * 4) { this.ratio = Math.min(this.most, this.ratio * 1.12); this.calm = 0 }
    if (this.ratio !== was) this.resize()
  }
  /** The sharpest the screen can show, what it never falls below, how long it has gone well, and how often more was too much. */
  private most = 1; private least = 0.8; private calm = 0; private tried = 0
  dispose() { this.room.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss() }
}
