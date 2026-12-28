import * as THREE from 'three'
import type { Actor, Point, Step } from './actor'
import { Flock, halo, Sparks } from './effects'
import type { Look, Stage } from './theatre'

/** Small things and helpers that the past of both kings is told with. */

const { smoothstep: smooth, lerp } = THREE.MathUtils, TAU = Math.PI * 2
export const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const matte = (color: string, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more })
const solid = <T extends THREE.Object3D>(o: T) => { o.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true }); return o }
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o }
/** 1 between two moments, with soft ends. */
export const during = (t: number, from: number, to: number, soft = 0.7) => smooth(t, from, from + soft) * (1 - smooth(t, to - soft, to))

// ---------------------------------------------------------------- light

/** The light on its way from one look to another. */
export function blend(s: Stage, a: Look, b: Look, k: number) {
  const mix = (x = 0, y = 0) => lerp(x, y, k), [pa, ia, ca] = a.sun, [pb, ib, cb] = b.sun
  s.exposure = mix(a.exposure ?? 1, b.exposure ?? 1); s.scene.environmentIntensity = mix(a.env ?? 0.35, b.env ?? 0.35)
  s.sun.position.set(mix(pa[0], pb[0]), mix(pa[1], pb[1]), mix(pa[2], pb[2])); s.sun.intensity = mix(ia, ib); s.sun.color.set(ca).lerp(TINT.set(cb), k)
  s.sky.color.set(a.sky[0]).lerp(TINT.set(b.sky[0]), k); s.sky.groundColor.set(a.sky[1]).lerp(TINT.set(b.sky[1]), k); s.sky.intensity = mix(a.sky[2], b.sky[2])
}
const TINT = new THREE.Color()
/** Colours some materials of a place for this scene only, such as the sky behind its windows. */
export function dye(s: Stage, place: THREE.Object3D, colors: Record<string, string>) {
  return Object.entries(colors).map(([name, color]) => { const m = s.material(place, name) as unknown as THREE.MeshBasicMaterial; m.color.set(color); return m })
}

// ---------------------------------------------------------------- the ground

