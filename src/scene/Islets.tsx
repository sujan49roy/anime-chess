import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ISLETS, type Islet } from '../characters'
import { calm } from '../settings'
import { block, instances, merge, plain } from './Arena'
import { crystal, pulse, weather } from './materials'
import { bob, live } from './stage'

type Court = 'light' | 'dark'
type Stuff = 'rock' | 'stone' | 'gold' | 'leaf' | 'gem'
const TAU = Math.PI * 2
const rnd = (n: number, k = 0) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

/** Collects everything one court stands on, sorted by what it is made of, so each court is only a few draws. */
class Mason {
  private parts: Record<Stuff, THREE.BufferGeometry[]> = { rock: [], stone: [], gold: [], leaf: [], gem: [] }
  private at = new THREE.Matrix4()
  constructor(readonly court: Court) {}
  /** Everything added next stands here, turned to face `turn`. */
  move(x: number, y: number, z: number, turn: number) { this.at.makeRotationY(turn).setPosition(x, y, z); return this }
  add(stuff: Stuff, g: THREE.BufferGeometry, color: string, tone: (y: number) => number = () => 1) {
    const n = plain(g), p = n.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(color)
    if (n.attributes.color) n.deleteAttribute('color')
    for (let i = 0; i < p.count; i++) { const t = tone(p.getY(i)); c.set([k.r * t, k.g * t, k.b * t], i * 3) }
    n.setAttribute('color', new THREE.BufferAttribute(c, 3))
    this.parts[stuff].push(n.applyMatrix4(this.at))
    return this
  }
  build() {
    const stone = { roughness: 0.88, vertexColors: true, envMapIntensity: 0.7 }
    const looks: Record<Stuff, THREE.Material> = {
      rock: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), { carving: 'rock', scale: 0.12, haze: 0.62, glow: 1.6 }),
      stone: weather(new THREE.MeshStandardMaterial(stone), { carving: 'stone', depth: 0.7, scale: 0.12, haze: 0.6 }),
      gold: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 1, envMapIntensity: 1.3 }), { carving: 'gold', haze: 0.5 }),
      leaf: weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }), { haze: 0.6 }),
      gem: this.court === 'light' ? crystal('#ffc65c', '#ff8a1e') : crystal('#9a5cff', '#7a1fe0'),
    }
    const group = new THREE.Group()
    for (const k of Object.keys(looks) as Stuff[]) if (this.parts[k].length) {
      const m = new THREE.Mesh(mergeGeometries(this.parts[k])!, looks[k])
      m.matrixAutoUpdate = false
      group.add(m)
    }
    return group
  }
}

