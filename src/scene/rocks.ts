import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const rnd = (n: number, k = 0) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth, uneven swelling between -1 and 1, the same wherever two faces share a corner. */
const swell = (x: number, y: number, z: number, seed: number) => (Math.sin(x * 2.3 + seed) * Math.cos(z * 2.9 - seed * 1.7) + 0.5 * Math.sin(y * 5.1 + x * 3.7 + seed * 2.1) + 0.3 * Math.cos(z * 9.7 + y * 7.3 + seed)) / 1.8

/** A stone broken out of a cliff: a swollen lump with sides split off flat, and worn along its edges. */
export function boulder(seed: number, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  for (const k of ['uv', 'normal']) g.deleteAttribute(k)
  const s = mergeVertices(g, 1e-3), p = s.attributes.position, v = new THREE.Vector3()
  const cuts = Array.from({ length: 9 }, (_, i) => { const y = rnd(i, seed) * 2 - 1, a = rnd(i, seed + 1) * Math.PI * 2, r = Math.sqrt(1 - y * y); return { n: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), d: 0.58 + rnd(i, seed + 2) * 0.3 } })
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + swell(v.x, v.y, v.z, seed) * 0.16)
    for (const { n, d } of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.93) }
    v.multiplyScalar(1 + swell(v.x * 3, v.y * 3, v.z * 3, seed + 4) * 0.035)
    p.setXYZ(i, v.x * 1.2, v.y * 0.95, v.z * 1.1)
  }
  s.computeVertexNormals()
  return s
}

/** The underside of floating ground, `r` wide: broken layers of rock that draw in to hanging points. `fine` is how closely it is cut. */
export function crag(r: number, deep: number, seed: number, fine = 1) {
  const S = Math.round(60 * fine), R = Math.round(26 * fine), points: number[] = [], index: number[] = []
  const steps: [number, number][] = [[0, 1], [0.03, 1.05], [0.11, 1], [0.15, 0.85], [0.26, 0.86], [0.34, 0.65], [0.48, 0.6], [0.6, 0.36], [0.78, 0.23], [1, 0.02]]
  const wide = (t: number) => { let i = 1; while (i < steps.length - 1 && steps[i][0] < t) i++; const [a, b] = [steps[i - 1], steps[i]]; return b[1] + (a[1] - b[1]) * Math.max(0, (b[0] - t) / (b[0] - a[0])) }
  for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) {
    const n = i % S, a = (n / S) * Math.PI * 2, t = j / R, rough = Math.min(1, t * 6), x = Math.cos(a), z = Math.sin(a)
    // Ledges run round it, each broken at places of its own; some sides hang down in long points.
    const ledge = (((t * 9 + swell(x, 0, z, seed) * 0.8) % 1) + 1) % 1, split = Math.abs(swell(x * 2.1, t * 1.5, z * 2.1, seed + 3))
    const w = 1 + Math.sin(a * 3 + seed) * 0.09 + Math.sin(a * 7 + seed * 2.3) * 0.05 + rough * (swell(x * 1.7, t * 5, z * 1.7, seed + 7) * 0.17 + (0.5 - ledge) * 0.10 - Math.max(0, 0.16 - split) * 0.9 + (rnd(n + j * 91, seed) - 0.5) * 0.045)
    const hang = 1 + swell(x * 1.6, 0, z * 1.6, seed + 11) * 0.55 * rough
    points.push(x * r * wide(t) * w, -t * deep * hang, z * r * wide(t) * w)
    if (i < S && j < R) { const o = j * (S + 1) + i; index.push(o, o + 1, o + S + 1, o + 1, o + S + 2, o + S + 1) }
  }
  const side = new THREE.BufferGeometry()
  side.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); side.setIndex(index)
  const whole = mergeVertices(side, 1e-4)
  whole.computeVertexNormals()
  const top: number[] = []
  for (let i = 0; i < S; i++) top.push(0, 0, 0, ...points.slice((i + 1) * 3, (i + 1) * 3 + 3), ...points.slice(i * 3, i * 3 + 3))
  const lid = new THREE.BufferGeometry()
  lid.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); lid.computeVertexNormals()
  return [whole.toNonIndexed(), lid]
}

/** A low bush: a loose dome of small folded leaves, `k` wide. */
export function bush(k: number, seed: number, leaves = 46) {
  const p: number[] = [], n: number[] = [], out = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), at = new THREE.Vector3()
  for (let i = 0; i < leaves; i++) {
    const y = rnd(i, seed) * 1.1 - 0.1, a = rnd(i, seed + 1) * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y))
    out.set(Math.cos(a) * r, y, Math.sin(a) * r); at.copy(out).multiplyScalar(k * (0.55 + rnd(i, seed + 2) * 0.5)); at.y *= 0.8
    along.set(rnd(i, seed + 3) - 0.5, rnd(i, seed + 4) - 0.1, rnd(i, seed + 5) - 0.5).add(out).normalize(); across.crossVectors(along, out.set(out.x, out.y + 0.6, out.z).normalize()).normalize()
    const long = k * (0.34 + rnd(i, seed + 6) * 0.24), w = long * 0.24, tip = at.clone().addScaledVector(along, long), mid = at.clone().addScaledVector(along, long * 0.45)
    for (const s of [1, -1]) { const e = mid.clone().addScaledVector(across, w * s).addScaledVector(out, w * 0.4); p.push(...at.toArray(), ...(s > 0 ? [e, tip] : [tip, e]).flatMap((q) => q.toArray())); for (let c = 0; c < 3; c++) n.push(out.x + across.x * s * 0.3, out.y, out.z + across.z * s * 0.3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  return g
}
