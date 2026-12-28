import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { weather } from './ground'

/**
 * What the islands of the story are built from: stone, gold, wood and glowing glass that are gathered into one
 * mesh for each material, and leaves, which are small painted cards that face out of the tree they belong to.
 */
export type Stuff = 'stone' | 'gold' | 'rock' | 'wood' | 'cloth' | 'glow' | 'snow'
export type XYZ = [number, number, number]
export const rough = (seed: number) => { let s = (Math.abs(Math.floor(seed * 7919)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647 }

const plain = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o })
let made: Record<Stuff, THREE.Material> | undefined
function stuff() {
  if (made) return made
  made = {
    stone: plain({ roughness: 0.82 }), gold: plain({ roughness: 0.3, metalness: 0.78, emissive: '#6b3d08', emissiveIntensity: 0.35 }), rock: plain({ roughness: 0.96, flatShading: true }),
    wood: plain({ roughness: 0.9 }), cloth: plain({ roughness: 0.95, side: THREE.DoubleSide }), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), snow: plain({ roughness: 0.75, flatShading: true }),
  }
  weather(made.stone as THREE.MeshStandardMaterial, 'stone', 1.7, 0.45); weather(made.rock as THREE.MeshStandardMaterial, 'stone', 1.2, 1); weather(made.wood as THREE.MeshStandardMaterial, 'stone', 2.6, 0.8); weather(made.snow as THREE.MeshStandardMaterial, 'land', 1.4, 0.8)
  return made
}

// ---------------------------------------------------------------- leaves