/** A broken slab of ground hanging in the air, `r` wide, with splinters of rock underneath. */
function slab(r: number, deep: number, seed: number) {
  const S = 30, rows: [number, number][] = [[1, 0], [1.05, 0.35], [1, 1.1], [0.82, 1.5], [0.86, 2.6], [0.62, 3.4], [0.6, 4.8], [0.32, 6], [0.24, 7.8], [0.001, 10]]
  const at = (i: number, j: number) => {
    const n = i % S, a = (n / S) * TAU, [k, d] = rows[j], rough = Math.min(1, j / 2)
    const w = 1 + Math.sin(a * 3 + seed) * 0.09 + Math.sin(a * 7 + seed * 2.3) * 0.05 + (rnd(n + seed * 9, j) - 0.5) * 0.24 * rough
    // Some sides hang down in long points.
    const hang = 1 + (rnd(Math.floor(n / 4) + seed * 5) - 0.35) * 0.9 * rough
    return [Math.cos(a) * r * k * w, -(d / 10) * deep * hang, Math.sin(a) * r * k * w]
  }
  const p: number[] = []
  for (let i = 0; i < S; i++) {
    p.push(0, 0, 0, ...at(i + 1, 0), ...at(i, 0))
    for (let j = 0; j < rows.length - 1; j++) p.push(...at(i, j), ...at(i + 1, j), ...at(i, j + 1), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j + 1))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.computeVertexNormals()
  return g
}
const drum = (r: number, h: number, y: number, sides = 20) => new THREE.CylinderGeometry(r, r + 0.12, h, sides).translate(0, y + h / 2, 0)
/** A column, whole or snapped off at `h`. */
function column(x: number, z: number, h: number, broken = false) {
  const list = [block(1.15, 0.3, 1.15).translate(x, 0.15, z), new THREE.CylinderGeometry(0.4, 0.48, h, 10).translate(x, 0.3 + h / 2, z)]
  if (broken) list.push(new THREE.CylinderGeometry(0.25, 0.41, 0.4, 7).rotateZ(0.3).translate(x + 0.08, h + 0.35, z))
  else list.push(new THREE.CylinderGeometry(0.62, 0.42, 0.35, 10).translate(x, h + 0.45, z), block(1.3, 0.28, 1.3).translate(x, h + 0.75, z))
  return merge(list)
}
/** A round arch of cut stones. `gone` leaves out that share of them from one side. */
function arch(width: number, h: number, thick: number, gone = 0) {
  const r = width / 2, list = [block(thick, h, thick * 1.1).translate(-r, h / 2, 0), block(thick * 1.3, 0.35, thick * 1.4).translate(-r, h, 0)], n = 13
  const rest = gone ? h * 0.55 : h
  list.push(block(thick, rest, thick * 1.1).translate(r, rest / 2, 0))
  if (!gone) list.push(block(thick * 1.3, 0.35, thick * 1.4).translate(r, h, 0))
  for (let i = 0; i < n * (1 - gone); i++) { const a = Math.PI - ((i + 0.5) / n) * Math.PI; list.push(block((Math.PI * r) / n + 0.12, thick * 0.95, thick).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * r, h + 0.17 + Math.sin(a) * r, 0)) }
  return merge(list)
}
function temple(scale: number) {
  const stone: THREE.BufferGeometry[] = [0, 1, 2].map((i) => block(6.6 - i * 0.5, 0.3, 9.2 - i * 0.5).translate(0, i * 0.3 + 0.15, 0))
  for (const x of [-2.3, -0.77, 0.77, 2.3]) for (const z of [-3.6, 3.6]) stone.push(new THREE.CylinderGeometry(0.27, 0.33, 3.6, 8).translate(x, 2.7, z))
  for (const x of [-2.3, 2.3]) for (const z of [-1.8, 0, 1.8]) stone.push(new THREE.CylinderGeometry(0.27, 0.33, 3.6, 8).translate(x, 2.7, z))
  stone.push(block(2.6, 3.4, 5).translate(0, 2.6, 0), block(5.9, 0.5, 8.6).translate(0, 4.7, 0))
  const gable = (w: number, h: number, d: number) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false }).translate(0, 4.95, -d / 2)
  return { stone: merge([...stone, gable(3, 1.5, 9.04)]).scale(scale, scale, scale), roof: merge([new THREE.BoxGeometry(3.75, 0.22, 9.4).translate(1.72, 0, 0).rotateZ(-0.47).translate(0, 6.62, 0), new THREE.BoxGeometry(3.75, 0.22, 9.4).translate(-1.72, 0, 0).rotateZ(0.47).translate(0, 6.62, 0)]).scale(scale, scale, scale) }
}
/** A corner of a fallen fortress: thick walls with battlements, one end torn away. */
function fort() {
  const list: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) { const h = [5.6, 5.6, 5.2, 4.4, 3.4, 2, 0.9][i]; list.push(block(1.5, h, 1.5, 0.08).translate(-4.4 + i * 1.5, h / 2, 0)); if (i < 3) list.push(block(0.8, 0.9, 1.2, 0.08).translate(-4.4 + i * 1.5, h + 0.45, 0)) }
  list.push(new THREE.CylinderGeometry(1.75, 1.95, 7.6, 12).translate(-5.6, 3.8, 0.4), new THREE.CylinderGeometry(2.1, 1.8, 0.6, 12).translate(-5.6, 7.7, 0.4))
  for (let i = 0; i < 7; i++) if (i !== 2) list.push(block(0.75, 0.95, 0.55, 0.06).translate(0, 8.4, 1.75).rotateY((i / 7) * TAU).translate(-5.6, 0, 0.4))
  return merge(list)
}
const shard = (h: number, r: number) => merge([new THREE.CylinderGeometry(r * 0.78, r, h * 0.72, 6).translate(0, h * 0.36, 0), new THREE.ConeGeometry(r * 0.78, h * 0.28, 6).translate(0, h * 0.86, 0)])

