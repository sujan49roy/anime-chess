import * as THREE from 'three'
import { breathe } from '../pace'
import { weather } from './ground'
import { BLOOM, IVY, Kit, LEAF, rough, type XYZ } from './kit'

/**
 * The islands of the story universe: land with an edge of carved stone and gold, bare rock hanging below it with
 * violet light in its cracks, and on top of it a small world in the colours of the story that is told there.
 */
const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils, TAU = Math.PI * 2
/** Half the length and half the depth of an island. */
export const LONG = 3, DEEP = 2.25

/** How an island looks. `royal` ones have a carved edge, the others end in bare rock. */
export interface Kind { land: string; high: string; deep: string; /** Colour of the rock below. */ rock?: string; edge: 'royal' | 'raw' | 'ice'; stone?: string; /** Built of dark stone, for the last places of the Black King. */ dark?: boolean; cracks?: string; paving?: string; /** Draws paths and squares onto the land, in lengths of the island. */ draw?: (g: CanvasRenderingContext2D) => void; dress?: (k: Kit, i: Isle) => void; /** How large its small place from the files is, if it has one. */ mini?: number }

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
const table = Float32Array.from({ length: 4096 }, (_, i) => hash(i, 3, 7)), quick = (x: number, y: number, z: number) => table[(Math.imul(x, 1619) ^ Math.imul(y, 31337) ^ Math.imul(z, 6971)) & 4095]
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (v: number) => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j), w = f(z - k)
  const row = (b: number, c: number) => lerp(quick(i, j + b, k + c), quick(i + 1, j + b, k + c), u)
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w)
}
const cloudy = (x: number, y: number, seed: number) => noise(x * 0.8 + y * 0.6 + seed, y * 0.8 - x * 0.6, seed) * 0.55 + noise(x * 2.3 + seed, y * 2.3, seed * 2) * 0.29 + noise(x * 5.1, y * 5.1 + seed, seed) * 0.16
const ridge = (x: number, y: number, s: number) => { let v = 0, a = 0.55, f = 1; for (let i = 0; i < 4; i++) { v += a * (1 - Math.abs(2 * noise(x * f + s, y * f - s, s + i) - 1)); f *= 2.1; a *= 0.5 } return v }