const NOT = /leaf|water|glass|sky|smoke|mist/i
/** Which part of the ground each run of triangles covers: least and most x and z, then where it begins and how long it is. Asking for a height then looks at a few of them only. */
function runs(o: THREE.Mesh) {
  const { index, attributes: { position } } = o.geometry, n = index?.count ?? position.count, out: number[] = [], p = new THREE.Vector3(), RUN = 384
  const x = new Float32Array(position.count), z = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) { p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld); x[i] = p.x; z[i] = p.z }
  for (let i = 0; i < n; i += RUN) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity
    for (let k = i; k < Math.min(n, i + RUN); k++) { const j = index ? index.getX(k) : k; a = Math.min(a, x[j]); b = Math.max(b, x[j]); c = Math.min(c, z[j]); d = Math.max(d, z[j]) }
    out.push(a - 1e-3, b + 1e-3, c - 1e-3, d + 1e-3, i, Math.min(RUN, n - i))
  }
  return out
}
/** Finds how high a place is under a point, so that feet stand on it. */
export function footing(place: THREE.Object3D) {
  const ray = new THREE.Raycaster(), solid: THREE.Object3D[] = []
  place.updateMatrixWorld(true)
  place.traverse((o) => { if (o instanceof THREE.Mesh && !NOT.test((o.material as THREE.Material).name)) solid.push(o) })
  const parts = solid.map((o) => ({ o: o as THREE.Mesh, runs: runs(o as THREE.Mesh) }))
  const y = (x: number, z: number, below = 30) => {
    ray.set(v(x, below, z), v(0, -1, 0))
    const hits: THREE.Intersection[] = []
    for (const { o, runs } of parts) {
      const { drawRange } = o.geometry, { start, count } = drawRange
      for (let i = 0; i < runs.length; i += 6) if (x >= runs[i] && x <= runs[i + 1] && z >= runs[i + 2] && z <= runs[i + 3]) { drawRange.start = runs[i + 4]; drawRange.count = runs[i + 5]; o.raycast(ray, hits) }
      drawRange.start = start; drawRange.count = count
    }
    return hits.reduce<THREE.Intersection | null>((a, b) => (a && a.distance <= b.distance ? a : b), null)?.point.y ?? 0
  }
  const on = (x: number, z: number, below?: number): Point => [x, y(x, z, below), z]
  /** A way on foot over uneven ground. The last step stands there. */
  const trail = (t: number, speed: number, way: [number, number][], motion: string, then: Partial<Step> = {}): Step[] => {
    const steps: Step[] = []
    let at = t
    way.forEach(([x, z], i) => {
      const next = way[i + 1]
      if (!next) return void steps.push({ t: at, at: on(x, z), do: 'idle', ...then })
      const far = Math.hypot(next[0] - x, next[1] - z), n = Math.max(1, Math.round(far / 0.7))
      for (let k = 0; k < n; k++) { steps.push({ t: at, at: on(lerp(x, next[0], k / n), lerp(z, next[1], k / n)), do: motion }); at += far / n / speed }
    })
    return steps
  }
  return { y, on, trail }
}
/** A wagon and the horse before it, going along the steps of the horse. It flies the white banner of Whitehaven. */
export async function wagon(s: Stage, steps: Step[]) {
  const horse = await s.actor('horse-white', steps), cart = await s.place('grain-cart'), pole = matte('#6b4a34'), cloth = matte('#f4f1ff', { side: THREE.DoubleSide, emissive: '#8d8aa8', emissiveIntensity: 0.25 })
  const flag = mesh(new THREE.PlaneGeometry(0.62, 0.85, 6, 1), cloth, 0, 2.35, -0.28)
  flag.rotation.y = Math.PI / 2; cart.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 2, 8), pole, 0, 1.85, 0), solid(flag))
  s.on((t) => { const p = horse.group.position, a = horse.group.rotation.y; cart.position.set(p.x - Math.sin(a) * 2.7, p.y, p.z - Math.cos(a) * 2.7); cart.rotation.y = a; flag.rotation.x = 0.12 * Math.sin(t * 3 + p.z) })
  return [horse.group, cart]
}

// ---------------------------------------------------------------- things