/** Builds the ground under one group of characters, with whatever tells what they do there. */
function furnish(m: Mason, it: Islet, seed: number) {
  const { at: [x, y, z], r, set } = it, light = m.court === 'light'
  const marble = light ? '#f6e6d2' : '#7d6a86', trim = light ? '#e6c078' : '#c49a5c', soil = light ? '#c7a793' : '#6d5270'
  // The back of every islet looks away from the arena.
  const back = Math.atan2(x, z)
  m.move(x, y, z, seed * 1.7).add('rock', slab(r, r * 1.05, seed), soil, (h) => 0.72 + 0.28 * Math.min(1, Math.max(0, 1 + h / r)))
  m.move(x, y, z, back)
  const rubble = (n: number) => { for (let i = 0; i < n; i++) { const a = rnd(seed, i) * TAU, d = r * (0.62 + rnd(i, seed) * 0.26), k = 0.5 + rnd(i + 3, seed) * 0.8; m.add('stone', block(1.2 * k, 0.7 * k, 0.9 * k, 0.08).rotateY(a * 3).translate(Math.cos(a) * d, 0.3 * k, Math.sin(a) * d), marble) } }
  if (set === 'throne') {
    m.add('stone', merge([drum(r * 0.74, 0.45, 0), drum(r * 0.62, 0.45, 0.45), drum(r * 0.5, 0.4, 0.9)]), marble, (h) => 0.8 + h * 0.15)
    m.add('gold', merge([0.74, 0.62, 0.5].map((k, i) => new THREE.TorusGeometry(r * k + 0.03, 0.09, 5, 40).rotateX(Math.PI / 2).translate(0, [0.44, 0.89, 1.28][i], 0))), trim)
    m.add('stone', arch(r * 0.98, r * 0.92, 1, light ? 0 : 0.34).translate(0, 0.2, r * 0.56), marble)
    m.add('gold', new THREE.OctahedronGeometry(0.75).scale(1, 1.5, 0.7).translate(light ? 0 : -r * 0.49, light ? r * 1.5 : r * 1.12, r * 0.56), trim)
    for (const k of [-1, 1]) m.add('stone', column(k * r * 0.76, r * 0.18, 4.4, k > 0 !== light), marble)
    rubble(3)
  } else if (set === 'circle') {
    m.add('stone', merge([drum(r * 0.8, 0.35, 0, 8), drum(r * 0.68, 0.3, 0.35, 8)]), marble)
    m.add('gold', merge([0.8, 0.68].map((k, i) => new THREE.TorusGeometry(r * k + 0.03, 0.09, 4, 8).rotateX(Math.PI / 2).rotateY(TAU / 16).translate(0, [0.36, 0.66][i], 0))), trim)
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.12 + i * 0.19), h = [6, 6, 6, 3.4, 1.8][i]; m.add('stone', column(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, h, i > 2), marble) }
    m.add('stone', merge([0, 1].map((i) => { const a = Math.PI * (0.215 + i * 0.19); return block(r * 0.5, 0.6, 1).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * r * 0.8, 7.1, Math.sin(a) * r * 0.8) })), marble)
  } else if (set === 'temple') {
    const t = temple(light ? 1.15 : 1)
    if (light) m.add('stone', t.stone.translate(r * 0.1, 0, r * 0.36), marble).add('gold', t.roof.translate(r * 0.1, 0, r * 0.36), trim)
    else {
      // The dark side's temple has lost its roof and burns no lamps.
      for (let i = 0; i < 6; i++) m.add('stone', column(-r * 0.5 + (i % 3) * r * 0.42, r * (i < 3 ? 0.66 : 0.3), [6.4, 6.4, 6.4, 5, 2.6, 1.4][i], i > 3), marble)
      m.add('stone', block(r * 1.02, 0.7, 1.2).translate(-r * 0.08, 7.5, r * 0.66), marble)
    }
    m.add('stone', merge([block(r * 0.9, 0.3, r * 0.7).translate(0, 0.12, -r * 0.4), block(r * 0.7, 0.3, r * 0.5).translate(0, 0.4, -r * 0.4)]), marble)
    rubble(3)
  } else if (set === 'fort') {
    m.add('stone', fort().translate(0, 0, r * 0.42), marble, (h) => 0.75 + Math.min(0.25, h * 0.06))
    m.add('gold', new THREE.ConeGeometry(0.2, 1.4, 6).translate(-5.6, 9.2, r * 0.42 + 0.4), trim)
    rubble(6)
  } else if (set === 'camp') {
    m.add('stone', merge([block(r * 1.15, 0.35, r * 0.95).translate(0, 0.1, -r * 0.08), ...[-1, 0, 1].map((k) => block(1.7, 1.5 - Math.abs(k) * 0.4, 0.8, 0.1).translate(k * r * 0.5, 0.8, r * 0.58))]), marble)
    for (const k of [-1, 1]) m.add('gold', merge([new THREE.CylinderGeometry(0.08, 0.08, 6.5, 5).translate(k * r * 0.72, 3.2, r * 0.3), new THREE.ConeGeometry(0.22, 0.7, 5).translate(k * r * 0.72, 6.8, r * 0.3)]), trim)
    rubble(3)
  } else if (set === 'ruin') {
    m.add('stone', arch(r * 0.75, r * 0.6, 0.85, 0.4).translate(-r * 0.18, 0, r * 0.52), marble).add('stone', column(r * 0.55, r * 0.35, 2.4, true), marble)
    rubble(4)
  } else rubble(3)
  // Leaves and white blossom in Whitehaven, amethyst in the dark.
  if (light) for (let i = 0; i < 9; i++) {
    const a = rnd(seed + 2, i) * TAU, d = r * (0.8 + rnd(i, seed + 5) * 0.16), k = 0.55 + rnd(i, seed) * 0.75
    const tuft = merge([0, 1, 2, 3].map((n) => new THREE.IcosahedronGeometry(0.6 * k, 0).scale(1, 0.7, 1).translate((rnd(n, i) - 0.5) * 1.5 * k, (n % 2) * 0.35 * k - (n === 3 ? 0.9 * k : 0), (rnd(i, n) - 0.5) * 1.5 * k)))
    m.add('leaf', tuft.translate(Math.cos(a) * d, 0.25, Math.sin(a) * d), i % 3 ? '#8fa865' : '#a9b978', (h) => 0.8 + h * 0.2)
    m.add('leaf', merge([0, 1, 2].map((n) => new THREE.OctahedronGeometry(0.17 * k).translate((rnd(n, i + 9) - 0.5) * 1.5 * k, 0.55 * k, (rnd(i + 9, n) - 0.5) * 1.5 * k))).translate(Math.cos(a) * d, 0.3, Math.sin(a) * d), '#fff4f2')
  }
  for (let i = 0; i < (light ? 3 : 7); i++) {
    const a = rnd(seed + 7, i) * TAU, under = light || i % 2 === 0, d = r * (under ? 0.86 : 0.84), h = (under ? 2.2 : 1.5) * (0.7 + rnd(i, seed + 1) * 0.8)
    for (const k of [-1, 0, 1]) m.add('gem', shard(h * (k ? 0.62 : 1), h * 0.15).rotateX(under ? Math.PI * 0.72 : 0.25).rotateZ(k * 0.45).rotateY(-a + Math.PI / 2 + k * 0.4).translate(Math.cos(a) * d, under ? -0.12 * r : 0.05, Math.sin(a) * d), light ? '#ffc65c' : '#9a5cff')
  }
}

