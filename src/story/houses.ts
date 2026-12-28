import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Stories that are told indoors stand on the timeline as whole buildings: walls all round, lit windows and a roof.
 * The roof lifts when the player goes in, and the room is there below it.
 */
export interface House { group: THREE.Group; /** From closed, 0, to open, 1. */ open(k: number): void }
interface Style { wall: string; trim: string; roof: string; ridge: string; glow: string; towers?: boolean; dome?: boolean; /** A high roof with round sides and ribs of gold. */ mansard?: boolean }

const paint = (g: THREE.BufferGeometry, color: string, low?: string) => {
  const one = g.index ? g.toNonIndexed() : g, p = one.attributes.position, c = new THREE.Color(color), d = new THREE.Color(low ?? color), out = new Float32Array(p.count * 3), k = new THREE.Color()
  one.computeBoundingBox(); const { min, max } = one.boundingBox!
  for (let i = 0; i < p.count; i++) k.copy(d).lerp(c, (p.getY(i) - min.y) / Math.max(1e-6, max.y - min.y)).toArray(out, i * 3)
  one.setAttribute('color', new THREE.BufferAttribute(out, 3)); one.deleteAttribute('uv'); one.computeVertexNormals()
  return one
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color)
/** A round-headed opening, as wide as `w` and as high as `h`. */
const arch = (w: number, h: number) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s }

/** One course of a roof above the other, each a little smaller, so that the slope has the steps of its slates. */
function slates(w: number, d: number, high: number, rows: number, y: number, a: string, b: string, end = 0.04) {
  const out: THREE.BufferGeometry[] = []
  for (let i = 0; i < rows; i++) {
    const k = i / rows, n = (i + 1) / rows, size = (q: number) => { const s = q ** 0.86; return [Math.max(w * (1 - s) + end * s, end) + (w > d ? (w - d) * s * 0.9 : 0), Math.max(d * (1 - s), end)] }, [x0, z0] = size(k), [x1, z1] = size(n)
    const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 1.03, 1, 4, 1).rotateY(Math.PI / 4), p = g.attributes.position
    for (let j = 0; j < p.count; j++) { const up = p.getY(j) > 0; p.setXYZ(j, p.getX(j) * (up ? x1 + 0.05 : x0 + 0.05), y + (up ? n : k) * high, p.getZ(j) * (up ? z1 + 0.05 : z0 + 0.05)) }
    out.push(paint(g, b, a))
  }
  return out
}

/** A roof that swells like a dome over the whole house, with a flat crest on top. */
function mansard(w: number, d: number, high: number, y: number, a: string, b: string, gold: string) {
  const rows = 14, round = 48, p: number[] = [], idx: number[] = [], out: THREE.BufferGeometry[] = [], size = (k: number) => 1 - 0.72 * (1 - Math.sqrt(1 - (k * 0.96) ** 2.2)) - 0.12 * k
  const at = (i: number, k: number, wide = 1): [number, number, number] => { const t = (i / round) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = 0.3 + 0.25 * k, f = size(k) * wide; return [Math.sign(c) * Math.abs(c) ** q * (w / 2) * f, y + k * high, Math.sign(s) * Math.abs(s) ** q * (d / 2) * f] }
  for (let j = 0; j <= rows; j++) for (const step of [0, 1]) for (let i = 0; i <= round; i++) p.push(...at(i, Math.min(1, (j + step * 0.02) / rows), step ? 1 : 1.022))
  for (let j = 0; j < rows * 2 + 1; j++) for (let i = 0; i < round; i++) { const q = j * (round + 1) + i, n = q + round + 1; idx.push(q, n, q + 1, q + 1, n, n + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); out.push(paint(g, b, a))
  const line = (points: [number, number, number][], r: number, closed = false) => out.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)), closed), points.length * 2, r, 5, closed), gold))
  for (const i of [6, 18, 30, 42]) line(Array.from({ length: 12 }, (_, k) => at(i, k / 11, 1.025)), 0.016)
  for (const k of [0, 1]) line(Array.from({ length: round }, (_, i) => at(i, k, 1.02)), 0.018, true)
  const [, top] = at(0, 1), f = size(1); out.push(box(w * f * 0.9, 0.04, d * f * 0.8, 0, top - 0.02, 0, b))
  for (let i = 0; i < 14; i++) { const [x, , z] = at((i / 14) * round, 1); out.push(paint(new THREE.ConeGeometry(0.018, 0.1, 5).translate(x, top + 0.05, z), gold)) }
  return out
}

