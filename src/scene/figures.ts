import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Kind = 'swordAngel' | 'tridentDemon'
type V = [number, number, number]

/**
 * The guardians that stand in stone around the arena, modelled in code. Each figure is one geometry about one
 * unit tall, facing +Z, with its colours stored in the vertices. `flap` says
 * how far a vertex sits out along a wing, so the graphics card can beat it.
 */
class Sculpt {
  private parts: THREE.BufferGeometry[] = []

  add(source: THREE.BufferGeometry, color: string, flap = false) {
    const g = source.index ? source.toNonIndexed() : source
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    const n = g.attributes.position.count, c = new THREE.Color(color).convertLinearToSRGB(), colors = new Float32Array(n * 3), wings = new Float32Array(n)
    for (let i = 0; i < n; i++) { c.toArray(colors, i * 3); if (flap) wings[i] = Math.abs(g.attributes.position.getX(i)) }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.setAttribute('flap', new THREE.BufferAttribute(wings, 1))
    this.parts.push(g)
    return this
  }
  ball(color: string, [x, y, z]: V, [rx, ry, rz]: V, turn: V = [0, 0, 0], detail = 11) {
    return this.add(new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(x, y, z), color)
  }
  /** A rounded limb between two points, thicker at one end. */
  limb(color: string, a: V, b: V, ra: number, rb: number, flap = false, sides = 7) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from), length = d.length()
    const m = new THREE.Matrix4().compose(from.clone().lerp(to, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))
    this.add(new THREE.CylinderGeometry(rb, ra, length, sides, 1).applyMatrix4(m), color, flap)
    this.add(new THREE.SphereGeometry(ra, sides, 4).translate(...a), color, flap)
    return this.add(new THREE.SphereGeometry(rb, sides, 4).translate(...b), color, flap)
  }
  spike(color: string, at: V, r: number, h: number, turn: V, sides = 8) {
    return this.add(new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at), color)
  }
  /** Cloth hanging in pleats. `profile` lists [height, radius] from top to hem. */
  cloth(color: string, profile: [number, number][], pleats: number, depth: number, ragged = 0, squash = 0.78) {
    const S = pleats * 4, R = profile.length, at = (i: number, j: number) => {
      const a = (i / S) * Math.PI * 2, [y, r] = profile[j], k = j / (R - 1)
      const w = r * (1 + Math.cos(a * pleats) * depth * k)
      return new THREE.Vector3(Math.sin(a) * w, y - (j === R - 1 ? ragged * (0.5 + 0.5 * Math.cos(a * pleats * 1.5)) : 0), Math.cos(a) * w * squash)
    }
    const g = new THREE.BufferGeometry(), p: number[] = [], index: number[] = []
    for (let j = 0; j < R; j++) for (let i = 0; i <= S; i++) p.push(...at(i, j).toArray())
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; index.push(a, b, a + 1, b, b + 1, a + 1) }
    // Closes the hem, so the figure is solid from below.
    const mid = p.length / 3, hem = (R - 1) * (S + 1)
    p.push(0, profile[R - 1][0] + 0.7, 0)
    for (let i = 0; i < S; i++) index.push(hem + i, mid, hem + i + 1)
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals()
    return this.add(g, color)
  }
  /** Three layers of feathers fanned along a raised arm, on both sides. */
  feathers(colors: [string, string, string], shoulder: V) {
    const rows = [{ n: 9, long: 2.9, wide: 0.3, reach: 1.35, z: -0.12 }, { n: 8, long: 2, wide: 0.28, reach: 1.12, z: 0 }, { n: 7, long: 1.2, wide: 0.25, reach: 0.85, z: 0.12 }]
    for (const s of [-1, 1]) {
      rows.forEach((row, k) => {
        for (let i = 0; i < row.n; i++) {
          const t = i / (row.n - 1), a = 1.12 - 2.25 * (1 - t), long = row.long * (0.55 + 0.45 * Math.sin(Math.PI * (0.25 + t * 0.5))), arm = row.reach * Math.sin(t * Math.PI * 0.5)
          const g = new THREE.SphereGeometry(1, 5, 4)
          const p = g.attributes.position
          for (let v = 0; v < p.count; v++) { const x = p.getX(v); p.setY(v, p.getY(v) * (1 - 0.35 * x)) }
          g.scale(long / 2, row.wide, 0.07).translate(long / 2, 0, 0).rotateZ(a).translate(arm * 0.82, arm * 0.62, 0)
          const q = g.attributes.position
          // The tips sweep back, so the wing is not a flat fan.
          for (let v = 0; v < q.count; v++) q.setZ(v, q.getZ(v) - q.getX(v) ** 2 * 0.07 + row.z)
          g.scale(s, 1, 1)
          if (s < 0) flip(g)
          g.computeVertexNormals()
          this.add(g.translate(s * shoulder[0], shoulder[1], shoulder[2]), colors[k], true)
        }
      })
      this.limb(colors[2], [s * shoulder[0], shoulder[1], shoulder[2] + 0.08], [s * (shoulder[0] + 1.2), shoulder[1] + 0.95, shoulder[2] - 0.02], 0.24, 0.13, true, 8)
    }
    return this
  }
  /** Skin stretched between long finger bones, on both sides. */
  bat(skin: string, bone: string, y: number, z: number) {
    const tips = [[3, 2.05], [3.4, 0.35], [3, -1.1], [2.1, -1.95], [1.2, -2.05]], joint = [1.8, 1.5]
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape()
      shape.moveTo(0.25, 0.2).quadraticCurveTo(0.9, 1.1, joint[0], joint[1]).lineTo(tips[0][0], tips[0][1])
      for (let i = 1; i < tips.length; i++) { const [a, b] = [tips[i - 1], tips[i]]; shape.quadraticCurveTo((a[0] + b[0]) / 2 - 0.55, (a[1] + b[1]) / 2 + 0.1, b[0], b[1]) }
      shape.quadraticCurveTo(0.8, -1.2, 0.3, -0.8).closePath()
      const back = (x: number) => z - x * x * 0.06
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position
      for (let v = 0; v < p.count; v++) { p.setZ(v, p.getZ(v) + back(p.getX(v))); p.setY(v, p.getY(v) + y); p.setX(v, p.getX(v) * s) }
      if (s < 0) flip(g)
      g.computeVertexNormals()
      this.add(g, skin, true)
      const at = ([x, h]: number[]): V => [s * x, h + y, back(x) + 0.04]
      this.limb(bone, at([0.2, 0.1]), at(joint), 0.15, 0.1, true, 7)
      for (const t of tips) this.limb(bone, at(joint), at(t), 0.08, 0.03, true, 6)
      this.spike('#f5dcc0', at(joint), 0.09, 0.45, [0, 0, s * -0.4], 6)
    }
    return this
  }
  face(skin: string, y: number, iris: string, fierce = false) {
    this.ball(skin, [0, y, 0], [0.5, 0.58, 0.48], [0, 0, 0], 20)
    this.ball(skin, [0, y - 0.34, 0.1], [0.24, 0.24, 0.26])
    for (const s of [-1, 1]) {
      if (fierce) this.ball(iris, [s * 0.2, y - 0.02, 0.425], [0.135, 0.06, 0.06], [0, s * 0.35, s * 0.42], 8)
      else {
        this.ball('#ffffff', [s * 0.19, y - 0.04, 0.4], [0.115, 0.135, 0.06], [0, s * 0.35, 0], 10)
        this.ball(iris, [s * 0.185, y - 0.05, 0.435], [0.078, 0.112, 0.045], [0, s * 0.3, 0], 10)
        this.ball('#ffffff', [s * 0.185 + 0.03, y + 0.01, 0.475], [0.026, 0.03, 0.02], [0, 0, 0], 6)
        this.ball('#3a2348', [s * 0.19, y + 0.09, 0.425], [0.13, 0.025, 0.04], [0, s * 0.35, s * -0.1], 8)
        this.ball('#ff9d8f', [s * 0.28, y - 0.2, 0.36], [0.07, 0.035, 0.03], [0, s * 0.6, 0], 6)
      }
    }
    return this.ball(fierce ? '#fff6e0' : '#b5524e', [0, y - 0.29, 0.4], [fierce ? 0.14 : 0.055, 0.022, 0.03], [0, 0, 0], 8)
  }
  /** `lengths` hang down the back; `fringe` sits over the brow. */
  hair(color: string, y: number, lengths: number, long: number, fringe = 5) {
    this.ball(color, [0, y + 0.1, -0.07], [0.58, 0.6, 0.54], [0, 0, 0], 18)
    for (let i = 0; i < fringe; i++) { const a = (i / (fringe - 1) - 0.5) * 1.9; this.spike(color, [Math.sin(a) * 0.45, y + 0.42, Math.cos(a) * 0.36], 0.18, 0.44 + (i % 2) * 0.09, [Math.PI - 0.12, a * 0.9, 0], 7) }
    for (let i = 0; i < lengths; i++) {
      const a = (i / Math.max(1, lengths - 1) - 0.5) * 3, x = Math.sin(a) * 0.46, z = -Math.cos(a) * 0.4 - 0.05
      this.ball(color, [x * 1.25, y - long * 0.45, z - 0.08], [0.2, long * 0.62, 0.17], [0.06, 0, x * 0.16], 10)
    }
    return this
  }
  done(height: number) {
    const g = mergeGeometries(this.parts)
    const wings = g.attributes.flap.array as Float32Array
    for (let i = 0; i < wings.length; i++) wings[i] /= height
    return g.translate(0, -height / 2, 0).scale(1 / height, 1 / height, 1 / height)
  }
}
/** Mirroring turns triangles inside out; this turns them back. */
function flip(g: THREE.BufferGeometry) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]] }
  else for (const k of Object.keys(g.attributes)) { const at = g.attributes[k], n = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let j = 0; j < n; j++) [a[i * n + j], a[(i + 1) * n + j]] = [a[(i + 1) * n + j], a[i * n + j]] }
}

