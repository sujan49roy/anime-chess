import * as THREE from 'three'
import { Powers } from './powers'
import { isSmall } from './stage'

/** Physics from the rulebook: gravity (units/s²), air drag (per second), share of speed kept on a bounce. */
const KINDS: Record<string, { gravity: number; drag: number; bounce: number; pull?: number; swirl?: number }> = {
  dust: { gravity: 0.5, drag: 3, bounce: 0 },
  spark: { gravity: 9.8, drag: 1, bounce: 0.5 },
  ember: { gravity: 0.8, drag: 2, bounce: 0 },
  light: { gravity: -1.5, drag: 1, bounce: 0 },
  shard: { gravity: 9.8, drag: 0.2, bounce: 0.35 },
  // Drawn around an upright axis: `pull` towards it and `swirl` around it, both per second squared.
  mote: { gravity: -1.1, drag: 1.6, bounce: 0, pull: 9, swirl: 7 },
  home: { gravity: 1.2, drag: 2.4, bounce: 0, pull: 26, swirl: 9 },
}
type Kind = 'dust' | 'spark' | 'ember' | 'light' | 'shard' | 'mote' | 'home'
/** Kinds that shine: they add light instead of covering what is behind them. */
const SHINES = new Set<Kind>(['mote', 'home', 'ember'])
const STEP = 1 / 60
const SHARDS = 120

interface Pool {
  n: number; next: number; axis: Float32Array; pos: Float32Array; prev: Float32Array; vel: Float32Array
  age: Float32Array; life: Float32Array; kind: Kind[]
}
const pool = (n: number): Pool => ({
  n, next: 0, axis: new Float32Array(n * 2), pos: new Float32Array(n * 3).fill(-999), prev: new Float32Array(n * 3).fill(-999), vel: new Float32Array(n * 3),
  age: new Float32Array(n), life: new Float32Array(n), kind: Array<Kind>(n).fill('dust'),
})

/** One pool made at load. When it is full, the oldest particles are reused first. */
export class Particles {
  readonly points: THREE.Points
  readonly shards: THREE.InstancedMesh
  /** The larger shapes of light that go with them. */
  readonly power = new Powers()
  private a: Pool
  private b = pool(SHARDS)
  private size: Float32Array
  private alpha: Float32Array
  private color: Float32Array
  private shine: Float32Array
  private spin = Array.from({ length: SHARDS }, () => new THREE.Vector3())
  private left = 0
  private quiet = true