/** Bread that is broken in two. `at` holds the two halves. */
export function bread(s: Stage, big = 1) {
  const crust = matte('#a8703c', { roughness: 0.95 }), crumb = matte('#e0b878', { roughness: 0.95 })
  const halves = [-1, 1].map((side) => {
    const half = new THREE.Group()
    half.add(mesh(new THREE.SphereGeometry(0.068, 18, 12, 0, TAU, 0, Math.PI / 2), crust), mesh(new THREE.CircleGeometry(0.066, 18).rotateX(Math.PI / 2), crumb))
    half.scale.set(0.8, side > 0 ? 1.3 * big : 1.3, 0.95); half.rotation.z = -side * Math.PI / 2; s.scene.add(solid(half))
    return half
  })
  return halves
}
/** Loaves on a long table. */
export function stall(s: Stage, at: Point, face = 0) {
  const g = new THREE.Group(), wood = matte('#9a7350'), crust = matte('#a5672f'), loaf = new THREE.SphereGeometry(0.13, 12, 8)
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.07, 0.8), wood, 0, 0.82, 0), mesh(new THREE.BoxGeometry(2.44, 0.3, 0.84), matte('#f3ede2'), 0, 0.7, 0))
  for (const x of [-1.1, 1.1]) for (const z of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), wood, x, 0.4, z))
  for (let i = 0; i < 17; i++) { const l = mesh(loaf, crust, -0.95 + (i % 7) * 0.31 + (i > 13 ? 0.2 : 0), 0.92 + (i > 13 ? 0.13 : 0), i > 13 ? -0.05 : i > 6 ? 0.17 : -0.17); l.scale.set(1.1, 0.55, 0.75); l.rotation.y = i; g.add(l) }
  g.position.set(...at); g.rotation.y = face; s.scene.add(solid(g))
  return g
}
/** Sheep that wander over the grass, wherever `spots` says. */
export function sheep(s: Stage, spots: Point[], ground: (x: number, z: number) => number) {
  const wool = matte('#f6f1e6', { roughness: 1 }), dark = matte('#4a4048'), all = new THREE.Group(), puff = new THREE.IcosahedronGeometry(1, 1), leg = new THREE.CylinderGeometry(0.03, 0.025, 0.3, 6)
  spots.forEach((p, n) => {
    const g = new THREE.Group(), head = new THREE.Group()
    for (let i = 0; i < 9; i++) { const m = mesh(puff, wool, 0.15 * Math.sin(i * 2.4), 0.5 + 0.09 * Math.cos(i * 1.9), -0.24 + (i / 8) * 0.48); m.scale.setScalar(0.17 + 0.03 * Math.sin(i * 3)); g.add(m) }
    const face = mesh(puff, dark, 0, 0, 0.06); face.scale.set(0.085, 0.1, 0.13); const tuft = mesh(puff, wool, 0, 0.09, 0); tuft.scale.setScalar(0.09); head.add(face, tuft)
    for (const x of [-0.1, 0.1]) { const ear = mesh(puff, dark, x, 0.03, 0); ear.scale.set(0.06, 0.02, 0.035); head.add(ear) }
    g.add(head); for (const x of [-0.1, 0.1]) for (const z of [-0.17, 0.17]) g.add(mesh(leg, dark, x, 0.16, z))
    all.add(solid(g))
    s.on((t) => {
      const u = t * 0.09 + n * 2.1, x = p[0] + Math.sin(u) * 1.7, z = p[2] + Math.cos(u * 0.8) * 1.4, eat = 0.5 + 0.5 * Math.sin(t * 0.5 + n * 2)
      g.position.set(x, ground(x, z), z); g.rotation.y = Math.atan2(Math.cos(u) * 1.7, -Math.sin(u * 0.8) * 1.12)
      head.position.set(0, lerp(0.62, 0.3, eat), lerp(0.36, 0.44, eat)); head.rotation.x = 0.2 + 0.7 * eat + 0.05 * Math.sin(t * 7 + n)
    })
  })
  s.scene.add(all)
  return all
}
/** A cat asleep, whose tail is not. */
export function cat(s: Stage, at: Point, face: number, color = '#d99a5b') {
  const fur = matte(color, { roughness: 1 }), g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 16, 12), body = mesh(ball, fur, 0, 0.09, 0), head = mesh(ball, fur, 0.13, 0.09, 0.11), tail = mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 16, 3), fur, 0, 0.03, 0.05)
  body.scale.set(0.19, 0.1, 0.13); head.scale.set(0.075, 0.066, 0.07); tail.rotation.x = Math.PI / 2; g.add(body, head, tail)
  for (const x of [-0.035, 0.035]) g.add(mesh(new THREE.ConeGeometry(0.022, 0.05, 4), fur, 0.13 + x, 0.16, 0.11))
  g.position.set(...at); g.rotation.y = face; s.scene.add(solid(g))
  s.on((t) => { body.scale.y = 0.1 + 0.006 * Math.sin(t * 1.6); tail.rotation.z = 0.25 * Math.max(0, Math.sin(t * 0.7)) ** 6 })
  return g
}
/** A child of a few days, wrapped in linen. */
export function baby(s: Stage, cloth = '#fff3e4') {
  const g = new THREE.Group(), linen = matte(cloth), ball = new THREE.SphereGeometry(1, 20, 14), wrap = mesh(new THREE.CapsuleGeometry(0.075, 0.2, 6, 16), linen), face = mesh(ball, matte('#f2c3a4'), 0, 0.165, 0.025), hood = mesh(ball, linen, 0, 0.165, -0.012)
  wrap.scale.z = 0.85; face.scale.set(0.056, 0.06, 0.054); hood.scale.set(0.078, 0.082, 0.07); g.add(wrap, face, hood)
  for (const [y, a] of [[-0.05, 0.5], [0.05, -0.5]]) { const band = mesh(new THREE.TorusGeometry(0.078, 0.009, 6, 24), matte('#e6b64f', { metalness: 0.4, roughness: 0.4 }), 0, y, 0); band.rotation.set(Math.PI / 2 + a * 0.4, 0, 0); band.scale.y = 0.88; g.add(band) }
  for (const x of [-0.02, 0.02]) { const eye = mesh(new THREE.TorusGeometry(0.009, 0.0022, 4, 10, Math.PI), matte('#6a4030'), x, 0.165, 0.077); eye.rotation.z = Math.PI; g.add(eye) }
  s.scene.add(solid(g))
  return g
}
/** A cradle that rocks. */
export function cradle(s: Stage, at: Point, face = 0) {
  const g = new THREE.Group(), wood = matte('#fbf3e8', { roughness: 0.5 }), gilt = matte('#e2ae4c', { metalness: 0.7, roughness: 0.35 }), box = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 20, 1, true, 0, Math.PI)
  wood.side = THREE.DoubleSide
  const tub = mesh(box, wood, 0, 0.55, 0); tub.rotation.set(Math.PI / 2, 0, -Math.PI / 2, 'ZYX'); g.add(tub)
  for (const z of [-0.4, 0.4]) {
    const end = mesh(new THREE.CircleGeometry(0.3, 20, Math.PI, Math.PI), wood, 0, 0.55, z), rim = mesh(new THREE.TorusGeometry(0.3, 0.016, 6, 20, Math.PI), gilt, 0, 0.55, z), foot = mesh(new THREE.TorusGeometry(0.42, 0.024, 6, 20, 1.7), wood, 0, 0.44, z)
    rim.rotation.z = Math.PI; foot.rotation.z = -Math.PI / 2 - 0.85; g.add(end, rim, foot)
  }
  const quilt = mesh(new THREE.SphereGeometry(1, 20, 12), matte('#f5b9c8'), 0, 0.5, 0.08); quilt.scale.set(0.26, 0.12, 0.3); const pillow = mesh(new THREE.SphereGeometry(1, 20, 12), matte('#ffffff'), 0, 0.52, -0.27); pillow.scale.set(0.18, 0.06, 0.1); g.add(quilt, pillow)
  g.position.set(...at); g.rotation.order = 'YXZ'; g.rotation.y = face; s.scene.add(solid(g))
  s.on((t) => { g.rotation.z = 0.07 * Math.sin(t * 1.5) })
  return g
}
/** Pages with a black seal. `at` says where each one is, and how it is turned. */
export function letters(s: Stage, n: number, at: (i: number, t: number, one: THREE.Object3D) => void) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 176
  const g = c.getContext('2d')!; g.fillStyle = '#f0dfbd'; g.fillRect(0, 0, 128, 176); g.fillStyle = '#6b5a55'
  for (let i = 0; i < 8; i++) g.fillRect(16, 22 + i * 13, 60 + ((i * 37) % 36), 3)
  g.fillStyle = '#1c1426'; g.beginPath(); g.arc(88, 142, 15, 0, TAU); g.fill(); g.strokeStyle = '#8d6bd0'; g.lineWidth = 2; g.beginPath(); g.arc(88, 142, 9, 0, TAU); g.stroke()
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  const page = new THREE.PlaneGeometry(0.17, 0.235, 1, 4), p = page.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.02 * Math.cos((p.getY(i) / 0.235) * Math.PI)) // a fold
  page.computeVertexNormals()
  const all = new THREE.InstancedMesh(page, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.16 }), n), one = new THREE.Object3D()
  all.frustumCulled = false; s.scene.add(all)
  s.on((t) => { if (!all.visible) return; for (let i = 0; i < n; i++) { one.scale.setScalar(1); at(i, t, one); one.updateMatrix(); all.setMatrixAt(i, one.matrix) } all.instanceMatrix.needsUpdate = true })
  return all
}
/** Paper lanterns in the shapes of animals: a bear, a fish, a bird and a hare. */
export function lanterns(s: Stage, n: number, at: (i: number, t: number, out: THREE.Vector3) => number) {
  const all = new THREE.Group(), ball = new THREE.SphereGeometry(0.2, 12, 9), cone = new THREE.ConeGeometry(0.09, 0.26, 6), glow = ['#ff9c3f', '#ffc04a', '#ff7f56', '#b98cff'].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }))
  const kinds: [THREE.BufferGeometry, number, number, number, number, number][][] = [
    [[ball, 0, 0, 0, 1, 0], [ball, 0, 0.24, 0.05, 0.62, 0], [ball, -0.1, 0.36, 0.05, 0.24, 0], [ball, 0.1, 0.36, 0.05, 0.24, 0]],
    [[ball, 0, 0, 0, 1, 0], [cone, 0, 0, -0.27, 1, Math.PI / 2], [cone, 0, 0.2, 0, 0.6, 0]],
    [[ball, 0, 0, 0, 0.9, 0], [ball, 0, 0.2, 0.12, 0.5, 0], [cone, -0.26, 0.05, 0, 0.95, 0.8], [cone, 0.26, 0.05, 0, 0.95, -0.8]],
    [[ball, 0, 0, 0, 0.95, 0], [ball, 0, 0.23, 0.06, 0.56, 0], [cone, -0.05, 0.44, 0.04, 0.9, 0], [cone, 0.05, 0.44, 0.04, 0.9, 0]],
  ]
  const each = Array.from({ length: n }, (_, i) => {
    const g = new THREE.Group(), h = halo('#ffae52', 1.5); h.material.opacity = 0.5
    for (const [geo, x, y, z, k, turn] of kinds[i % 4]) { const m = mesh(geo, glow[(i * 3 + (i >> 2)) % 4], x, y, z); m.scale.setScalar(k); if (Math.abs(z) > 0.2) m.rotation.x = turn; else m.rotation.z = turn; g.add(m) }
    g.add(h); all.add(g)
    return g
  })
  s.scene.add(all)
  s.on((t) => { if (all.visible) each.forEach((g, i) => { const k = at(i, t, g.position); g.visible = k > 0.01; g.scale.setScalar(Math.max(0.01, k)); g.rotation.set(0.12 * Math.sin(t + i), i + t * 0.2, 0.1 * Math.sin(t * 0.8 + i * 2)) }) })
  return all
}
/** Fireflies over the grass. */
export function fireflies(s: Stage, n: number, mid: Point, wide: number, power: (t: number) => number) {
  const f = new Sparks(n, '#ffe27a', 0.075, true); s.scene.add(f.object)
  s.on((t) => {
    const k = power(t); f.object.visible = k > 0.01
    if (k > 0.01) { for (let i = 0; i < n; i++) { const a = i * 2.39996 + t * 0.06 * (1 + (i % 3)), r = wide * Math.sqrt((i + 0.5) / n); f.set(i, mid[0] + Math.cos(a) * r, mid[1] + 0.3 + 0.9 * ((i * 0.37) % 1) + 0.25 * Math.sin(t * 0.9 + i), mid[2] + Math.sin(a) * r, k * Math.max(0, Math.sin(t * 1.3 + i * 1.7))) } f.flush() }
  })
  return f.object
}
/** Dragonflies that dart over the water. */
export function dragonflies(s: Stage, spots: Point[]) {
  for (const [c, color] of ['#4fd0ff', '#b59bff'].entries()) {
    const f = new Flock(4, color, (i, t, out) => { const p = spots[(i * 2 + c) % spots.length], u = t * 0.5 + i * 1.7 + c * 3, w = Math.floor(u), k = smooth(u - w, 0, 0.35), at = (n: number, q: number) => Math.sin(n * 12.9 + i * 4.1 + q) * 1.6; out.set(p[0] + lerp(at(w, 0), at(w + 1, 0), k), p[1] + 0.35 + 0.2 * Math.sin(u * 2 + i), p[2] + lerp(at(w, 2), at(w + 1, 2), k)); return 0.09 }, 34)
    s.scene.add(f.object); s.on((t) => f.fly(t))
  }
}
/** Someone sees the boy in the man for a moment: he stands there in his place, in a warm light. */
export function remember(s: Stage, man: Actor, boy: Actor, from: number, to: number) {
  const light = halo('#ffd58a', 3.2); s.scene.add(light)
  s.on((t) => {
    const k = during(t, from, to, 0.45), g = man.group.position
    boy.group.position.copy(g); boy.group.rotation.y = man.group.rotation.y
    boy.group.visible = k > 0.5; if (k > 0.5) man.group.visible = false; else if (t > from - 0.5 && t < to + 0.5) man.group.visible = true
    light.position.set(g.x, g.y + 1, g.z); light.material.opacity = Math.sin(Math.min(1, k) * Math.PI) * 0.9 + 0.22 * k
  })
}
/** The mark of the boys' board: scratched lines that shine. */
export function scratched(size: number, color = '#ffe2a4') {
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d')!; g.strokeStyle = '#fff'; g.lineCap = 'round'
  for (let i = 0; i <= 8; i++) for (const flip of [0, 1]) for (const w of [9, 4]) { g.lineWidth = w; g.globalAlpha = w > 5 ? 0.3 : 0.95; g.beginPath(); for (let k = 0; k <= 12; k++) { const a = 24 + (i / 8) * 976 + 5 * Math.sin(k * 1.9 + i * 2.3 + flip), b = 24 + (k / 12) * 976; if (flip) g.lineTo(a, b); else g.lineTo(b, a) } g.stroke() }
  g.globalAlpha = 0.28; for (let i = 0; i < 32; i++) { const y = i >> 2, x = (i % 4) * 2 + (y % 2); g.beginPath(); for (let k = 0; k < 9; k++) { g.moveTo(34 + x * 122, 40 + y * 122 + k * 12); g.lineTo(136 + x * 122, 36 + y * 122 + k * 12 + 5 * Math.sin(k + i)) } g.lineWidth = 3; g.stroke() }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  m.renderOrder = 2
  return m
}
/** The lit windows of a village, each of its own, so that they can go out one by one. */
export function windows(s: Stage, village: THREE.Object3D) {
  const all: { light: THREE.Object3D; at: THREE.Vector3; show(power: number): void }[] = [], p = v(), warm = new THREE.Color('#ffc27a')
  village.updateMatrixWorld(true)
  village.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== 'lit') return
    const at = o.geometry.getAttribute('position'), index = o.geometry.getIndex()!, groups: { mid: THREE.Vector3; list: number[]; n: number }[] = []
    for (let i = 0; i < index.count; i += 3) {
      const three = [0, 1, 2].map((k) => index.getX(i + k)), mid = v()
      for (const k of three) mid.add(p.fromBufferAttribute(at, k).applyMatrix4(o.matrixWorld))
      mid.divideScalar(3)
      let g = groups.find((x) => x.mid.distanceTo(mid) < 1.1)
      if (!g) groups.push((g = { mid: mid.clone(), list: [], n: 0 }))
      g.n++; g.mid.lerp(mid, 1 / g.n); g.list.push(...three)
    }
    for (const g of groups) {
      const geo = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) geo.setAttribute(k, o.geometry.attributes[k]); geo.setIndex(g.list)
      const mat = new THREE.MeshBasicMaterial({ color: warm, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), pane = new THREE.Mesh(geo, mat), glow = halo('#ffb055', 3), group = new THREE.Group()
      pane.applyMatrix4(o.matrixWorld); glow.position.copy(g.mid); group.add(pane, glow); s.scene.add(group)
      all.push({ light: group, at: g.mid, show(power) { mat.color.copy(COLD).lerp(warm, power); glow.material.opacity = 0.42 * power } })
    }
  })
  return all
}
const COLD = new THREE.Color('#1c1f33')
/** Lines of light that creep over the ground from one place, like roots. `grown` runs from 0 to 1. */
export function roots(s: Stage, from: Point, n: number, long: number, y: (x: number, z: number) => number, color = '#9238ff') {
  const g = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false }), strands: [THREE.BufferGeometry, number][] = []
  for (let i = 0; i < n; i++) {
    const pts: THREE.Vector3[] = [], fork = i % 3 === 2 && strands.length > 0
    let a = (i / n) * TAU + 0.4 * Math.sin(i * 7), x = from[0], z = from[2]
    for (let k = 0; k < 12; k++) { pts.push(v(x, y(x, z) + 0.02, z)); a += 0.55 * Math.sin(i * 3.1 + k * 1.7); const d = (long / 12) * (fork ? 0.6 : 1); x += Math.cos(a) * d; z += Math.sin(a) * d }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, fork ? 0.012 : 0.022, 5); strands.push([geo, geo.index!.count]); g.add(new THREE.Mesh(geo, light))
  }
  s.scene.add(g)
  return { object: g, grow(k: number, t = 0) { g.visible = k > 0.001; light.opacity = 0.75 + 0.25 * Math.sin(t * 5); strands.forEach(([geo, all], i) => geo.setDrawRange(0, Math.floor((all / 6) * Math.min(1, Math.max(0, k * 1.4 - (i % 5) * 0.08))) * 6)) } }
}