const SKIN = '#ffe2c9', GOLD = '#f2b43a'
const FEATHERS: [string, string, string] = ['#ffd9a0', '#fff0cf', '#fffdf6']

function angel(hair: string, eye: string, robe: string, trim: string, sash: string, long: number) {
  const s = new Sculpt()
  s.feathers(FEATHERS, [0.3, 4.6, -0.42])
  s.cloth(robe, [[4.55, 0.42], [4, 0.52], [3.4, 0.4], [3, 0.52], [2, 0.92], [0.9, 1.22], [0.12, 1.5]], 9, 0.12)
  s.cloth(trim, [[0.34, 1.43], [0.2, 1.5], [0.02, 1.56]], 9, 0.13)
  s.add(new THREE.TorusGeometry(0.44, 0.1, 5, 16).rotateX(Math.PI / 2).scale(1, 1.3, 0.8).translate(0, 3.4, 0), sash)
  s.ball(sash, [0.24, 2.7, 0.52], [0.14, 0.75, 0.06], [-0.32, 0.2, 0.1], 8)
  s.ball(trim, [0, 4.28, 0.1], [0.45, 0.34, 0.36])
  s.limb(SKIN, [0, 4.5, 0], [0, 4.85, 0], 0.17, 0.15)
  s.face(SKIN, 5.32, eye).hair(hair, 5.32, long > 1 ? 7 : 5, long)
  s.add(new THREE.TorusGeometry(0.52, 0.065, 5, 24).rotateX(Math.PI / 2 + 0.16).translate(0, 6.25, -0.05), '#ffd34f')
  return s
}
const build: Record<Kind, () => THREE.BufferGeometry> = {
  swordAngel() {
    const s = angel('#ffd257', '#3f86e0', '#fffaf0', GOLD, '#e39a2a', 0.8)
    s.ball('#ffd873', [0, 4.1, 0.06], [0.53, 0.5, 0.44]) // breastplate
    s.limb('#fffaf0', [-0.46, 4.4, 0], [-0.86, 3.6, 0.25], 0.23, 0.26).limb(SKIN, [-0.86, 3.6, 0.25], [-0.7, 3.2, 0.5], 0.12, 0.13)
    s.limb('#fffaf0', [0.46, 4.4, 0], [1.05, 4.75, 0.3], 0.23, 0.26).limb(SKIN, [1.05, 4.75, 0.3], [1.2, 5.3, 0.42], 0.12, 0.13)
    s.limb(GOLD, [1.18, 5.1, 0.42], [1.26, 5.55, 0.42], 0.07, 0.07).limb(GOLD, [0.86, 5.66, 0.42], [1.66, 5.5, 0.42], 0.08, 0.08)
    s.add(new THREE.CylinderGeometry(0.02, 0.15, 2.5, 4).scale(1, 1, 0.4).translate(0, 1.25, 0).rotateZ(-0.17).translate(1.27, 5.6, 0.42), '#fdfdff')
    return s.done(6.6)
  },
  tridentDemon() {
    const skin = '#d8394c', s = demon(skin, '#8e1f3e', '#4b1131', '#4a1c48', GOLD, '#ffd23a')
    for (const k of [-1, 1]) s.limb('#f5dcc0', [k * 0.36, 5.72, 0], [k * 0.82, 6.02, 0], 0.17, 0.14).limb('#f5dcc0', [k * 0.82, 6.02, 0], [k * 0.95, 6.5, 0.05], 0.14, 0.09).spike('#f5dcc0', [k * 0.95, 6.47, 0.05], 0.09, 0.45, [0.1, 0, k * 0.35])
    s.limb(skin, [-0.7, 4.45, 0], [-1.1, 3.6, 0.1], 0.26, 0.2).limb(skin, [-1.1, 3.6, 0.1], [-0.72, 3.1, 0.5], 0.19, 0.17)
    s.limb(skin, [0.7, 4.45, 0], [1.25, 3.95, 0.35], 0.26, 0.2).limb(skin, [1.25, 3.95, 0.35], [1.55, 4.4, 0.62], 0.19, 0.18)
    s.limb('#6b4a78', [1.4, 0.9, 0.66], [1.62, 6, 0.66], 0.06, 0.06).limb(GOLD, [1.18, 6.05, 0.66], [2.08, 6.01, 0.66], 0.08, 0.08)
    for (const [x, h] of [[1.2, 0.75], [1.63, 1.1], [2.06, 0.75]]) s.spike(GOLD, [x, 6, 0.66], 0.11, h, [0, 0, -0.04], 5)
    return s.done(6.6)
  },
}
function demon(skin: string, wing: string, bone: string, cloak: string, trim: string, eye: string) {
  const s = new Sculpt()
  s.bat(wing, bone, 4.35, -0.45)
  s.cloth(cloak, [[3.45, 0.5], [3, 0.6], [2, 0.86], [1, 1.12], [0.25, 1.36]], 8, 0.15, 0.55)
  s.ball(skin, [0, 4.15, 0], [0.62, 0.72, 0.42]).ball(skin, [0, 3.6, 0], [0.5, 0.42, 0.36])
  for (const k of [-1, 1]) {
    s.ball(skin, [k * 0.25, 4.34, 0.26], [0.29, 0.22, 0.2], [0, 0, 0], 10)
    s.ball(trim, [k * 0.72, 4.62, 0], [0.42, 0.28, 0.42]).spike('#f5dcc0', [k * 0.95, 4.72, 0], 0.13, 0.52, [0, 0, k * -0.8], 6)
    s.spike(skin, [k * 0.46, 5.3, 0], 0.13, 0.55, [0, 0, k * -1.1], 6)
  }
  s.add(new THREE.TorusGeometry(0.5, 0.14, 5, 16).rotateX(Math.PI / 2).scale(1, 1.2, 0.8).translate(0, 3.38, 0), trim).ball(eye, [0, 3.38, 0.46], [0.13, 0.15, 0.09], [0, 0, 0], 8)
  s.limb(skin, [0, 4.7, 0], [0, 4.95, 0], 0.23, 0.2)
  s.face(skin, 5.3, eye, true).ball(bone, [0, 5.44, -0.08], [0.54, 0.52, 0.5], [0, 0, 0], 14).spike(bone, [0, 5.75, 0.36], 0.17, 0.42, [Math.PI - 0.2, 0, 0], 6)
  const tail = new THREE.CatmullRomCurve3([[0, 2.4, -0.7], [0.7, 1.5, -1.3], [1.6, 1.2, -1.2], [2.1, 1.7, -0.9], [2, 2.3, -0.8]].map((p) => new THREE.Vector3(...p as V)))
  return s.add(new THREE.TubeGeometry(tail, 14, 0.11, 5), skin).spike(trim, [2, 2.2, -0.8], 0.24, 0.55, [0, 0, 0.1], 4)
}

const cache = new Map<Kind, THREE.BufferGeometry>()
export function figure(kind: Kind) {
  let g = cache.get(kind)
  if (!g) cache.set(kind, (g = build[kind]()))
  return g
}
