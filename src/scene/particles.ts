import * as THREE from 'three'
import { isSmall } from './stage'

/** Physics from the rulebook: gravity (units/s²), air drag (per second), share of speed kept on a bounce. */
const KINDS = {
  dust: { gravity: 0.5, drag: 3, bounce: 0 },
  spark: { gravity: 9.8, drag: 1, bounce: 0.5 },
  ember: { gravity: 0.8, drag: 2, bounce: 0 },
  light: { gravity: -1.5, drag: 1, bounce: 0 },
  shard: { gravity: 9.8, drag: 0.2, bounce: 0.35 },
}
type Kind = keyof typeof KINDS
const STEP = 1 / 60
const SHARDS = 60

interface Pool {
  n: number; next: number; pos: Float32Array; prev: Float32Array; vel: Float32Array
  age: Float32Array; life: Float32Array; kind: Kind[]
}
const pool = (n: number): Pool => ({
  n, next: 0, pos: new Float32Array(n * 3).fill(-999), prev: new Float32Array(n * 3).fill(-999), vel: new Float32Array(n * 3),
  age: new Float32Array(n), life: new Float32Array(n), kind: Array<Kind>(n).fill('dust'),
})

/** One pool made at load. When it is full, the oldest particles are reused first. */
export class Particles {
  readonly points: THREE.Points
  readonly shards: THREE.InstancedMesh
  private a: Pool
  private b = pool(SHARDS)
  private size: Float32Array
  private alpha: Float32Array
  private color: Float32Array
  private spin = Array.from({ length: SHARDS }, () => new THREE.Vector3())
  private left = 0
  private quiet = true

  constructor() {
    const n = isSmall() ? 500 : 2000
    this.a = pool(n)
    this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.color = new Float32Array(n * 3)
    const g = new THREE.BufferGeometry()
    const attr = (name: string, data: Float32Array, k: number) => g.setAttribute(name, new THREE.BufferAttribute(data, k).setUsage(THREE.DynamicDrawUsage))
    attr('position', new Float32Array(n * 3).fill(-999), 3); attr('size', this.size, 1); attr('alpha', this.alpha, 1); attr('tint', this.color, 3)
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size, alpha; attribute vec3 tint; uniform float scale; varying vec4 vc;
        void main(){ vc = vec4(tint, alpha); vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(64., size * scale / -m.z); }`,
      fragmentShader: `varying vec4 vc; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = vc.a * smoothstep(1., .35, r); if (a < .01) discard;
        gl_FragColor = vec4(vc.rgb, a);
        #include <colorspace_fragment>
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
  }
  private ringOf(n: number, fn: (cos: number, sin: number, r: number) => void) {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.3; fn(Math.cos(a), Math.sin(a), Math.random()) }
  }

  puff(x: number, z: number) {
    this.ringOf(15, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6'], 0.13, 0.4, [x + c * 0.28, 0.04, z + s * 0.28], [c * (0.5 + r), 0.35 * r, s * (0.5 + r)]))
  }
  landing(x: number, z: number) {
    this.ringOf(40, (c, s, r) => this.dot('dust', ['#fff1dc', '#e9c3a6', '#fff'], 0.17, 0.6, [x + c * 0.3, 0.05, z + s * 0.3], [c * (2.2 + r), 0.5 * r, s * (2.2 + r)]))
  }
  capture(x: number, z: number, white: boolean) {
    this.ringOf(90, (c, s, r) => this.dot('spark', ['#ffd76a', '#ffb13b', '#fff3c4'], 0.055, 1.2, [x, 0.5 + r * 0.4, z], [c * (1 + r * 2.6), 1.4 + Math.random() * 3, s * (1 + r * 2.6)]))
    this.ringOf(60, (c, s, r) => this.dot('dust', white ? ['#fff', '#f0dfd2'] : ['#5a5666', '#38343f'], 0.2, 0.9, [x + c * 0.2, 0.2 + r * 0.7, z + s * 0.2], [c * (1 + r), 0.7 * r, s * (1 + r)]))
    this.ringOf(20, (c, s, r) => {
      const i = this.emit(this.b, 'shard', x + c * 0.12, 0.2 + r * 0.9, z + s * 0.12, c * (0.8 + r * 1.4), 1 + Math.random() * 2, s * (0.8 + r * 1.4), 1.2)
      this.spin[i].set(Math.random() * 9, Math.random() * 9, Math.random() * 9)
      this.shards.setColorAt(i, new THREE.Color(i % 6 === 0 ? '#e3a534' : white ? '#f6f1ec' : '#35333d'))
    })
    this.shards.instanceColor!.needsUpdate = true
  }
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
    for (const name of ['position', 'size', 'alpha', 'tint']) g.attributes[name].needsUpdate = true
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