/** Tears that run down a face, one after another, while `power` is above 0. */
export function tears(s: Stage, who: Actor, power: (t: number) => number) {
  const drop = new THREE.SphereGeometry(0.0058, 8, 6).scale(1, 1.8, 0.7), wet = new THREE.MeshStandardMaterial({ color: '#dff2ff', emissive: '#9fd2ff', emissiveIntensity: 0.9, roughness: 0.05, transparent: true, opacity: 0.95 }), all = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(drop, wet); s.scene.add(m); return m }), head = who.bone('head')!, at = v(), q = new THREE.Quaternion(), size = who.group.scale.x
  s.on((t) => {
    const k = who.group.visible ? power(t) : 0
    head.updateWorldMatrix(true, false)
    for (const [i, m] of all.entries()) {
      const u = (t * 0.42 + i * 0.29) % 1, side = i % 2 ? 1 : -1
      m.visible = k > 0.01 && u < 0.86
      if (!m.visible) continue
      at.set(side * (0.044 + 0.014 * u), 0.105 - 0.07 * u * u, 0.128 - 0.004 * u).multiplyScalar(size)
      m.position.setFromMatrixPosition(head.matrixWorld).add(at.applyQuaternion(head.getWorldQuaternion(q))); m.scale.setScalar(k * Math.min(1, u * 6) * size); m.quaternion.copy(q)
    }
  })
}
/** Someone who laughs or sobs: the shoulders and the head shake, the more the higher `k`. Call it at every frame. */
export function shaking(who: Actor, t: number, k: number, back = 0) {
  if (k <= 0) return
  const beat = Math.abs(Math.sin(t * 8.2)) * (0.6 + 0.4 * Math.sin(t * 1.7))
  who.bone('head')!.rotateX((-back + 0.07 * beat) * k)
  who.group.position.y += 0.012 * beat * k
}
/** One glint of steel: a narrow star of light that is there for a moment. The knife itself is never seen. */
export function glint(s: Stage, at: (out: THREE.Vector3) => void, when: number) {
  const star = halo('#f4f8ff', 1), cross = halo('#ffffff', 1); s.scene.add(star, cross)
  s.on((t) => { const k = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - when) / 0.7))); star.visible = cross.visible = k > 0.01; if (!star.visible) return; at(star.position); cross.position.copy(star.position); star.scale.set(1.5 * k, 0.045, 1); cross.scale.set(0.045, 0.7 * k, 1) })
}