/** Four small paintings: leaves, blossom, hanging ivy, and grass. White, so that every card has a colour of its own. */
function paintings() {
  const S = 512, H = S / 2, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, r = rough(3)
  const leaf = (x: number, y: number, a: number, long: number, wide: number, light: number) => {
    g.save(); g.translate(x, y); g.rotate(a)
    const f = g.createLinearGradient(0, -wide, 0, wide), k = Math.round(255 * light), l = Math.round(Math.min(255, 255 * light * 1.22)); f.addColorStop(0, `rgb(${l},${l},${l})`); f.addColorStop(0.5, `rgb(${k},${k},${k})`); f.addColorStop(1, `rgb(${k * 0.76},${k * 0.78},${k * 0.8})`)
    g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(long * 0.42, -wide, long, 0); g.quadraticCurveTo(long * 0.42, wide, 0, 0); g.fill()
    g.strokeStyle = `rgba(${l},${l},${l},.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(long * 0.9, 0); g.stroke(); g.restore()
  }
  for (let i = 0; i < 92; i++) { const k = i / 92, a = r() * 6.283, d = (1 - k) * 84 + r() * 14; leaf(H / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.5, 24 + r() * 14, 9 + r() * 5, 0.5 + 0.42 * k + r() * 0.1) }
  for (let i = 0; i < 46; i++) {
    const k = i / 46, a = r() * 6.283, d = (1 - k) * 90 + r() * 12, x = H * 1.5 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d, s = 9 + r() * 7, turn = r() * 6.283
    for (let p = 0; p < 5; p++) { const b = turn + p * 1.2566, l = Math.round(255 * (0.7 + 0.24 * k + r() * 0.06)); g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.ellipse(x + Math.cos(b) * s * 0.62, y + Math.sin(b) * s * 0.62, s * 0.62, s * 0.46, b, 0, 6.283); g.fill() }
    g.fillStyle = '#9b9b9b'; g.beginPath(); g.arc(x, y, s * 0.24, 0, 6.283); g.fill()
  }
  for (let q = 0; q < 5; q++) { const x0 = 34 + q * 47, long = 150 + r() * 95; for (let y = 4; y < long; y += 11) for (const s of [-1, 1]) leaf(x0 + Math.sin(y * 0.03 + q) * 9, H + y, s > 0 ? 0.5 : 2.6, 18 * (1 - (y / long) * 0.45) + r() * 5, 8, 0.6 + r() * 0.36) }
  for (let i = 0; i < 66; i++) { const x = H + 20 + r() * (H - 40), top = H + 40 + r() * 130 + Math.abs(x - H * 1.5) * 0.4, lean = (x - H * 1.5) * 0.45 + (r() - 0.5) * 40, l = Math.round(255 * (0.55 + r() * 0.45)); g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.moveTo(x - 4, S); g.quadraticCurveTo(x - 2, (S + top) / 2, Math.min(S - 4, Math.max(H + 4, x + lean)), top); g.quadraticCurveTo(x + 4, (S + top) / 2, x + 4, S); g.fill() }
  // The colour goes on under the edge, so that no dark rim shows from far away.
  const img = g.getImageData(0, 0, S, S), d = img.data
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) d[i] = d[i + 1] = d[i + 2] = 190
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), S, S, THREE.RGBAFormat); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}
/** Which painting is on a card. */
export const LEAF = 0, BLOOM = 1, IVY = 2, GRASS = 3
const TILE: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]]
/** The wind that all leaves share. */
export const wind = { value: 0 }
let green: THREE.MeshLambertMaterial | undefined, dim: THREE.MeshDepthMaterial | undefined
function leaves() {
  if (green) return [green, dim!] as const
  const map = paintings(), cut = (p: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, lit: boolean) => {
    p.uniforms.wind = wind
    p.vertexShader = p.vertexShader.replace('void main() {', 'attribute vec3 away; attribute vec2 tile; uniform float wind;\nvoid main() {')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(vMapUv.x, 1. - vMapUv.y) * .96 + .02 + tile) * .5;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(wind * 1.4 + instanceMatrix[3].x * 2.3 + instanceMatrix[3].z * 3.1 + away.y * 4.) * .05; transformed.y += sin(wind * 1.1 + instanceMatrix[3].z * 4.) * .025;')
    if (lit) p.vertexShader = p.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * away);')
  }
  green = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide }); green.customProgramCacheKey = () => 'story-leaves'
  green.onBeforeCompile = (p) => {
    cut(p, true)
    // Seen from both sides a leaf is lit as the tree is, and a little light comes through it.
    p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .10;')
  }
  dim = new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); dim.customProgramCacheKey = () => 'story-leaves-dim'; dim.onBeforeCompile = (p) => cut(p, false)
  return [green, dim] as const
}

const crowns = new WeakMap<THREE.Material, THREE.MeshLambertMaterial>()
/** The leaves of a tree from a file (scripts/leaves.mjs): the same painted sprigs, in the tree's own colours. Leaves do not shine, so the simplest light does, and that pays for the leaves behind leaves. */
export function crown(of: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  const was = crowns.get(of)
  if (was) return was
  const m = new THREE.MeshLambertMaterial({ name: of.name, color: of.color, vertexColors: of.vertexColors, map: leaves()[0].map, alphaTest: 0.42, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'story-crown'
  m.onBeforeCompile = (p) => {
    // The painting is a little darker than white, and from both sides a leaf is lit as the crown is.
    p.fragmentShader = p.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1.55;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  // A scene that changes the colour of its trees does so on a copy, which has to be painted as well.
  m.clone = () => crown(new THREE.MeshLambertMaterial({ name: m.name, color: m.color, vertexColors: m.vertexColors })) as ReturnType<typeof m.clone>
  crowns.set(of, m)
  return m
}

// ---------------------------------------------------------------- the kit

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Color(), B = new THREE.Color()
export interface Set { at?: XYZ; turn?: XYZ; size?: number | XYZ; /** The colour at its lower end, if that is another one. */ low?: string }

export class Kit {
  private solid = new Map<Stuff, THREE.BufferGeometry[]>()
  private cards: { m: THREE.Matrix4; away: XYZ; tile: number; color: THREE.Color }[] = []
  /** Everything that is added now stands in this place. */
  private base: THREE.Matrix4[] = [new THREE.Matrix4()]
  constructor(readonly random = rough(1)) {}
  within(o: Set, act: () => void) { this.base.push(this.base.at(-1)!.clone().multiply(this.matrix(o))); act(); this.base.pop() }
  private matrix({ at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Set) { return new THREE.Matrix4().compose(P.set(...at), Q.setFromEuler(E.set(...turn)), typeof size === 'number' ? S.setScalar(size) : S.set(...size)) }
  add(kind: Stuff, g: THREE.BufferGeometry, color: string, o: Set = {}) {
    const one = g.index ? g.toNonIndexed() : g.clone()
    one.applyMatrix4(this.matrix(o))
    for (const k of Object.keys(one.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'color' && color === '')) one.deleteAttribute(k)
    if (color) {
      one.computeBoundingBox(); const { min, max } = one.boundingBox!, p = one.attributes.position, out = new Float32Array(p.count * 3); A.set(color); B.set(o.low ?? color)
      for (let i = 0; i < p.count; i++) { const k = o.low ? (p.getY(i) - min.y) / Math.max(1e-6, max.y - min.y) : 1; out[i * 3] = B.r + (A.r - B.r) * k; out[i * 3 + 1] = B.g + (A.g - B.g) * k; out[i * 3 + 2] = B.b + (A.b - B.b) * k }
      one.setAttribute('color', new THREE.BufferAttribute(out, 3))
    }
    one.applyMatrix4(this.base.at(-1)!)
    // Something mirrored would show its inside.
    let all = this.solid.get(kind); if (!all) this.solid.set(kind, (all = [])); all.push(one)
  }
  box(kind: Stuff, color: string, w: number, h: number, d: number, at: XYZ, turn?: XYZ, low?: string) { this.add(kind, new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, { at, turn, low }) }
  /** A turned form: points are [radius, height]. */
  lathe(kind: Stuff, color: string, points: [number, number][], n: number, o: Set = {}) { this.add(kind, new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n), color, o) }
  ball(kind: Stuff, color: string, r: number, at: XYZ, n = 10) { this.add(kind, new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), color, { at }) }
  /** A tube along points. */
  tube(kind: Stuff, color: string, points: XYZ[], r: number, n = 6, closed = false, steps = points.length * 3) { this.add(kind, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), steps, r, n, closed), color) }

  /** One card of leaves at a place, lit from the direction `away` that it faces out of its tree. */
  card(tile: number, at: XYZ, size: number | [number, number], away: XYZ, color: THREE.Color, turn: XYZ) {
    const [w, h] = typeof size === 'number' ? [size, size] : size
    M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(w, h, 1)).premultiply(this.base.at(-1)!)
    this.cards.push({ m: M.clone(), away, tile, color: color.clone() })
  }
  /** A round heap of leaves, or of blossom with leaves in it. */
  heap(at: XYZ, r: number | XYZ, n: number, tint: string, o: { tile?: number; size?: number; deep?: string; also?: string; share?: number } = {}) {
    const rnd = this.random, [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r, mean = (rx + ry + rz) / 3, base = new THREE.Color(tint), deep = new THREE.Color(o.deep ?? tint), also = o.also && new THREE.Color(o.also), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + rnd() * 0.6, w = Math.sqrt(1 - y * y), d = 0.72 + 0.32 * rnd(), out: XYZ = [Math.cos(a) * w, y, Math.sin(a) * w], other = also && rnd() < (o.share ?? 0.3)
      if (y < -0.72) continue
      c.copy(other ? also : base); if (!other) c.lerp(deep, Math.max(0, 0.42 - y * 0.55) * (o.deep ? 1 : 0)); c.multiplyScalar((0.62 + 0.38 * smooth(y, -0.8, 0.6)) * (0.85 + 0.3 * rnd()))
      this.card(other ? LEAF : o.tile ?? LEAF, [at[0] + out[0] * rx * d, at[1] + out[1] * ry * d, at[2] + out[2] * rz * d], mean * (o.size ?? 1.25) * (0.8 + 0.4 * rnd()), norm([out[0], out[1] + 0.35, out[2]]), c, [(rnd() - 0.5) * 1.1 - y * 0.7, a * 0 + rnd() * 6.283, (rnd() - 0.5) * 1.2])
    }
  }
  /** A tree with a bent trunk, boughs, and a crown of several heaps. */
  tree(x: number, z: number, high: number, tint: string, deep: string, o: { tile?: number; wide?: number; also?: string; bark?: string; y?: number } = {}) {
    const r = this.random, wide = o.wide ?? 1, y = o.y ?? 0, lean = (r() - 0.5) * 0.16 * high, bark = o.bark ?? '#6a4a3a', turn = r() * 6.283, fork: XYZ = [x + lean, y + high * 0.44, z + lean * 0.4]
    this.trunk([[x, y - 0.03, z], [x + lean * 0.2, y + high * 0.2, z], fork], high * 0.052, high * 0.034, bark)
    const n = 5
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.283, d = high * (0.23 + 0.06 * r()) * wide, top: XYZ = [fork[0] + Math.cos(a) * d, y + high * (0.58 + 0.1 * r()), fork[2] + Math.sin(a) * d]
      this.trunk([fork, [(fork[0] + top[0]) / 2, (fork[1] + top[1]) / 2 - high * 0.02, (fork[2] + top[2]) / 2], top], high * 0.026, high * 0.01, bark)
      this.heap(top, [high * 0.2 * wide, high * 0.165, high * 0.2 * wide], 17, tint, { deep, tile: o.tile, also: o.also, share: 0.22 })
    }
    this.heap([fork[0], y + high * 0.8, fork[2]], [high * 0.23 * wide, high * 0.2, high * 0.23 * wide], 24, tint, { deep, tile: o.tile, also: o.also, share: 0.16 })
  }
  trunk(way: XYZ[], from: number, to: number, color: string) {
    const c = new THREE.CatmullRomCurve3(way.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 5, 1, 6), p = g.attributes.position, mid = new THREE.Vector3(), row = 7
    for (let i = 0; i < p.count; i++) { const k = Math.floor(i / row) / 5; c.getPointAt(k, mid); const w = from + (to - from) * k; p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * w, mid.y + (p.getY(i) - mid.y) * w, mid.z + (p.getZ(i) - mid.z) * w) }
    g.computeVertexNormals(); this.add('wood', g, color)
  }
  bush(x: number, z: number, r: number, tint: string, deep: string, flower?: string, o: { y?: number; share?: number } = {}) {
    const y = o.y ?? 0
    this.heap([x, y + r * 0.55, z], [r, r * 0.8, r], Math.round(20 + r * 12), tint, { deep, size: 1.1 })
    if (flower) this.heap([x, y + r * 0.6, z], [r * 1.06, r * 0.86, r * 1.06], Math.round((14 + r * 16) * (o.share ?? 1)), flower, { tile: BLOOM, size: 0.72 })
  }
  /** A fir. `snow` lies on its boughs. */
  fir(x: number, z: number, high: number, tint: string, snow?: string, y = 0) {
    const r = this.random, c = new THREE.Color(tint), w = snow && new THREE.Color(snow), k = new THREE.Color()
    this.trunk([[x, y - 0.02, z], [x, y + high * 0.5, z], [x, y + high * 0.95, z]], high * 0.035, high * 0.008, '#4d3a35')
    for (let i = 0; i < 6; i++) {
      const u = i / 6, q = high * 0.29 * (1 - u) + high * 0.03, at = y + high * (0.16 + u * 0.72)
      this.add(snow && i % 2 ? 'snow' : 'wood', new THREE.ConeGeometry(q * 0.86, high * 0.27, 9), k.copy(c).lerp(w || c, snow ? 0.25 + 0.6 * (i % 2) : u * 0.2).getStyle(), { at: [x, at + high * 0.1, z], turn: [0, r() * 6, 0] })
      for (let j = 0; j < 7; j++) { const a = (j / 7) * 6.283 + i * 0.5; k.copy(c).multiplyScalar(0.7 + 0.5 * r()); if (w && r() < 0.5) k.lerp(w, 0.8); this.card(IVY, [x + Math.cos(a) * q * 0.75, at + 0.01 * high, z + Math.sin(a) * q * 0.75], [q * 0.95, q * 1.1], norm([Math.cos(a), 0.7, Math.sin(a)]), k, [-0.9, Math.PI / 2 - a, 0]) }
    }
  }
  /** Blades of grass, with a flower here and there. */
  tuft(x: number, z: number, size: number, tint: THREE.Color, y = 0) { const a = this.random() * 3.14; for (const s of [0, 1.57]) this.card(GRASS, [x, y + size * 0.42, z], size, [0, 1, 0], tint, [0, a + s, 0]) }

  /** Makes the meshes. */
  build() {
    const g = new THREE.Group()
    for (const [kind, all] of this.solid) {
      const m = new THREE.Mesh(mergeGeometries(all)!, stuff()[kind]); m.name = kind; m.castShadow = kind !== 'glow' && kind !== 'gold'; m.receiveShadow = kind !== 'glow'; g.add(m)
      for (const x of all) x.dispose()
    }
    if (this.cards.length) {
      const [mat, dark] = leaves(), n = this.cards.length, q = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(q, mat, n), away = new Float32Array(n * 3), tile = new Float32Array(n * 2)
      this.cards.forEach((c, i) => { m.setMatrixAt(i, c.m); m.setColorAt(i, c.color); away.set(c.away, i * 3); tile.set(TILE[c.tile], i * 2) })
      q.setAttribute('away', new THREE.InstancedBufferAttribute(away, 3)); q.setAttribute('tile', new THREE.InstancedBufferAttribute(tile, 2))
      m.customDepthMaterial = dark; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.name = 'leaves'; g.add(m)
    }
    return g
  }
}
const norm = (v: XYZ): XYZ => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const { smoothstep: smooth } = THREE.MathUtils