/** A building that closes around a room `w` wide, `d` deep and `h` high, standing on the ground around 0. Its front faces +z. */
export function house(w: number, d: number, h: number, style: Style): House {
  const { wall, trim, roof, ridge, glow } = style, solid: THREE.BufferGeometry[] = [], cap: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [], T = 0.06, x = w / 2 + T / 2, z = d / 2 + T / 2, gold = '#e7b452'
  // Walls, with a base, a band under the roof and pillars at the corners.
  solid.push(box(w + T * 2, h, T, 0, 0, z, wall), box(w + T * 2, h, T, 0, 0, -z, wall), box(T, h, d, x, 0, 0, wall), box(T, h, d, -x, 0, 0, wall))
  for (const [y, high, out, color] of [[0, 0.1, 0.05, trim], [h * 0.52, 0.03, 0.025, gold], [h - 0.05, 0.05, 0.05, trim], [h, 0.035, 0.09, gold]] as const) for (const s of [-1, 1]) solid.push(box(w + T * 2 + out * 2, high, out * 2, 0, y, s * (z + T / 2), color), box(out * 2, high, d + T * 2, s * (x + T / 2), y, 0, color))
  for (const a of [-1, 1]) for (const b of [-1, 1]) solid.push(box(0.17, h + 0.02, 0.17, a * x, 0, b * z, trim))
  // Tall windows on every side, and the door in front.
  const opening = (wide: number, high: number, at: [number, number, number], turn: number, pane: string | null) => {
    const put = (g: THREE.BufferGeometry, color: string, list = solid) => list.push(paint(g.rotateY(turn).translate(...at), color))
    put(new THREE.ExtrudeGeometry(arch(wide + 0.07, high + 0.05), { depth: 0.05, bevelEnabled: false, curveSegments: 8 }), pane ? gold : trim)
    put(new THREE.ShapeGeometry(arch(wide, high), 8).translate(0, 0.02, 0.054), pane ?? '#7a4a2c', pane ? lit : solid)
    if (pane) { put(new THREE.BoxGeometry(0.014, high, 0.012).translate(0, high / 2, 0.058), trim); for (const k of [0.36, 0.66]) put(new THREE.BoxGeometry(wide, 0.012, 0.012).translate(0, high * k, 0.058), trim) } else { put(new THREE.BoxGeometry(0.012, high * 0.96, 0.012).translate(0, high / 2, 0.06), gold); for (const s of [-1, 1]) put(new THREE.SphereGeometry(0.018, 8, 6).translate(s * 0.05, high * 0.45, 0.07), gold) }
  }
  const row = (n: number, long: number, y: number, high: number, wide: number, side: 0 | 1 | 2 | 3, skip = -1) => { for (let i = 0; i < n; i++) { if (i === skip) continue; const u = ((i + 0.5) / n - 0.5) * long * 0.94, out = T / 2; opening(wide, high, side === 0 ? [u, y, z + out] : side === 1 ? [x + out, y, -u] : side === 2 ? [-u, y, -z - out] : [-x - out, y, u], side * Math.PI / 2, glow) } }
  const across = Math.max(3, Math.round(w / 0.62) | 1), deep = Math.max(3, Math.round(d / 0.62))
  row(across, w, 0.14, h * 0.32, 0.2, 0, across >> 1); row(across, w, h * 0.58, h * 0.32, 0.2, 0); row(across, w, h * 0.3, h * 0.5, 0.2, 2)
  for (const side of [1, 3] as const) { row(deep, d, 0.14, h * 0.32, 0.18, side); row(deep, d, h * 0.58, h * 0.32, 0.18, side) }
  opening(0.34, h * 0.42, [0, 0.02, z + T / 2 + 0.02], 0, null)
  for (let i = 0; i < 3; i++) solid.push(box(0.8 - i * 0.12, 0.03, 0.26 - i * 0.07, 0, i * 0.03, z + 0.14 - i * 0.03, trim))

  const top = h + 0.03, W = w + 0.36, D = d + 0.36, high = style.dome ? 0.42 : style.mansard ? Math.min(w, d) * 0.4 : Math.min(w, d) * 0.42
  if (style.mansard) cap.push(...mansard(W, D, high, top, roof, ridge, gold)); else cap.push(...slates(W, D, high, style.dome ? 3 : 7, top, roof, ridge, style.dome ? Math.min(W, D) * 0.62 : 0.05))
  const point = (px: number, y: number, pz: number, k = 1) => { cap.push(paint(new THREE.CylinderGeometry(0.012 * k, 0.018 * k, 0.24 * k, 6).translate(px, y + 0.12 * k, pz), gold), paint(new THREE.SphereGeometry(0.04 * k, 10, 8).translate(px, y + 0.06 * k, pz), gold), paint(new THREE.OctahedronGeometry(0.045 * k).translate(px, y + 0.27 * k, pz), gold)) }
  if (style.dome) {
    const r = Math.min(W, D) * 0.29, y = top + high - 0.03
    cap.push(box(W * 0.8, 0.05, D * 0.72, 0, y - 0.04, 0, trim), paint(new THREE.CylinderGeometry(r, r * 1.04, 0.28, 24).translate(0, y + 0.14, 0), wall), paint(new THREE.CylinderGeometry(r * 1.09, r * 1.09, 0.04, 24).translate(0, y + 0.29, 0), gold), paint(new THREE.SphereGeometry(r * 1.03, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.92, 1).translate(0, y + 0.3, 0), ridge, roof))
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cap.push(paint(new THREE.TorusGeometry(r * 1.035, 0.012, 5, 14, Math.PI / 2).rotateY(a).scale(1, 0.92, 1).translate(0, y + 0.3, 0), gold)); if (i % 2) lit.push(paint(new THREE.ShapeGeometry(arch(0.12, 0.2), 6).translate(0, 0, r * 1.05).rotateY(a).translate(0, y + 0.04, 0), glow)) }
    point(0, y + 0.3 + r * 0.92, 0, 1.4)
    // A porch on pillars before the door.
    for (const s of [-1.5, -0.5, 0.5, 1.5]) solid.push(paint(new THREE.CylinderGeometry(0.045, 0.055, h * 0.62, 10).translate(s * 0.3, h * 0.31, z + 0.34), trim), box(0.13, 0.04, 0.13, s * 0.3, h * 0.6, z + 0.34, gold))
    solid.push(box(1.2, 0.05, 0.44, 0, 0, z + 0.24, trim), box(1.2, 0.07, 0.42, 0, h * 0.63, z + 0.23, trim), paint(new THREE.CylinderGeometry(0.66, 0.66, 0.4, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.36, 1).translate(0, h * 0.63 + 0.17, z + 0.23), ridge))
  } else {
    if (style.mansard) point(0, top + high, 0, 1.5); else { point(-(w - d) / 2 - 0.02, top + high - 0.04, 0); if (w - d > 0.2) point((w - d) / 2, top + high - 0.04, 0) }
    // Small windows in the roof, and a chimney.
    for (const s of [-1, 1]) { const px = s * w * 0.24, pz = d * 0.36, y = top + high * 0.15; cap.push(box(0.26, 0.24, 0.3, px, y, pz, wall), paint(new THREE.ConeGeometry(0.24, 0.2, 4).rotateY(Math.PI / 4).scale(1, 1, 1.1).translate(px, y + 0.33, pz), ridge)); lit.push(paint(new THREE.ShapeGeometry(arch(0.12, 0.18), 6).translate(px, y + 0.03, pz + 0.155), glow)) }
    cap.push(box(0.16, 0.42, 0.16, w * 0.3, top + high * 0.4, -d * 0.12, trim), box(0.2, 0.04, 0.2, w * 0.3, top + high * 0.4 + 0.4, -d * 0.12, gold))
  }
  if (style.towers) for (const s of [-1, 1]) {
    const px = s * (x + 0.05), pz = z + 0.02, r = 0.25, up = h * 1.32
    solid.push(paint(new THREE.CylinderGeometry(r, r * 1.08, up, 14).translate(px, up / 2, pz), wall), paint(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.1, 14).translate(px, 0.05, pz), trim))
    for (const y of [h * 0.52, up - 0.02]) solid.push(paint(new THREE.CylinderGeometry(r * 1.13, r * 1.13, 0.045, 14).translate(px, y, pz), gold))
    for (let i = 0; i < 4; i++) { const q = r * 1.36 * (1 - i / 4), n = r * 1.36 * (1 - (i + 1) / 4); solid.push(paint(new THREE.CylinderGeometry(Math.max(n, 0.004), q * 1.03, 0.2, 14).translate(px, up + 0.1 + i * 0.19, pz), i % 2 ? roof : ridge)) }
    const was = cap.length; point(px, up + 0.76, pz, 0.9); solid.push(...cap.splice(was))
    for (const [y, high2] of [[0.2, 0.26], [h * 0.68, 0.28], [h * 1.06, 0.16]]) lit.push(paint(new THREE.ShapeGeometry(arch(0.1, high2), 6).translate(0, y, r * 1.06).rotateY(s * 0.35).translate(px, 0, pz), glow))
  }
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const group = new THREE.Group(), lid = new THREE.Mesh(mergeGeometries(cap), plain), base = new THREE.Mesh(mergeGeometries(solid), plain), panes = new THREE.Mesh(mergeGeometries(lit), light)
  group.add(base, lid, panes)
  return { group, open(k) { lid.position.set(0, k * h * 1.5, -k * d * 0.5); lid.rotation.x = -k * 0.75; panes.visible = !style.dome || k < 0.02 } }
}