/** The hollow in the mountain that the ice temple stands in: rough walls on every side, and crystals along them. */
export function cave(wide = 14, high = 10.5) {
  const g = new THREE.Group(), shell = new THREE.IcosahedronGeometry(1, 9), p = shell.attributes.position, tint = new Float32Array(p.count * 3), deep = new THREE.Color('#33508c'), pale = new THREE.Color('#a9c8f2'), c = new THREE.Color()
  const rough = (x: number, y: number, z: number) => Math.sin(x * 7.3 + z * 3.1) * Math.cos(y * 6.1 - x * 2.7) * 0.5 + Math.sin(x * 17 + y * 13) * Math.sin(z * 15 - y * 9) * 0.5
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = rough(x, y, z), r = 1 + n * 0.1
    p.setXYZ(i, x * r * wide, Math.max(-0.6, y * r * high), z * r * wide)
    c.copy(deep).lerp(pale, THREE.MathUtils.clamp(0.35 + n * 0.55 - y * 0.25, 0, 1)).toArray(tint, i * 3)
  }
  shell.setAttribute('color', new THREE.BufferAttribute(tint, 3)); shell.computeVertexNormals()
  const wall = new THREE.Mesh(shell, new THREE.MeshStandardMaterial({ name: 'rock', vertexColors: true, roughness: 0.55, flatShading: true, side: THREE.BackSide }))
  const n = 130, spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.2, 1.7, 5).translate(0, 0.65, 0), new THREE.MeshStandardMaterial({ name: 'crystal', color: '#8fbcf4', roughness: 0.12, flatShading: true, emissive: '#3f78d8', emissiveIntensity: 0.1 }), n), one = new THREE.Object3D()
  for (let i = 0; i < n; i++) {
    const bunch = Math.floor(i / 5), k = i % 5, roof = bunch % 4 === 3, a = bunch * 2.39996 + k * 0.045, far = wide * (roof ? 0.55 + 0.25 * ((bunch * 0.37) % 1) : 0.84 + 0.02 * k)
    one.position.set(Math.sin(a) * far, roof ? high * 0.72 : 0, Math.cos(a) * far)
    one.rotation.set(0, a, 0); one.rotateX(roof ? Math.PI : -0.18 - 0.1 * k); one.rotateZ((k - 2) * 0.2)
    one.scale.setScalar((0.7 + ((i * 0.618) % 1) * 1.1) * (k === 2 ? 1.5 : 1)); one.updateMatrix(); spikes.setMatrixAt(i, one.matrix)
  }
  spikes.frustumCulled = false; g.add(wall, spikes)
  return g
}