/** Far islands, almost lost in the haze: little temples among the light, burning spires in the dark. */
function distance() {
  const group = new THREE.Group()
  for (const court of ['light', 'dark'] as const) {
    const s = court === 'light' ? 1 : -1, spots: THREE.Matrix4[] = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.7 + rnd(i, s + 3) * 0.2, d = 98 + rnd(i + 20, s) * 46, k = 0.9 + rnd(i, s + 7) * 0.8
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, -22 + rnd(i + 5, s) * 50, Math.cos(a) * d * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 2, 0)), new THREE.Vector3(k, k, k)))
    }
    // A second, wider ring of greater islands, above and below, for those who fly out to them.
    for (let i = 0; i < 16; i++) {
      const a = (rnd(i, s + 11) - 0.5) * 3, d = 185 + rnd(i + 30, s) * 130, k = 2 + rnd(i, s + 13) * 2.6
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, -95 + rnd(i + 9, s) * 200, Math.cos(a) * d * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 2.4, 0)), new THREE.Vector3(k, k, k)))
    }
    // Nothing hangs in front of the gods: see Gods.tsx.
    const clear = spots.filter((m) => { const x = m.elements[12], z = m.elements[14]; return ![[136, 66], [136, -66], [66, 156], [-66, -156]].some(([a, b]) => { const long = Math.hypot(a, b), along = (x * a + z * b) / long; return along > 0 && along < long + 40 && Math.abs(x * b - z * a) / long < 46 }) })
    spots.splice(0, Infinity, ...clear)
    const m = new Mason(court), light = court === 'light'
    m.move(0, 0, 0, 0).add('rock', slab(6, 7, s * 3), light ? '#c0a59c' : '#5c4266')
    if (light) { const t = temple(0.75); m.add('stone', t.stone, '#fff0dd').add('gold', t.roof, '#e6c078') }
    else m.add('rock', merge([[0, 0, 1.3, 13], [1.7, 0.6, 0.8, 7], [-1.6, -0.8, 0.9, 8.5], [0.4, -1.8, 0.6, 5]].map(([x, z, r, h]) => new THREE.ConeGeometry(r, h, 5).rotateY(x * 2).translate(x, h / 2, z))), '#3b2848')
    for (const part of m.build().children as THREE.Mesh[]) group.add(instances(part.geometry, part.material as THREE.Material, spots, false))
    if (!light) group.add(instances(new THREE.TorusGeometry(2.7, 0.13, 4, 24).rotateX(Math.PI / 2).translate(0, 1.6, 0), new THREE.MeshBasicMaterial({ color: '#ff7a3a', toneMapped: false }), spots, false))
  }
  for (const o of group.children) o.receiveShadow = false
  return group
}