  constructor() {
    const n = isSmall() ? 500 : 2000
    this.a = pool(n)
    this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.color = new Float32Array(n * 3); this.shine = new Float32Array(n)
    const g = new THREE.BufferGeometry()
    const attr = (name: string, data: Float32Array, k: number) => g.setAttribute(name, new THREE.BufferAttribute(data, k).setUsage(THREE.DynamicDrawUsage))
    attr('position', new Float32Array(n * 3).fill(-999), 3); attr('size', this.size, 1); attr('alpha', this.alpha, 1); attr('tint', this.color, 3); attr('shine', this.shine, 1)
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size, alpha, shine; attribute vec3 tint; uniform float scale; varying vec4 vc; varying float vs;
        void main(){ vc = vec4(tint, alpha); vs = shine; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(64., size * scale / -m.z); }`,
      fragmentShader: `varying vec4 vc; varying float vs; void main(){ float r = length(gl_PointCoord - .5) * 2.;
        // A shining mote has a white-hot heart in a soft glow.
        float a = vc.a * mix(smoothstep(1., .35, r), .75 * pow(max(0., 1. - r), 2.) + smoothstep(.34, .12, r), vs); if (a < .01) discard;
        gl_FragColor = vec4(mix(vc.rgb, vec3(1.), vs * .6 * smoothstep(.34, .1, r)), 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * min(a, 1.), a * (1. - .75 * vs));
        }`,
    }))
    this.points.frustumCulled = false
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.1), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, flatShading: true }), SHARDS)
    this.shards.frustumCulled = false
    const gone = new THREE.Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < SHARDS; i++) { this.shards.setMatrixAt(i, gone); this.shards.setColorAt(i, new THREE.Color('#fff')) }
  }

  private emit(p: Pool, kind: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const i = p.next; p.next = (i + 1) % p.n
    p.pos.set([x, y, z], i * 3); p.prev.set([x, y, z], i * 3); p.vel.set([vx, vy, vz], i * 3)
    p.age[i] = 0; p.life[i] = life; p.kind[i] = kind
    this.quiet = false
    return i
  }
  private dot(kind: Kind, colors: string[], size: number, life: number, at: number[], v: number[]) {
    const i = this.emit(this.a, kind, at[0], at[1], at[2], v[0], v[1], v[2], life * (0.7 + Math.random() * 0.3))
    this.size[i] = size * (0.6 + Math.random() * 0.8)
    new THREE.Color(colors[(Math.random() * colors.length) | 0]).toArray(this.color, i * 3)
    this.shine[i] = SHINES.has(kind) ? 1 : 0
    return i
  }
  private ringOf(n: number, fn: (cos: number, sin: number, r: number) => void) {
    const from = Math.random() * Math.PI * 2
    for (let i = 0; i < n; i++) { const a = from + (i / n) * Math.PI * 2 + Math.random() * 0.3; fn(Math.cos(a), Math.sin(a), Math.random()) }
  }

  puff(x: number, z: number) {
    this.ringOf(15, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6'], 0.13, 0.4, [x + c * 0.28, 0.04, z + s * 0.28], [c * (0.5 + r), 0.35 * r, s * (0.5 + r)]))
  }
  /** One footfall. */
  footfall(x: number, z: number) {
    this.ringOf(5, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6'], 0.07, 0.35, [x + c * 0.05, 0.03, z + s * 0.05], [c * (0.3 + r * 0.4), 0.25 * r, s * (0.3 + r * 0.4)]))
  }
  /** A foot so heavy that dust and splinters of marble jump from the board. */
  stomp(x: number, z: number, colors: string[]) {
    this.ringOf(this.some(26), (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6', '#fff'], 0.15, 0.6, [x + c * 0.12, 0.05, z + s * 0.12], [c * (1.3 + r * 1.2), 0.5 * r, s * (1.3 + r * 1.2)]))
    this.ringOf(this.some(16), (c, s, r) => this.dot('spark', ['#fff', '#e9d8c8', ...colors], 0.045, 0.8, [x + c * 0.15, 0.04, z + s * 0.15], [c * (0.5 + r), 1.1 + Math.random() * 1.5, s * (0.5 + r)]))
  }
  /** Stone rolling over stone. */
  grind(x: number, z: number) {
    this.ringOf(2, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6'], 0.13, 0.55, [x + c * 0.3, 0.05, z + s * 0.3], [c * 0.5, 0.35 * r, s * 0.5]))
    if (Math.random() < 0.5) this.ringOf(1, (c, s, r) => this.dot('spark', ['#ffd76a', '#fff3c4'], 0.035, 0.5, [x + c * 0.2, 0.03, z + s * 0.2], [c * 0.8, 0.7 + r, s * 0.8]))
  }
  /** Someone dissolving into light, or forming out of it: motes in a tall spiral. */
  vanish(x: number, z: number, colors: string[]) {
    this.ringOf(this.some(90), (c, s, r) => this.around('mote', x, z, colors, 0.07, 0.9, [x + c * (0.12 + 0.25 * r), Math.random() * 1.7, z + s * (0.12 + 0.25 * r)], [-s * 1.8, 0.8 + Math.random() * 2.4, c * 1.8]))
  }
  /** The flash between two places. */
  streak(from: THREE.Vector3, to: THREE.Vector3, colors: string[]) {
    const n = this.some(Math.round(40 + 14 * from.distanceTo(to))), j = () => (Math.random() - 0.5) * 0.16
    for (let i = 0; i < n; i++) { const t = i / n; this.dot('ember', colors, 0.075, 0.35 + 0.35 * t, [from.x + (to.x - from.x) * t + j(), 0.75 + j() * 2, from.z + (to.z - from.z) * t + j()], [(to.x - from.x) * 0.3, j(), (to.z - from.z) * 0.3]) }
  }
  /** Light left along the board behind a running bishop. */
  stream(x: number, z: number, colors: string[]) {
    this.ringOf(this.some(3), (c, s, r) => this.dot('ember', colors, 0.07, 1.1, [x + c * 0.2 * r, 0.04 + r * 0.05, z + s * 0.2 * r], [c * 0.12, 0.3 + r * 0.35, s * 0.12]))
  }
  /** Someone struck down going up in light: motes that leave the body and rise. */
  ascend(x: number, y: number, z: number, colors: string[]) {
    if (Math.random() < 0.55) return
    this.ringOf(this.some(2), (c, s, r) => this.dot('ember', colors, 0.06, 0.7, [x + c * 0.3 * r, y + Math.random() * 1.2, z + s * 0.3 * r], [c * 0.5, 1 + Math.random() * 2, s * 0.5]))
  }
  /** Two weapons meeting. */
  clash(x: number, y: number, z: number) {
    this.ringOf(this.some(46), (c, s, r) => this.dot('spark', ['#fff', '#ffe08a', '#ffb13b'], 0.045, 0.7, [x, y, z], [c * (0.8 + r * 2.2), (Math.random() - 0.3) * 3, s * (0.8 + r * 2.2)]))
    this.ringOf(this.some(10), (c, s) => this.dot('ember', ['#fff', '#fff3c4'], 0.2, 0.22, [x, y, z], [c * 0.6, 0.3, s * 0.6]))
  }
  /** The blow that ends a fight: sparks driven the way it went, and a ring of dust. */
  fell(x: number, z: number, way: THREE.Vector3, colors: string[]) {
    const n = this.some(64)
    for (let i = 0; i < n; i++) {
      const f = 1.5 + Math.random() * 4.2, side = (Math.random() - 0.5) * 2.6
      this.dot(i % 3 ? 'spark' : 'ember', i % 2 ? ['#fff', '#ffe08a', '#ffb13b'] : colors, i % 3 ? 0.055 : 0.1, 1, [x, 0.5 + Math.random() * 0.6, z], [way.x * f + way.z * side, 0.4 + Math.random() * 2.8, way.z * f - way.x * side])
    }
    this.landing(x, z)
  }
  /** A stroke of light from a staff to the piece it strikes. */
  bolt(from: THREE.Vector3, to: THREE.Vector3, colors: string[]) {
    const n = this.some(90)
    for (let i = 0; i < n; i++) {
      const t = i / n, j = () => (Math.random() - 0.5) * 0.12
      this.dot('ember', colors, 0.11, 0.5, [from.x + (to.x - from.x) * t + j(), from.y + (0.6 - from.y) * t + j(), from.z + (to.z - from.z) * t + j()], [j() * 3 + (to.x - from.x) * 0.5, j() * 3, j() * 3 + (to.z - from.z) * 0.5])
    }
    this.strike(to.x, to.z, colors)
  }
  /** Dust and grit shaken from the walls all around the arena. */
  crumble(share: number) {
    this.ringOf(this.some(Math.round(120 * share)), (c, s, r) => { const far = 11.5 + r * 6, y = -1 + r * 3.4 + Math.random() * 2; this.dot(Math.random() < 0.3 ? 'spark' : 'dust', ['#e9c3a6', '#cfa58c', '#fff1dc'], 0.34, 1.7, [c * far, y, s * far], [-c * 0.7, -0.3 - Math.random(), -s * 0.7]) })
  }
  landing(x: number, z: number) {
    this.ringOf(40, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6', '#fff'], 0.17, 0.6, [x + c * 0.3, 0.12, z + s * 0.3], [c * (2.2 + r), 0.5 * r, s * (2.2 + r)]))
  }
  capture(x: number, z: number, white: boolean) {
    this.ringOf(90, (c, s, r) => this.dot('spark', ['#ffd76a', '#ffb13b', '#fff3c4'], 0.055, 1.2, [x, 0.5 + r * 0.4, z], [c * (1 + r * 2.6), 1.4 + Math.random() * 3, s * (1 + r * 2.6)]))
    this.ringOf(60, (c, s, r) => this.dot('dust', white ? ['#fff', '#f0dfd2'] : ['#5a5666', '#38343f'], 0.2, 0.9, [x + c * 0.2, 0.2 + r * 0.7, z + s * 0.2], [c * (1 + r), 0.7 * r, s * (1 + r)]))
    // What is left of the piece rises as motes while its shards fall.
    this.ringOf(70, (c, s, r) => this.dot('light', white ? ['#fff6cf', '#ffe08a', '#fff'] : ['#ff6b4a', '#c05bff', '#ffb27a'], 0.07, 1.6, [x + c * 0.26 * r, Math.random() * 1.3, z + s * 0.26 * r], [c * 0.35, 0.4 + r, s * 0.35]))
    this.ringOf(44, (c, s, r) => {
      const i = this.emit(this.b, 'shard', x + c * 0.16, 0.15 + Math.random() * 1.2, z + s * 0.16, c * (0.7 + r * 1.9), 0.8 + Math.random() * 2.4, s * (0.7 + r * 1.9), 1.6)
      this.spin[i].set(Math.random() * 9, Math.random() * 9, Math.random() * 9)
      this.shards.setColorAt(i, new THREE.Color(i % 6 === 0 ? '#e3a534' : white ? '#f6f1ec' : '#35333d'))
    })
    this.shards.instanceColor!.needsUpdate = true
  }
  private around(kind: Kind, x: number, z: number, colors: string[], size: number, life: number, at: number[], v: number[]) {
    this.a.axis.set([x, z], this.dot(kind, colors, size, life, at, v) * 2)
  }
  /** Light winding up from the foot of a waking piece. */
  rise(x: number, z: number, colors: string[], n: number) {
    this.ringOf(this.some(n), (c, s, r) => this.around('mote', x, z, colors, 0.06, 1.1, [x + c * 0.42, 0.03 + r * 0.15, z + s * 0.42], [-s * 1.1, 0.5 + r * 1.1, c * 1.1]))
  }
  /** Motes flung out as the shape opens, then drawn back around it. */
  unfurl(x: number, z: number, colors: string[], n: number) {
    this.ringOf(this.some(n), (c, s, r) => this.around('mote', x, z, colors, 0.075, 0.9, [x + c * 0.25, 0.3 + r * 0.8, z + s * 0.25], [c * (1.4 + r * 2), 0.6 + r, s * (1.4 + r * 2)]))
  }
  trail(x: number, y: number, z: number, speed: THREE.Vector3, colors: string[]) {
    const j = () => (Math.random() - 0.5) * 0.5
    this.dot('ember', colors, 0.07, 0.9, [x + j() * 0.2, y + j() * 0.2, z + j() * 0.2], [speed.x * 0.25 + j(), speed.y * 0.2 + j(), speed.z * 0.25 + j()])
  }
  /** Motes called home from the air around, spiralling into the piece. */
  gather(x: number, z: number, colors: string[], n: number) {
    this.ringOf(this.some(n), (c, s, r) => this.around('home', x, z, colors, 0.06, 0.65, [x + c * (0.8 + r * 0.4), 0.2 + Math.random() * 1.5, z + s * (0.8 + r * 0.4)], [-s * 1.6, 0, c * 1.6]))
  }
  /** Hooves striking marble. */
  strike(x: number, z: number, colors: string[]) {
    this.ringOf(this.some(34), (c, s, r) => this.dot('spark', colors, 0.05, 0.9, [x + c * 0.3, 0.05, z + s * 0.3], [c * (1 + r * 2.2), 1.2 + Math.random() * 1.8, s * (1 + r * 2.2)]))
  }
  private some(n: number) { return this.a.n < 1000 ? Math.ceil(n / 2) : n }
  check(x: number, z: number) {
    this.ringOf(60, (c, s, r) => this.dot('light', ['#ff5a6e', '#ff9c7a'], 0.09, 0.8, [x + c * 0.46, 0.05 + r * 0.1, z + s * 0.46], [c * 0.1, 0.5 + r, s * 0.1]))
  }
  promotion(x: number, z: number) {
    this.ringOf(200, (c, s, r) => this.dot('light', ['#fff6cf', '#ffd76a', '#fff'], 0.08, 1.5, [x + c * 0.36 * Math.sqrt(r), Math.random() * 1.2, z + s * 0.36 * Math.sqrt(r)], [0, 0.8 + Math.random() * 1.6, 0]))
  }
  checkmate() {
    this.ringOf(400, (c, s, r) => this.dot('ember', ['#ffcf5a', '#ff8f6b', '#fff0c0', '#ff6f91'], 0.1, 3, [c * 5 * Math.sqrt(r), 2.5 + Math.random() * 3.5, s * 5 * Math.sqrt(r)], [(Math.random() - 0.5) * 1.4, 0, (Math.random() - 0.5) * 1.4]))
  }

  private step(p: Pool) {
    let any = false
    for (let i = 0; i < p.n; i++) {
      if (p.age[i] >= p.life[i]) continue
      any = true
      p.age[i] += STEP
      const k = KINDS[p.kind[i]], j = i * 3, { pos, vel } = p
      p.prev[j] = pos[j]; p.prev[j + 1] = pos[j + 1]; p.prev[j + 2] = pos[j + 2]
      vel[j + 1] -= k.gravity * STEP
      if (k.pull) {
        const dx = pos[j] - p.axis[i * 2], dz = pos[j + 2] - p.axis[i * 2 + 1], r = Math.hypot(dx, dz) + 0.05, swirl = k.swirl! / r
        vel[j] -= (dx * k.pull + dz * swirl * 0.4) * STEP; vel[j + 2] -= (dz * k.pull - dx * swirl * 0.4) * STEP
      }
      const drag = Math.exp(-k.drag * STEP)
      vel[j] *= drag; vel[j + 1] *= drag; vel[j + 2] *= drag
      pos[j] += vel[j] * STEP; pos[j + 1] += vel[j + 1] * STEP; pos[j + 2] += vel[j + 2] * STEP
      const onBoard = Math.abs(pos[j]) < 4.4 && Math.abs(pos[j + 2]) < 4.4
      if (k.bounce && onBoard && pos[j + 1] < 0.02 && vel[j + 1] < 0) {
        pos[j + 1] = 0.02; vel[j + 1] *= -k.bounce; vel[j] *= 0.7; vel[j + 2] *= 0.7
        if (Math.hypot(vel[j], vel[j + 1], vel[j + 2]) < 0.1) vel[j] = vel[j + 1] = vel[j + 2] = 0
      }
    }
    return any
  }

  update(delta: number, pixelsPerUnit: number) {
    if (this.quiet) return
    this.left += Math.min(delta, 0.25)
    let any = true
    while (this.left >= STEP) { any = this.step(this.a); any = this.step(this.b) || any; this.left -= STEP }
    const mix = this.left / STEP
    const { a, b } = this, g = this.points.geometry, out = g.attributes.position.array as Float32Array
    for (let i = 0; i < a.n; i++) {
      const t = a.life[i] ? a.age[i] / a.life[i] : 1
      this.alpha[i] = t >= 1 ? 0 : a.kind[i] === 'dust' ? 0.55 * (1 - t) : Math.min(1, (1 - t) * 2)
      for (let c = i * 3; c < i * 3 + 3; c++) out[c] = a.prev[c] + (a.pos[c] - a.prev[c]) * mix
    }
    for (const name of ['position', 'size', 'alpha', 'tint', 'shine']) g.attributes[name].needsUpdate = true
    ;(this.points.material as THREE.ShaderMaterial).uniforms.scale.value = pixelsPerUnit
    const o = new THREE.Object3D()
    for (let i = 0; i < b.n; i++) {
      const t = b.life[i] ? Math.min(1, b.age[i] / b.life[i]) : 1, j = i * 3
      o.position.set(b.prev[j] + (b.pos[j] - b.prev[j]) * mix, b.prev[j + 1] + (b.pos[j + 1] - b.prev[j + 1]) * mix, b.prev[j + 2] + (b.pos[j + 2] - b.prev[j + 2]) * mix)
      o.rotation.set(this.spin[i].x * b.age[i], this.spin[i].y * b.age[i], this.spin[i].z)
      o.scale.setScalar(t >= 1 ? 0 : Math.min(1, (1 - t) * 3) * (0.6 + (i % 5) * 0.18))
      o.updateMatrix(); this.shards.setMatrixAt(i, o.matrix)
    }
    this.shards.instanceMatrix.needsUpdate = true
    if (!any) this.quiet = true
  }
}