/** The ground from above, painted once. */
function painted(kind: Kind, seed: number) {
  const N = 384, c = document.createElement('canvas'); c.width = c.height = N
  const g = c.getContext('2d')!, img = g.createImageData(N, N), [land, high, deep, hot] = [kind.land, kind.high, kind.deep, kind.cracks ?? '#fff'].map((x) => { const k = parseInt(x.slice(1), 16); return [k >> 16, (k >> 8) & 255, k & 255] }), out = [0, 0, 0]
  const blend = (to: number[], k: number) => { for (let i = 0; i < 3; i++) out[i] += (to[i] - out[i]) * k }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = (x / N) * 2 - 1, b = (y / N) * 2 - 1, n = cloudy(a * 3.4, b * 2.6, seed)
    for (let i = 0; i < 3; i++) out[i] = land[i]
    blend(high, smooth(n, 0.44, 0.7) * 0.75); blend(deep, smooth(0.5 - n, 0.0, 0.2) * 0.6)
    if (kind.cracks) blend(hot, Math.max(0, 1 - Math.abs(n - 0.5) * 60) * 0.55)
    const at = (y * N + x) * 4; img.data[at] = out[0]; img.data[at + 1] = out[1]; img.data[at + 2] = out[2]; img.data[at + 3] = 255
  }
  g.putImageData(img, 0, 0)
  if (kind.draw) { g.translate(N / 2, N / 2); g.scale(N / 2 / LONG, N / 2 / DEEP); g.lineCap = g.lineJoin = 'round'; kind.draw(g) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

export class Isle {
  readonly group = new THREE.Group()
  /** Where small fires burn, and where something from the files stands. */
  readonly fires: XYZ[] = []; readonly things: { name: string; at: XYZ; size: number; float?: boolean }[] = []
  /** `gates` are the directions in which the golden path arrives and leaves. */
  constructor(readonly kind: Kind, readonly seed: number, readonly gates: number[] = []) {}
  /** Whether a direction is free of the golden path. */
  clear(a: number, wide = 0.2) { return !this.gates.some((g) => Math.cos(a - g) > Math.cos(wide)) }
  /** How far out its edge is in one direction, against the plain oval. */
  reach(a: number) { const s = this.seed; return 0.98 + 0.035 * Math.sin(a * 3 + s) + 0.028 * Math.sin(a * 5 + s * 2.3) + (this.kind.edge === 'royal' ? 0 : 0.05 * Math.sin(a * 9 + s) + 0.03 * Math.sin(a * 17 + s * 3)) }
  /** A place on the land: `d` is 0 in the middle and 1 at the edge. */
  spot(a: number, d: number, y = 0): XYZ { const r = this.reach(a) * d; return [Math.cos(a) * r * LONG, y, Math.sin(a) * r * DEEP] }
  /** How deep the rock reaches below a place. */
  private below(a: number, d: number) {
    const [x, , z] = this.spot(a, d), s = this.seed, r = ridge(x * 0.62, z * 0.62, s), mid = Math.hypot(x - 0.5 * Math.sin(s), (z - 0.2) * 1.25) / LONG
    return 0.16 + (1 - d ** 2.6) * (0.5 + 1.15 * r * r + 1.35 * Math.max(0, 1 - mid * 1.5) ** 1.4 + 0.35 * noise(x * 2.4, z * 2.4, s))
  }
  /** Built in steps, a little in every frame. */
  async build() {
    await breathe()
    const { kind, seed, group } = this, kit = new Kit(rough(seed + 3)), royal = kind.edge === 'royal', inner = royal ? 0.895 : 0.97, N = 96
    // The land.
    const p: number[] = [0, 0, 0], uv: number[] = [0.5, 0.5], idx: number[] = [], rows = [0.35, 0.7, inner]
    for (const [j, d] of rows.entries()) for (let i = 0; i <= N; i++) { const [x, , z] = this.spot((i / N) * TAU, d); p.push(x, j === 2 && !royal ? -0.03 : 0, z); uv.push(0.5 + x / LONG / 2, 0.5 - z / DEEP / 2) }
    for (let i = 0; i < N; i++) { idx.push(0, 2 + i, 1 + i); for (const j of [0, 1]) { const a = 1 + j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } }
    const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); land.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); land.setIndex(idx); land.computeVertexNormals()
    const soil = new THREE.MeshStandardMaterial({ map: painted(kind, seed), roughness: 0.95 }); weather(soil, 'land', 1.3)
    const top = new THREE.Mesh(land, soil); top.receiveShadow = true; group.add(top); await breathe()
    this.rock(kit, royal ? 0.93 : 1); await breathe()
    if (royal) this.edge(kit)
    else this.crust(kit)
    await breathe(); kind.dress?.(kit, this)
    await breathe(); group.add(kit.build())
    return this
  }
  /** Rock like a mountain turned upside down. */
  private rock(kit: Kit, wide: number) {
    const N = 104, R = 20, p: number[] = [], c: number[] = [], idx: number[] = [], ice = this.kind.edge === 'ice', dark = new THREE.Color(this.kind.rock ?? '#2b2536'), light = new THREE.Color(this.kind.rock ?? '#2b2536').lerp(new THREE.Color(ice ? '#a9c4ee' : '#8a7f96'), ice ? 0.75 : 0.5), k = new THREE.Color()
    for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
      const a = (i / N) * TAU, d = Math.max(0.001, 1 - (j / R) ** 1.15), deep = j === 0 ? 0.04 : this.below(a, d), n = noise(Math.cos(a) * 5 + 9, deep * 2.6, Math.sin(a) * 5 + this.seed), q = d * wide * (1 + (n - 0.5) * 0.17 * smooth(deep, 0.1, 0.6)), [x, , z] = this.spot(a, q)
      p.push(x, -deep, z); k.copy(light).lerp(dark, clamp(smooth(deep, 0.1, 1.7) * 0.75 + (0.55 - n) * 1.1, 0, 1)).toArray(c, c.length)
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals()
    kit.add('rock', g, '')
    // Light in the rock: thin jagged threads that lie on it and branch.
    const r = rough(this.seed + 11), glow = this.kind.edge === 'ice' ? '#7fb6ff' : '#8f3dff', walk = (a: number, d: number, n: number, w: number, turn: number) => {
      const way: XYZ[] = []
      for (let i = 0; i < n; i++) { const y = this.below(a, d), [x, , z] = this.spot(a, d * wide * 1.03); way.push([x, -y - 0.012, z]); if (i > 1 && r() < 0.3 && w > 0.008) walk(a, d, 4, w * 0.6, turn + (r() < 0.5 ? 0.9 : -0.9)); const u = turn + (r() - 0.5) * 2.1; a += Math.cos(u) * 0.055; d = clamp(d - Math.sin(u) * 0.045, 0.1, 0.94) }
      const c = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < way.length; i++) c.add(new THREE.LineCurve3(new THREE.Vector3(...way[i - 1]), new THREE.Vector3(...way[i])))
      if (way.length > 1) kit.add('glow', new THREE.TubeGeometry(c as unknown as THREE.Curve<THREE.Vector3>, way.length * 2, w, 3), glow)
    }
    for (const a of [1.15, 2.05, 0.3, 3.4, 4.6, 5.5]) walk(a + r() * 0.4, 0.8 + r() * 0.12, 11, 0.011, 1.2 + r() * 0.6)
  }
  /** A band of carved stone between two lines of gold, that dips to a point at the front and on the other sides. */
  private edge(kit: Kit) {
    const N = 160, tips: [number, number][] = [[Math.PI / 2, 1], [-Math.PI / 2, 0.8], [0.12, 0.55], [Math.PI - 0.12, 0.55]], stone = this.kind.stone ?? '#cdbb9c'
    const dip = (a: number) => { let v = 0.15; for (const [t, k] of tips) { const d = Math.abs(THREE.MathUtils.euclideanModulo(a - t + Math.PI, TAU) - Math.PI), w = 0.62 * k; v = Math.max(v, 0.15 + 0.4 * k * Math.max(0, 1 - d / w) ** 2.3) } return v }
    const rows: ((a: number) => [number, number])[] = [() => [0.885, 0], () => [0.89, 0.05], () => [0.905, 0.066], () => [0.985, 0.066], () => [1, 0.045], () => [1, -0.01], (a) => [0.985, -0.03 - dip(a) * 0.15], (a) => [0.975, -dip(a) * 0.8], (a) => [0.95, -dip(a)], (a) => [0.88, -dip(a) + 0.02]]
    const p: number[] = [], idx: number[] = []
    for (const f of rows) for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, [d, y] = f(a), [x, , z] = this.spot(a, d); p.push(x, y, z) }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); kit.add('stone', g, stone)
    const line = (d: number, y: (a: number) => number, w: number) => kit.tube('gold', '#d9a441', Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU; return this.spot(a, d, y(a)) }), w, 4, true, 110)
    line(1.004, (a) => -dip(a) * 0.72 - 0.045, 0.021); line(1.002, () => 0.02, 0.013); line(0.898, () => 0.062, 0.009)
    // Scrolls that rise from the point, and a stone of light in it.
    for (const [t, k] of tips) {
      const at = (da: number, y: number, out = 1.012) => this.spot(t + da, out, y), low = -dip(t)
      for (const s of [-1, 1]) { kit.tube('gold', '#e3b04e', [at(0, low * 0.94), at(s * 0.05 * k, low * 0.5), at(s * 0.15 * k, low * 0.3), at(s * 0.3 * k, -0.075), at(s * 0.42 * k, -0.06)], 0.015, 5, false, 18); kit.tube('gold', '#e3b04e', [at(s * 0.02, -0.03), at(s * 0.07 * k, -0.09), at(s * 0.12 * k, -0.055), at(s * 0.1 * k, -0.02)], 0.011, 5, false, 12) }
      const [x, y, z] = at(0, low * 0.44, 1.022), turn = Math.atan2(Math.cos(t) / LONG, Math.sin(t) / DEEP)
      kit.add('gold', new THREE.OctahedronGeometry(1), '#f0c468', { at: [x, y, z], turn: [0, turn, 0], size: [0.095 * k, 0.15 * k, 0.035] }); kit.add('glow', new THREE.OctahedronGeometry(1), '#fff2cf', { at: this.spot(t, 1.034, low * 0.44), turn: [0, turn, 0], size: [0.045 * k, 0.08 * k, 0.03] })
    }
  }
  /** Boulders and shards along an edge that nobody has carved. */
  private crust(kit: Kit) {
    const r = rough(this.seed + 5), ice = this.kind.edge === 'ice', c = new THREE.Color(this.kind.rock ?? '#3a3148'), d = new THREE.Color(ice ? '#d3dded' : this.kind.high)
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU + r() * 0.1, s = 0.09 + r() * 0.13, at = this.spot(a, 0.965 + r() * 0.035, -0.03); kit.add(ice && r() < 0.7 ? 'snow' : 'rock', new THREE.IcosahedronGeometry(1, 0), c.clone().lerp(d, ice ? 0.8 : 0.1 + r() * 0.3).getStyle(), { at, turn: [r() * 3, r() * 3, r() * 3], size: [s * 1.3, s * (0.5 + r() * 0.5), s] }) }
  }

  // -------------------------------------------------------------- things that several islands have

  /** Ivy that hangs over the edge. */
  ivy(kit: Kit, all: number[], tint = '#4f7634') {
    const r = kit.random, c = new THREE.Color()
    for (const a of all) for (let i = 0; i < 8; i++) { const b = a + (r() - 0.5) * 0.26, [x, , z] = this.spot(b, 1.03), h = 0.16 + r() ** 2 * 0.62; c.set(tint).multiplyScalar(0.45 + r() * 0.5); kit.card(IVY, [x, 0.05 - h * 0.45, z], [0.2, h], [Math.cos(b), 0.5, Math.sin(b)], c, [0, Math.PI / 2 - b + (r() - 0.5) * 0.7, 0]); kit.card(LEAF, [x * 0.99, 0.06, z * 0.99], 0.2, [0, 1, 0], c, [-1 + r(), r() * 6, 0]) }
  }
  /** A balustrade along the edge, from one direction to another, with golden finials on its posts. */
  rail(kit: Kit, from: number, to: number, o: { d?: number; stone?: string; broken?: number; gold?: boolean } = {}) {
    // It opens where the golden path comes in.
    const gate = this.gates.flatMap((g) => [g - TAU, g, g + TAU]).find((g) => g > from - 0.09 && g < to + 0.09)
    if (gate !== undefined) { if (gate - 0.1 > from + 0.12) this.rail(kit, from, gate - 0.1, o); if (gate + 0.1 < to - 0.12) this.rail(kit, gate + 0.1, to, o); return }
    const d = o.d ?? 0.86, dark = this.kind.dark, stone = o.stone ?? (dark ? '#4b4462' : '#dccdb0'), cap = dark ? '#6d6588' : '#e8dcc4', low = new THREE.Color(stone).multiplyScalar(0.72).getStyle(), at = (a: number) => new THREE.Vector3(...this.spot(a, d)), r = kit.random
    let long = 0; for (let i = 0, was = at(from); i < 24; i++) { const q = at(lerp(from, to, (i + 1) / 24)); long += q.distanceTo(was); was = q }
    const n = Math.max(1, Math.round(long / 0.62)), whole = (i: number) => hash(i, this.seed, 4) >= (o.broken ?? 0)
    for (let i = 0; i <= n; i++) {
      const p = at(lerp(from, to, i / n)), end = i === 0 || i === n, h = whole(i) ? (end ? 0.36 : 0.3) : 0.12 + r() * 0.14, w = end ? 0.17 : 0.12
      const q = at(lerp(from, to, Math.min(1, (i + 0.5) / n))), turn = Math.atan2(q.x - p.x, q.z - p.z)
      kit.within({ at: [p.x, 0, p.z], turn: [0, turn, 0] }, () => {
        kit.box('stone', stone, w, h, w, [0, 0, 0], undefined, low); kit.box('stone', stone, w * 1.35, 0.045, w * 1.35, [0, 0, 0], undefined, low)
        if (!whole(i)) return
        kit.box('stone', cap, w * 1.35, 0.035, w * 1.35, [0, h, 0])
        if (o.gold !== false) { const s = end ? 1.25 : 0.85; kit.lathe('gold', '#e8b550', [[0.034, 0], [0.018, 0.018], [0.048, 0.045], [0.052, 0.068], [0.034, 0.1], [0.012, 0.118], [0.009, 0.15], [0, 0.165]].map(([x, y]) => [x * s, y * s]), 10, { at: [0, h + 0.035, 0] }) }
      })
      if (i === n || !whole(i) || !whole(i + 1)) continue
      const e = at(lerp(from, to, (i + 1) / n)), len = e.distanceTo(p) - 0.12, mid = p.clone().lerp(e, 0.5)
      kit.within({ at: [mid.x, 0, mid.z], turn: [0, Math.atan2(e.x - p.x, e.z - p.z), 0] }, () => {
        kit.box('stone', stone, 0.09, 0.035, len, [0, 0.02, 0], undefined, low); kit.box('stone', cap, 0.1, 0.035, len, [0, 0.225, 0])
        const m = Math.max(2, Math.round(len / 0.085))
        for (let k = 0; k < m; k++) kit.lathe('stone', stone, [[0.012, 0], [0.026, 0.05], [0.012, 0.11], [0.02, 0.17]], 6, { at: [0, 0.055, ((k + 0.5) / m - 0.5) * len], low })
      })
    }
  }
  /** Grass and small flowers over a part of the land. */
  meadow(kit: Kit, n: number, tint: string, keep: (x: number, z: number) => boolean, flowers: string[] = [], size = 0.17) {
    const r = kit.random, c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * 0.87, [x, , z] = this.spot(a, d); if (!keep(x, z)) continue
      kit.tuft(x, z, size * (0.7 + r() * 0.7), c.set(tint).multiplyScalar(0.75 + r() * 0.5))
      if (flowers.length && r() < 0.45) for (let q = 0; q < 3; q++) kit.card(BLOOM, [x + (r() - 0.5) * 0.25, 0.06 + r() * 0.06, z + (r() - 0.5) * 0.25], 0.09 + r() * 0.05, [0, 1, 0], c.set(flowers[Math.floor(r() * flowers.length)]), [-1.2 + r() * 0.8, r() * 6, 0])
    }
  }
}