/** Threads of light that tie the floating rocks to the arena: gold on one side, violet on the other. */
function streams() {
  const list: THREE.BufferGeometry[] = []
  ISLETS.filter((i) => i.stream).forEach(({ at: [x, y, z] }, i) => {
    const s = Math.sign(z), a = Math.atan2(x, z), end = new THREE.Vector3(Math.sin(a) * 16, -7, Math.cos(a) * 14), from = new THREE.Vector3(x, y - 4, z)
    for (const k of [i % 2 ? 1 : -1]) {
      const mid = from.clone().lerp(end, 0.5).add(new THREE.Vector3(k * 11 * Math.cos(a), -9 - (i % 3) * 3, k * 11 * Math.sin(a)))
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, from.clone().lerp(mid, 0.5).add(new THREE.Vector3(0, k * 2.5, 0)), mid, end]), 40, 0.17, 4), side = new Float32Array(g.attributes.position.count).fill(s)
      g.setAttribute('side', new THREE.BufferAttribute(side, 1))
      list.push(g)
    }
  })
  const m = new THREE.Mesh(mergeGeometries(list), new THREE.ShaderMaterial({
    uniforms: { clock: pulse }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float side; varying float s; varying vec2 vUv; void main(){ s = side; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float clock; varying float s; varying vec2 vUv; void main(){
      float f = fract(vUv.x * 2.2 - clock * .13), run = smoothstep(0., .5, f) * smoothstep(1., .72, f); float ends = smoothstep(0., .12, vUv.x) * smoothstep(1., .85, vUv.x);
      gl_FragColor = vec4(mix(vec3(.62, .26, 1.), vec3(1., .72, .30), step(0., s)) * (.10 + .62 * run) * ends, 1.); }`,
  }))
  m.renderOrder = 3
  return m
}

/** The ground the two courts stand on, and the ruins of the war between them. */
export function Islets() {
  const { group, courts, threads } = useMemo(() => {
    const group = new THREE.Group(), courts = (['light', 'dark'] as const).map((court) => {
      const m = new Mason(court)
      ISLETS.forEach((it, i) => { if (it.at[2] > 0 === (court === 'light')) furnish(m, it, i + 1) })
      return m.build()
    }), threads = streams()
    group.add(...courts, threads, distance())
    return { group, courts, threads }
  }, [])
  useFrame(({ clock }) => {
    const t = calm() ? 0 : clock.elapsedTime
    courts.forEach((c, i) => { c.position.y = bob(t, i ? -1 : 1); c.updateMatrix() })
    threads.visible = live.level < 2
  })
  return <primitive object={group} />
}