/** Roofs, trees and hills beyond a square, from `z` onward, where the place itself ends. */
export function outskirts(s: Stage, z: number) {
  const one = new THREE.Object3D(), kinds: [THREE.BufferGeometry, string, number, (i: number) => void][] = [
    [new THREE.SphereGeometry(1, 20, 12), '#7fa06a', 9, (i) => { one.position.set((i - 4) * 19, -5, z + 52 + (i % 3) * 9); one.scale.set(24, 11 + (i % 4) * 3, 14) }],
    [new THREE.SphereGeometry(1, 20, 12), '#a4a8c4', 7, (i) => { one.position.set((i - 3) * 34, -8, z + 88); one.scale.set(34, 24 + (i % 3) * 7, 12) }],
    [new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), '#e8dccb', 22, (i) => { one.position.set((i - 10.5) * 4.6 + Math.sin(i * 7) * 1.2, 0, z + 7 + ((i * 5) % 7) * 2.2); one.scale.set(3.1, 2.3 + (i % 3) * 0.7, 3) }],
    [new THREE.CylinderGeometry(0, Math.SQRT1_2 * 1.18, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), '#7d86b0', 22, (i) => { one.position.set((i - 10.5) * 4.6 + Math.sin(i * 7) * 1.2, 2.3 + (i % 3) * 0.7, z + 7 + ((i * 5) % 7) * 2.2); one.scale.set(3.1, 1.9, 3) }],
    [new THREE.ConeGeometry(0.75, 4.4, 7).translate(0, 2.2, 0), '#4f7a55', 34, (i) => { one.position.set((i - 16.5) * 2.9 + Math.sin(i * 3) * 0.9, 0, z + 2.5 + ((i * 3) % 4) * 1.1); one.scale.setScalar(0.65 + ((i * 0.618) % 1) * 0.5) }],
  ]
  for (const [shape, color, n, put] of kinds) {
    const m = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }), n)
    for (let i = 0; i < n; i++) { one.rotation.set(0, 0, 0); put(i); one.updateMatrix(); m.setMatrixAt(i, one.matrix) }
    s.scene.add(m)
  }
}
