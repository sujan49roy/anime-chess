import * as THREE from 'three'
import { DEEP, Isle, LONG, type Kind } from './isle'
import { BLOOM, Kit, type XYZ } from './kit'

/** What stands on each island: gardens, a fountain, a broken bridge, a mountain of snow, ruins among the stars. */
const TAU = Math.PI * 2, { smoothstep: smooth, lerp, clamp } = THREE.MathUtils
const CREAM = '#dccdb0', PALE = '#eadfc8', SHADE = '#a8967a', GOLD = '#e3ad4b', LIT = '#ffcf7d'

/** Paving: a filled shape with the joints of its stones. */
function paved(g: CanvasRenderingContext2D, x: number, z: number, r: number, color = '#cbb893', joint = '#8f7c5e', r2 = r) {
  g.save(); g.translate(x, z); g.scale(1, r2 / r); g.fillStyle = joint; g.beginPath(); g.arc(0, 0, r + 0.05, 0, TAU); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill()
  g.strokeStyle = joint; g.globalAlpha = 0.6; g.lineWidth = 0.018
  for (let q = r; q > 0.1; q -= 0.19) { g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); const n = Math.max(6, Math.round(q * 17)); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + q * 3; g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a) * Math.max(0, q - 0.19), Math.sin(a) * Math.max(0, q - 0.19)); g.stroke() } }
  g.restore()
}
function path(g: CanvasRenderingContext2D, way: [number, number][], wide: number, color = '#cbb893', joint = '#8f7c5e') {
  const go = () => { g.beginPath(); g.moveTo(...way[0]); for (let i = 1; i < way.length - 1; i++) g.quadraticCurveTo(...way[i], (way[i][0] + way[i + 1][0]) / 2, (way[i][1] + way[i + 1][1]) / 2); g.lineTo(...way.at(-1)!); g.stroke() }
  g.strokeStyle = joint; g.lineWidth = wide + 0.1; go(); g.strokeStyle = color; g.lineWidth = wide; go()
  g.strokeStyle = joint; g.globalAlpha = 0.4; g.lineWidth = wide; g.setLineDash([0.018, 0.17]); g.lineCap = 'butt'; go(); g.setLineDash([]); g.globalAlpha = 1; g.lineCap = 'round'
}
/** A small house of the king: a hall under a dome, two wings and two towers. */
function chateau(k: Kit, at: XYZ, size: number, roof = '#34426a', wall = '#e4d7bd') {
  k.within({ at, size }, () => {
    const slope = '#53658f', windows = (x: number, y: number, z: number, w: number, n: number, turn = 0) => k.within({ at: [x, y, z], turn: [0, turn, 0] }, () => { for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * w; k.box('gold', GOLD, 0.068, 0.15, 0.012, [u, -0.006, 0]); k.box('glow', LIT, 0.046, 0.128, 0.02, [u, 0.004, 0]) } })
    k.box('stone', SHADE, 1.5, 0.07, 0.86, [0, 0, 0]); k.box('stone', PALE, 1.4, 0.04, 0.78, [0, 0.07, 0])
    k.box('stone', wall, 0.62, 0.5, 0.56, [0, 0.1, 0.02], undefined, '#cdbb9a'); for (const s of [-1, 1]) { k.box('stone', wall, 0.4, 0.34, 0.44, [s * 0.48, 0.1, 0], undefined, '#cdbb9a'); k.box('gold', GOLD, 0.44, 0.018, 0.48, [s * 0.48, 0.44, 0]) }
    k.box('gold', GOLD, 0.66, 0.02, 0.6, [0, 0.6, 0.02])
    for (const s of [-1, 1]) {
      k.add('stone', new THREE.CylinderGeometry(0.17, 0.33, 0.17, 4).rotateY(Math.PI / 4), slope, { at: [s * 0.48, 0.545, 0], size: [0.95, 1, 1.02], low: roof })
      k.lathe('stone', wall, [[0.1, 0], [0.095, 0.56], [0.115, 0.58]], 12, { at: [s * 0.7, 0.08, 0.2], low: '#cdbb9a' }); k.lathe('stone', slope, [[0.13, 0], [0.095, 0.08], [0.055, 0.2], [0, 0.34]], 12, { at: [s * 0.7, 0.66, 0.2], low: roof }); k.lathe('gold', GOLD, [[0.02, 0], [0.028, 0.03], [0.006, 0.06], [0, 0.15]], 8, { at: [s * 0.7, 0.98, 0.2] })
      windows(s * 0.48, 0.2, 0.226, 0.34, 3); windows(s * 0.7, 0.42, 0.302, 0.06, 1); windows(s * 0.685, 0.2, 0, 0.36, 3, s * Math.PI / 2)
    }
    windows(0, 0.42, 0.306, 0.5, 4); windows(0, 0.2, -0.265, 1.2, 9, Math.PI)
    // The door between columns.
    k.box('wood', '#6f4326', 0.13, 0.22, 0.02, [0, 0.1, 0.305]); for (const x of [-0.24, -0.1, 0.1, 0.24]) k.lathe('stone', PALE, [[0.028, 0], [0.02, 0.02], [0.018, 0.26], [0.03, 0.28]], 8, { at: [x, 0.1, 0.4] })
    k.box('stone', PALE, 0.6, 0.035, 0.2, [0, 0.38, 0.38]); k.add('stone', new THREE.CylinderGeometry(0.3, 0.3, 0.16, 3).rotateX(Math.PI / 2).rotateZ(Math.PI), PALE, { at: [0, 0.445, 0.4], size: [1, 0.42, 1] })
    k.lathe('stone', PALE, [[0.25, 0], [0.235, 0.02], [0.235, 0.16], [0.265, 0.18]], 20, { at: [0, 0.61, 0.02] }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.box('glow', LIT, 0.04, 0.1, 0.012, [Math.sin(a) * 0.237, 0.65, 0.02 + Math.cos(a) * 0.237], [0, a, 0]) }
    k.lathe('stone', slope, Array.from({ length: 9 }, (_, i) => [0.262 * Math.cos((i / 8) * 1.5), 0.27 * Math.sin((i / 8) * 1.5)] as [number, number]), 20, { at: [0, 0.79, 0.02], low: roof }); k.lathe('gold', GOLD, [[0.05, 0], [0.05, 0.05], [0.02, 0.07], [0.03, 0.1], [0.006, 0.13], [0, 0.26]], 8, { at: [0, 1.05, 0.02] })
  })
}
/** An arbour: arches on pillars, all overgrown with roses. */
function arbour(k: Kit, at: XYZ, turn: number, n: number, bloom: string) {
  k.within({ at, turn: [0, turn, 0] }, () => {
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * 0.42
      for (const s of [-1, 1]) { k.lathe('stone', CREAM, [[0.075, 0], [0.075, 0.05], [0.05, 0.065], [0.044, 0.5], [0.07, 0.525], [0.07, 0.56]], 10, { at: [s * 0.33, 0, z], low: SHADE }); k.heap([s * 0.35, 0.5, z], [0.12, 0.18, 0.13], 10, '#5f9440', { deep: '#2f5a2c', size: 1.5 }); k.heap([s * 0.36, 0.48, z + 0.02], [0.13, 0.2, 0.14], 8, bloom, { tile: BLOOM, size: 0.95 }) }
      k.add('stone', new THREE.TorusGeometry(0.33, 0.034, 6, 18, Math.PI), CREAM, { at: [0, 0.55, z] })
      for (let q = 0; q <= 8; q++) { const a = (q / 8) * Math.PI, p: XYZ = [Math.cos(a) * 0.34, 0.57 + Math.sin(a) * 0.34, z]; k.heap(p, [0.11, 0.1, 0.13], 8, '#5a8f3e', { deep: '#305c2e', size: 1.4 }); k.heap([p[0] * 1.06, p[1] + 0.03, z], [0.12, 0.11, 0.14], 8, bloom, { tile: BLOOM, size: 0.95 }) }
    }
  })
}
const cypress = (k: Kit, x: number, z: number, h: number, y = 0) => { k.trunk([[x, y, z], [x, y + 0.05, z], [x, y + 0.12, z]], 0.02, 0.02, '#5a4033'); for (let i = 0; i < 5; i++) { const u = i / 5; k.heap([x, y + h * (0.16 + u * 0.72), z], [h * 0.15 * (1.1 - u * 0.9), h * 0.13, h * 0.15 * (1.1 - u * 0.9)], 13, '#4f8a45', { deep: '#234a2e', size: 1.25 }) } }
/** A column, whole or broken off, with a fluted shaft. */
function column(k: Kit, at: XYZ, h: number, r: number, stone: string, whole = true) {
  const low = new THREE.Color(stone).multiplyScalar(0.6).getStyle()
  k.within({ at }, () => {
    k.box('stone', stone, r * 3, r * 0.6, r * 3, [0, 0, 0], undefined, low); k.lathe('stone', stone, [[r * 1.4, r * 0.6], [r * 1.35, r * 0.95], [r * 1.02, r * 1.2]], 14, { low })
    const g = new THREE.CylinderGeometry(r * 0.86, r, h, 20, 5).translate(0, h / 2 + r * 1.1, 0), p = g.attributes.position, top = h + r * 1.1
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = Math.round((a / TAU) * 20) % 2 ? 0.9 : 1; p.setXYZ(i, p.getX(i) * f, !whole && p.getY(i) > top - 0.01 ? top - 0.5 * r - r * 1.3 * (0.5 + 0.5 * Math.sin(a * 2 + at[0] * 9)) : p.getY(i), p.getZ(i) * f) }
    g.computeVertexNormals(); k.add('stone', g, stone, { low })
    if (whole) { k.lathe('stone', stone, [[r * 0.9, 0], [r * 1.35, r * 0.5], [r * 1.35, r * 0.7]], 14, { at: [0, top, 0] }); k.box('stone', stone, r * 3, r * 0.45, r * 3, [0, top + r * 0.7, 0]) }
  })
}
/** A tree that has burnt down to its boughs. */
function dead(k: Kit, x: number, z: number, h: number, color = '#2c2030') {
  const r = k.random, grow = (from: XYZ, dir: THREE.Vector3, long: number, w: number, left: number) => {
    const to = dir.clone().multiplyScalar(long).add(new THREE.Vector3(...from)), mid = to.clone().lerp(new THREE.Vector3(...from), 0.5).add(new THREE.Vector3((r() - 0.5) * long * 0.25, 0, (r() - 0.5) * long * 0.25))
    k.trunk([from, mid.toArray() as XYZ, to.toArray() as XYZ], w, w * 0.55, color)
    if (left) for (let i = 0; i < (left > 2 ? 3 : 2); i++) grow(to.toArray() as XYZ, dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.7, (r() - 0.25) * 0.7, (r() - 0.5) * 1.7)).normalize(), long * (0.55 + r() * 0.25), w * 0.5, left - 1)
  }
  grow([x, -0.02, z], new THREE.Vector3((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), h * 0.42, h * 0.045, 3)
}
/** A pole with a torn banner of Blackthorn. */
function banner(k: Kit, x: number, z: number, h: number, lean: number, cloth = '#35204f') {
  k.within({ at: [x, 0, z], turn: [0, 0, lean] }, () => {
    k.tube('wood', '#3b2b33', [[0, 0, 0], [0, h / 2, 0], [0, h, 0]], 0.018, 6); k.add('gold', new THREE.ConeGeometry(0.035, 0.12, 6), '#b9905a', { at: [0, h + 0.06, 0] })
    const g = new THREE.PlaneGeometry(0.62, 0.34, 14, 6), p = g.attributes.position, out: number[] = [], idx = g.index!
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.62 + 0.5, v = p.getY(i) / 0.34 + 0.5, tear = u > 0.62 ? (u - 0.62) * 0.7 * Math.sin(v * 19) : 0; out.push(0.02 + (u + tear) * 0.6, h - 0.05 - (1 - v) * 0.34 * (1 - u * 0.3) - u * 0.07, Math.sin(u * 7 + v) * 0.05 * u) }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setIndex(idx.clone()); o.computeVertexNormals(); k.add('cloth', o, cloth, { low: '#1c1030' })
    for (const y of [0.13, 0.22]) k.box('glow', '#8f55ff', 0.12, 0.018, 0.004, [0.2, h - y - 0.02, 0.045], [0, 0, y > 0.2 ? 0.7 : -0.7])
  })
}
function rubble(k: Kit, i: Isle, n: number, color: string, keep: (x: number, z: number) => boolean = () => true, size = 1) {
  const r = k.random, c = new THREE.Color(color)
  for (let q = 0; q < n; q++) { const [x, , z] = i.spot(r() * TAU, Math.sqrt(r()) * 0.92); if (!keep(x, z)) continue; const s = (0.03 + r() ** 3 * 0.13) * size; k.add('rock', new THREE.DodecahedronGeometry(1, 0), c.clone().multiplyScalar(0.7 + r() * 0.6).getStyle(), { at: [x, s * 0.3, z], turn: [r() * 3, r() * 3, r() * 3], size: [s * 1.3, s * 0.8, s] }) }
}

// ---------------------------------------------------------------- the eight stories

function whitehaven(k: Kit, i: Isle) {
  const GREEN = '#7ba244', DARK = '#2c5a2b'
  i.rail(k, 0.42, 1.36); i.rail(k, 1.78, 2.5); i.rail(k, 2.86, 3.5); i.rail(k, 5.2, 5.75)
  for (const [x, z, h] of [[-2.2, -0.35, 1.75], [-1.55, -1.2, 1.5], [-2.25, 0.62, 1.05], [-1.42, 0.55, 1.12], [2.1, -0.55, 1.2], [1.55, -1.15, 1.25], [2.35, 0.25, 0.9], [0.62, -1.55, 0.95]]) k.tree(x, z, h, GREEN, DARK, { wide: 1.12 })
  arbour(k, [-0.55, 0, -0.1], 0.5, 3, '#f7a9c6'); arbour(k, [0.55, 0, -0.78], -0.35, 2, '#ffd9e6')
  for (const [x, z, r, f] of [[0.95, 0.98, 0.36, '#fff6e6'], [0.4, 1.3, 0.24, '#fff6e6'], [1.5, 0.72, 0.26, '#fff6e6'], [-0.95, 1.12, 0.3, '#fff6e6'], [-1.5, 1.22, 0.24, '#ffd3e0'], [-1.95, 1.05, 0.2, '#fff6e6'], [1.2, -0.35, 0.25, '#ffc9dc'], [-1.15, -0.62, 0.27, '#f7a9c6'], [2.05, 0.85, 0.2, '#ffe9c4'], [-2.6, 0.1, 0.22, ''], [2.65, -0.3, 0.2, '#fff6e6'], [-0.3, -1.6, 0.25, '#fff6e6']] as const) k.bush(x, z, r, '#649c3b', DARK, f || undefined)
  for (const [x, z, h] of [[1.05, 0.2, 0.62], [0.98, -0.62, 0.6], [-1.02, 0.3, 0.55], [1.75, -0.1, 0.55]]) cypress(k, x, z, h)
  i.meadow(k, 150, '#6da23c', (x, z) => Math.hypot(x - 0.2, z - 0.42) > 0.85, ['#fff3da', '#ffd0df', '#ffe08c'])
  i.ivy(k, [0.72, 2.2, 3.3])
  // The palace stands on a rock of its own, behind the garden.
  k.within({ at: [-0.35, 0.42, -2.95] }, () => {
    k.lathe('rock', '#8b8174', [[0, -1.2], [0.2, -0.85], [0.42, -0.62], [0.72, -0.34], [1.02, -0.2], [1.2, -0.04], [1.2, 0]], 22, { size: [1.12, 1, 0.8], low: '#3a3144' }); k.lathe('snow', '#7fae4a', [[1.21, -0.02], [1.16, 0.03], [0.8, 0.07], [0, 0.1]], 26, { size: [1.12, 1, 0.8] })
    chateau(k, [0.1, 0.08, -0.08], 0.82); for (const [x, z, h] of [[-0.95, 0.05, 0.42], [-0.72, -0.3, 0.5], [0.98, -0.1, 0.46], [0.86, 0.32, 0.34]]) k.tree(x, z, h, '#77ab42', DARK, { y: 0.05 }); cypress(k, -0.62, 0.28, 0.5, 0.05); k.bush(0.4, 0.52, 0.11, '#649c3b', DARK, '#fff0dc', { y: 0.06 }); k.bush(-0.25, 0.55, 0.12, '#649c3b', DARK, '#ffd3e0', { y: 0.06 })
  })
}
function fountain(k: Kit, i: Isle) {
  const at: XYZ = [-0.25, 0, -0.1], low = '#b9a47e'
  k.lathe('stone', CREAM, [[1.2, 0], [1.2, 0.05], [1.06, 0.07], [1.06, 0.2], [1.12, 0.22], [1.12, 0.27], [0.98, 0.27], [0.98, 0.1]], 48, { at, low }); k.tube('gold', GOLD, Array.from({ length: 32 }, (_, q) => [at[0] + Math.cos((q / 32) * TAU) * 1.125, 0.245, at[2] + Math.sin((q / 32) * TAU) * 1.125]), 0.014, 5, true, 64)
  k.lathe('stone', CREAM, [[0.34, 0.08], [0.3, 0.3], [0.16, 0.36], [0.13, 0.56], [0.2, 0.64], [0.52, 0.72], [0.62, 0.82], [0.6, 0.85], [0.5, 0.8], [0.12, 0.8], [0.09, 1.0], [0.1, 1.1], [0.34, 1.16], [0.4, 1.24], [0.385, 1.26], [0.3, 1.22], [0.08, 1.22], [0.055, 1.38], [0.06, 1.46], [0.2, 1.5], [0.235, 1.56], [0.17, 1.545], [0.04, 1.545], [0.03, 1.62]], 32, { at, low })
  for (const [r, y] of [[0.612, 0.84], [0.392, 1.25], [0.228, 1.558], [0.135, 0.44]]) k.add('gold', new THREE.TorusGeometry(r, 0.012, 5, 32).rotateX(Math.PI / 2), GOLD, { at: [at[0], y, at[2]] })
  k.lathe('gold', '#efbd5c', [[0.05, 0], [0.075, 0.05], [0.04, 0.1], [0.055, 0.15], [0.02, 0.2], [0, 0.32]], 10, { at: [at[0], 1.6, at[2]] })
  for (let q = 0; q < 12; q++) { const a = (q / 12) * TAU; k.box('stone', PALE, 0.09, 0.2, 0.05, [at[0] + Math.sin(a) * 1.07, 0.04, at[2] + Math.cos(a) * 1.07], [0, a, 0], low); k.ball('gold', GOLD, 0.02, [at[0] + Math.sin(a) * 0.615, 0.79, at[2] + Math.cos(a) * 0.615], 6) }
  i.rail(k, 0.5, 1.4); i.rail(k, 5.85, 6.45); i.rail(k, 1.76, 2.2)
  const PINK = '#f79ac0', ROSE = '#c2507f'
  for (const [x, z, h] of [[1.75, -0.95, 1.65], [2.3, -0.2, 1.3], [1.0, -1.5, 1.25], [2.25, 0.62, 0.85], [-2.15, -0.75, 1.1]]) k.tree(x, z, h, PINK, ROSE, { tile: BLOOM, wide: 1.2, also: '#9db95a' })
  for (const [x, z, r, f] of [[-1.75, 0.85, 0.36, '#f58db4'], [-1.15, 1.3, 0.3, '#ff9fc2'], [-0.5, 1.52, 0.27, '#f277a6'], [0.15, 1.48, 0.25, '#ffb8d2'], [-2.35, 0.3, 0.32, '#ff9fc2'], [1.35, 0.95, 0.27, '#f58db4'], [-1.6, -1.05, 0.3, '#ffb8d2'], [0.2, -1.7, 0.26, '#f58db4'], [-0.75, -1.65, 0.24, '#fff0dc'], [2.62, 0.1, 0.2, '#f58db4'], [1.25, 0.1, 0.16, '#ffb8d2']] as const) k.bush(x, z, r, '#5d9139', '#2b5a2b', f)
  i.meadow(k, 120, '#6b9c3e', (x, z) => Math.hypot(x + 0.25, z + 0.1) > 1.4, ['#ffc2d6', '#fff3da']); i.ivy(k, [0.62, 1.1, 2.0, 5.9])
}
function battlefield(k: Kit, i: Isle) {
  const STONE = '#6a5a7a', LOW = '#33283f', top = (x: number) => 0.1 + 0.62 * Math.max(0, 1 - (x / 1.75) ** 2) ** 0.9, r = k.random
  // The bridge: a flat arch of dark stone. Part of its parapet has fallen.
  const s = new THREE.Shape(); s.moveTo(-1.85, 0); for (let q = 0; q <= 24; q++) { const x = lerp(-1.85, 1.85, q / 24); s.lineTo(x, top(x) + 0.03) } s.lineTo(1.85, 0); s.lineTo(0.98, 0); for (let q = 0; q <= 20; q++) { const a = (q / 20) * Math.PI; s.lineTo(Math.cos(a) * 0.98, Math.sin(a) * 0.5) } s.closePath()
  k.add('stone', new THREE.ExtrudeGeometry(s, { depth: 0.76, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.38), STONE, { at: [-0.15, 0, -0.1], low: LOW })
  for (const z of [-0.4, 0.4]) {
    for (let q = 0; q <= 17; q++) { const a = (q / 17) * Math.PI; k.add('stone', new THREE.BoxGeometry(0.17, 0.13, 0.07), '#85748f', { at: [-0.15 + Math.cos(a) * 1.04, Math.sin(a) * 0.55, -0.1 + z], turn: [0, 0, a - Math.PI / 2] }) }
    for (let q = 0; q <= 12; q++) {
      const x = lerp(-1.8, 1.8, q / 12), gone = z > 0 ? q === 7 || q === 8 : q === 3, big = q % 4 === 0
      if (gone) continue
      k.box('stone', STONE, big ? 0.13 : 0.07, big ? 0.36 : 0.26, big ? 0.13 : 0.08, [-0.15 + x, top(x), -0.1 + z * 0.9], undefined, LOW); if (big) k.lathe('stone', '#85748f', [[0.08, 0], [0.08, 0.02], [0.03, 0.05], [0.05, 0.09], [0, 0.14]], 8, { at: [-0.15 + x, top(x) + 0.36, -0.1 + z * 0.9] })
      if (q < 12 && !(z > 0 ? q === 6 : q === 2)) { const x2 = lerp(-1.8, 1.8, (q + 1) / 12), y1 = top(x) + 0.26, y2 = top(x2) + 0.26; k.add('stone', new THREE.BoxGeometry(Math.hypot(x2 - x, y2 - y1), 0.05, 0.1), '#85748f', { at: [-0.15 + (x + x2) / 2, (y1 + y2) / 2, -0.1 + z * 0.9], turn: [0, 0, Math.atan2(y2 - y1, x2 - x)] }); for (const u of [0.3, 0.7]) { const xx = lerp(x, x2, u); k.box('stone', STONE, 0.03, 0.22, 0.04, [-0.15 + xx, top(xx), -0.1 + z * 0.9], undefined, LOW) } }
    }
  }
  // What is left of a gatehouse, columns, and shards of the dark that pushed out of the ground.
  for (const [x, z, h] of [[2.05, -0.75, 0.75], [1.62, -1.1, 0.5], [2.4, -0.3, 0.4], [-1.9, -0.95, 0.55], [-1.35, -1.35, 0.35], [0.55, -1.45, 0.45]]) column(k, [x, 0, z], h, 0.09, STONE, false)
  k.box('stone', STONE, 0.5, 0.62, 0.36, [1.15, 0, -1.25], [0, 0.3, 0], LOW); k.box('stone', STONE, 0.3, 0.92, 0.3, [1.35, 0, -1.4], [0, 0.3, 0.05], LOW); for (const u of [-1, 0, 1]) k.box('stone', STONE, 0.09, 0.12, 0.09, [1.33 + u * 0.12, 0.9, -1.4 - u * 0.03], [0, 0.3, 0.05])
  for (let q = 0; q < 24; q++) { const a = r() * TAU, d = 0.72 + r() * 0.24; if (!i.clear(a, 0.24)) continue; const at = i.spot(a, d, -0.05), h = 0.14 + r() ** 2 * 0.5; k.add('rock', new THREE.ConeGeometry(0.1, 1, 5).translate(0, 0.45, 0), '#4b3866', { at, turn: [(r() - 0.5) * 0.7, r() * 3, (r() - 0.5) * 0.7], size: [0.8 + r() * 0.7, h, 0.8 + r() * 0.5], low: '#1d1529' }) }
  dead(k, -2.25, -0.2, 1.35); dead(k, 2.35, 0.45, 1.1); dead(k, -1.75, 0.95, 0.75); dead(k, 0.2, -1.6, 0.9); dead(k, -2.0, -1.1, 0.9)
  banner(k, -1.62, 0.62, 1.15, 0.1); banner(k, 1.72, -0.55, 1.35, -0.08); banner(k, 0.95, 1.25, 0.85, 0.24)
  rubble(k, i, 130, '#4a3d5a', (x, z) => Math.abs(z + 0.1) > 0.45 || Math.abs(x) > 1.8); rubble(k, i, 26, '#57496a', (x, z) => z > 0.4, 2)
  i.fires.push([-1.28, 0.03, 1.12], [1.35, 0.03, 0.72], [0.35, 0.03, 1.45], [-2.3, 0.03, 0.45], [2.2, 0.03, -0.35])
  for (const [x, , z] of i.fires) for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU; k.add('wood', new THREE.CylinderGeometry(0.016, 0.022, 0.26, 5), '#241a1c', { at: [x + Math.cos(a) * 0.05, 0.05, z + Math.sin(a) * 0.05], turn: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1] }) }
  i.meadow(k, 60, '#4a3a5e', (_, z) => Math.abs(z + 0.1) > 0.5, [], 0.2)
}
function nightGarden(k: Kit, i: Isle) {
  for (const [x, z, h] of [[2.35, -0.6, 1.05], [2.55, 0.05, 0.8], [2.1, 0.55, 0.6], [-2.45, -0.45, 1.0], [-2.6, 0.2, 0.72], [-2.15, 0.62, 0.55], [1.7, -1.4, 0.9], [-1.6, -1.45, 0.95]]) k.fir(x, z, h, '#3f6470', '#dfe9fb')
  i.rail(k, 0.35, 1.32); i.rail(k, 1.82, 2.8)
  for (const [x, z, r] of [[-1.4, 1.15, 0.17], [-0.85, 1.32, 0.16], [0.85, 1.32, 0.16], [1.4, 1.15, 0.17], [-1.85, 0.95, 0.15], [1.85, 0.92, 0.15]]) k.bush(x, z, r, '#587f78', '#29474f', '#dfe6ff', { share: 0.7 })
  i.meadow(k, 90, '#6d8f8a', (x, z) => Math.abs(x) > 0.35 && z > 0.5, ['#dfe6ff', '#c9b8ff']); i.ivy(k, [1.05, 2.1], '#4f7466')
}
function cathedral(k: Kit, i: Isle) {
  const o = { wide: 1.15, also: '#b5752a' }
  for (const [x, z, h] of [[-2.25, -0.2, 1.05], [-2.0, 0.55, 0.82], [-2.55, 0.28, 0.6], [2.2, -0.35, 1.1], [2.35, 0.4, 0.8], [1.9, 0.85, 0.62], [-1.75, -1.15, 1.0], [1.7, -1.2, 1.05]]) k.tree(x, z, h, '#efb035', '#a8621c', o)
  i.rail(k, 0.62, 1.3); i.rail(k, 1.84, 2.52)
  for (const [x, z, r] of [[-1.45, 1.22, 0.17], [1.45, 1.18, 0.17], [-0.9, 1.4, 0.13], [0.9, 1.4, 0.13]]) k.bush(x, z, r, '#8f8c3a', '#5b4f22', '#ffd37a', { share: 0.7 })
  i.meadow(k, 130, '#b59a44', (x, z) => Math.abs(x) > 1.35 || z > 1.35, ['#ffd37a', '#fff0d0']); i.ivy(k, [0.95, 2.3, 4.2], '#b08a38')
}
function mountain(k: Kit, i: Isle) {
  // One great mountain of snow with bare rock where it is steep, and two smaller ones before it.
  const N = 72, seed = 4.7, wave = (x: number, z: number) => { let v = 0, a = 0.5, f = 1.5; for (let q = 0; q < 5; q++) { v += a * (1 - Math.abs(Math.sin(x * f * 1.3 + seed * q + Math.sin(z * f * 0.9 + q) * 1.2) * Math.cos(z * f * 1.1 - q * 2 + Math.sin(x * f * 0.7) * 1.1))); a *= 0.5; f *= 1.95 } return v }
  const peaks = [[0.25, -0.55, 1.95, 1.5], [-1.25, -0.5, 1.25, 1.02], [1.55, -0.62, 1.2, 0.98], [-0.45, -1.15, 1.35, 1.05]], high = (x: number, z: number) => { let y = 0; for (const [px, pz, h, w] of peaks) { const d = Math.hypot(x - px, (z - pz) * 1.12) / w; y = Math.max(y, h * Math.max(0, 1 - d) ** 1.12 * (0.52 + 0.62 * wave(x * 1.2 + px, z * 1.2))) } return y }
  const p: number[] = [], c: number[] = [], idx: number[] = [], snow = new THREE.Color('#d3dcec'), blue = new THREE.Color('#8499c4'), stone = new THREE.Color('#525b72'), t = new THREE.Color()
  for (let j = 0; j <= N; j++) for (let q = 0; q <= N; q++) { const a = (q / N) * TAU, d = (j / N) * 0.96, [x, , z] = i.spot(a, d), y = high(x, z), e = 0.05, steep = Math.hypot(high(x + e, z) - y, high(x, z + e) - y) / e; p.push(x, y - 0.012, z); t.copy(snow).lerp(blue, clamp(0.55 - wave(x * 2, z * 2) * 0.6 + (y < 0.1 ? 0.12 : 0), 0, 0.7)).lerp(stone, smooth(steep, 1.45, 2.5) * 0.85); c.push(t.r, t.g, t.b) }
  for (let j = 0; j < N; j++) for (let q = 0; q < N; q++) { const a = j * (N + 1) + q, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); k.add('snow', g, '')
  // The road to the temple, with lanterns, and two cottages that nobody lives in any more.
  const road: XYZ[] = [[-1.7, 0, 1.45], [-0.9, 0, 1.15], [-0.2, 0, 1.22], [0.55, 0, 1.0], [0.7, 0, 0.72], [0.25, 0, 0.5]], way = new THREE.CatmullRomCurve3(road.map((v) => new THREE.Vector3(...v)))
  for (let q = 0; q < 34; q++) { const v = way.getPointAt(q / 33), b = way.getTangentAt(q / 33); k.add('stone', new THREE.CylinderGeometry(0.11, 0.12, 0.03, 7), '#9aa3ba', { at: [v.x, high(v.x, v.z) + 0.012, v.z], turn: [0, q * 1.3, 0], size: [1.2, 1, 0.8] }); if (q % 8 === 3) { const x = v.x - b.z * 0.2, z = v.z + b.x * 0.2, y = high(x, z); k.tube('wood', '#4a3b3f', [[x, y, z], [x, y + 0.12, z], [x, y + 0.26, z]], 0.012, 5); k.box('glow', '#ffc773', 0.05, 0.07, 0.05, [x, y + 0.26, z]); k.add('wood', new THREE.ConeGeometry(0.055, 0.045, 4), '#4a3b3f', { at: [x, y + 0.35, z], turn: [0, 0.78, 0] }) } }
  cottage(k, [-1.35, high(-1.35, 0.72) - 0.02, 0.72], 0.5, 0.92, SNOWED); cottage(k, [1.55, high(1.55, 0.92) - 0.02, 0.92], -0.45, 0.85, SNOWED)
  for (const [x, z, h] of [[-2.35, 0.35, 0.85], [-2.05, 0.8, 0.6], [-2.5, -0.35, 0.7], [2.35, 0.3, 0.8], [2.1, 0.75, 0.6], [2.55, -0.2, 0.62], [1.05, 1.35, 0.5], [-0.65, 0.62, 0.55], [1.15, 0.42, 0.5], [-1.95, 1.2, 0.42], [2.0, -1.1, 0.7]]) k.fir(x, z, h, '#48666f', '#d5dfef', high(x, z))
}
function ruins(k: Kit, i: Isle) {
  const STONE = '#c3c3d6', low = '#7d7c98', r = k.random
  for (const [n, w] of [[0, 1.72], [1, 1.52], [2, 1.34]]) k.lathe('stone', STONE, [[w, 0], [w, 0.075], [0, 0.075]], 40, { at: [0, n * 0.075, -0.1], low })
  // Columns in a ring. Some still carry their beam, and some do not.
  const R = 1.12, n = 10, at = (q: number, d = R): XYZ => { const a = (q / n) * TAU + 0.314; return [Math.cos(a) * d, 0.225, -0.1 + Math.sin(a) * d] }, tall = [0.4, 0, 0.5, 1, 1, 1, 1, 1, 0.62, 0.25]
  for (let q = 0; q < n; q++) { const h = tall[q]; if (h) column(k, at(q), h === 1 ? 1.25 : h * 1.25, 0.095, STONE, h === 1); if (h === 1 && tall[(q + 1) % n] === 1) { const [x, , z] = at(q), [u, , w] = at(q + 1), long = Math.hypot(u - x, w - z); for (const [y, t, c] of [[1.62, 0.15, STONE], [1.77, 0.06, '#e4e3f2']] as const) k.box('stone', c, long + 0.12, t, t > 0.1 ? 0.2 : 0.27, [(x + u) / 2, y, (z + w) / 2], [0, -Math.atan2(w - z, u - x), 0]); k.box('gold', '#d8a850', long, 0.018, 0.21, [(x + u) / 2, 1.66, (z + w) / 2], [0, -Math.atan2(w - z, u - x), 0]) } }
  for (const [x, z, turn] of [[1.75, 0.95, 0.5], [-1.7, 0.95, -0.7], [0.65, 1.5, 1.4]]) for (let q = 0; q < 3; q++) k.add('stone', new THREE.CylinderGeometry(0.092, 0.095, 0.27, 18).rotateZ(Math.PI / 2), STONE, { at: [x + Math.cos(turn) * q * 0.31, 0.09, z - Math.sin(turn) * q * 0.31], turn: [q * 0.7, turn + (r() - 0.5) * 0.2, 0] })
  k.lathe('stone', '#e4e3f2', [[0.42, 0], [0.42, 0.05], [0.3, 0.07], [0.24, 0.26], [0.33, 0.3], [0.33, 0.34], [0, 0.34]], 24, { at: [0, 0.225, -0.1], low }); k.add('gold', new THREE.TorusGeometry(0.33, 0.014, 5, 32).rotateX(Math.PI / 2), GOLD, { at: [0, 0.55, -0.1] })
  i.things.push({ name: 'astral-crown', at: [0, 0.98, -0.1], size: 0.3, float: true })
  for (let q = 0; q < 26; q++) { const a = r() * TAU, d = 0.74 + r() * 0.2; if (!i.clear(a, 0.2)) continue; k.add('snow', new THREE.ConeGeometry(0.075, 1, 5).translate(0, 0.42, 0), '#cfe4ff', { at: i.spot(a, d, -0.02), turn: [(r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6], size: [1, 0.16 + r() ** 2 * 0.5, 1], low: '#6f8fce' }) }
  rubble(k, i, 70, '#9a9ab4'); i.meadow(k, 40, '#8fa3c8', (x, z) => Math.hypot(x, z) > 1.7, ['#dfe9ff'])
}
function court(k: Kit, i: Isle) {
  i.rail(k, 0.3, 1.4); i.rail(k, 1.74, 2.84); i.rail(k, 3.4, 4.5); i.rail(k, 4.95, 6.0)
  for (const s of [-1, 1]) for (const z of [-1.05, 0.25]) { column(k, [s * 1.98, 0, z - 0.1], 0.85, 0.085, s > 0 ? '#4a3f63' : i.kind.dark ? '#b9b2c8' : '#f3ead8'); k.add('glow', new THREE.OctahedronGeometry(0.075), s < 0 ? '#ffd98a' : '#a06bff', { at: [s * 1.98, 1.2, z - 0.1], size: [1, 1.5, 1] }) }
}
function heart(k: Kit, i: Isle) {
  const dark = i.kind.dark
  for (const [n, w] of [[0, 1.75], [1, 1.45], [2, 1.15]]) { k.lathe('stone', dark ? ['#3d3752', '#494160', '#565070'][n] : PALE, [[w, 0], [w, 0.1], [0, 0.1]], 48, { at: [0, n * 0.1, 0], size: [1.2, 1, 1], low: dark ? '#26213a' : '#c9b48c' }); k.add('gold', new THREE.TorusGeometry(w, 0.014, 5, 64).rotateX(Math.PI / 2), GOLD, { at: [0, n * 0.1 + 0.1, 0], size: [1.2, 1, 1] }) }
  for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU + 0.39; if (!i.clear(a, 0.3)) continue; const [x, , z] = i.spot(a, 0.8); k.add('snow', new THREE.ConeGeometry(0.11, 1, 5).translate(0, 0.45, 0), dark ? '#a27be0' : '#fff1cf', { at: [x, 0, z], turn: [(q % 3 - 1) * 0.2, q, 0.14], size: [1, 0.5 + (q % 3) * 0.2, 1], low: dark ? '#3b2470' : '#d9a24a' }) }
}
interface Hut { wall: string; low: string; roof: string; snow?: string; lit?: string | null; beams?: string }
const SNOWED: Hut = { wall: '#8a7f86', low: '#554c58', roof: '#54403c', snow: '#d9e2f0', lit: '#ffb65c' }
/** A cottage with a steep roof, a chimney, beams and small windows. */
function cottage(k: Kit, at: XYZ, turn: number, size: number, o: Hut) {
  k.within({ at, turn: [0, turn, 0], size }, () => {
    const beam = o.beams ?? '#4a352c'
    k.box('stone', '#6f6670', 0.68, 0.05, 0.5, [0, 0, 0]); k.box('stone', o.wall, 0.62, 0.3, 0.44, [0, 0.03, 0], undefined, o.low)
    k.add('stone', new THREE.CylinderGeometry(0.22, 0.22, 0.6, 3).rotateZ(Math.PI / 2).rotateX(Math.PI), o.wall, { at: [0, 0.37, 0], size: [1, 0.72, 1] })
    for (const u of [-1, 1]) {
      for (let q = 0; q < 5; q++) k.add('wood', new THREE.BoxGeometry(0.75, 0.022, 0.095), new THREE.Color(o.roof).multiplyScalar(0.82 + 0.09 * ((q * 2 + 1) % 5)).getStyle(), { at: [0, 0.295 + q * 0.058, u * (0.292 - q * 0.066)], turn: [u * 0.6, 0, 0] })
      if (o.snow) k.add('snow', new THREE.BoxGeometry(0.74, 0.045, 0.37), o.snow, { at: [0, 0.448, u * 0.15], turn: [u * 0.72, 0, 0] })
      for (const x of [-0.31, 0.31]) k.box('wood', beam, 0.035, 0.3, 0.035, [x, 0.03, u * 0.215]); k.box('wood', beam, 0.62, 0.03, 0.02, [0, 0.17, u * 0.225])
    }
    k.box('stone', '#6f6670', 0.1, 0.42, 0.1, [0.18, 0.3, -0.08]); if (o.snow) k.box('snow', o.snow, 0.12, 0.03, 0.12, [0.18, 0.72, -0.08])
    k.box('wood', '#3f2d28', 0.1, 0.2, 0.02, [0, 0.03, 0.225]); k.box('stone', '#8b828a', 0.16, 0.025, 0.1, [0, 0, 0.29])
    for (const u of [-0.2, 0.2]) { k.box('wood', beam, 0.11, 0.12, 0.012, [u, 0.115, 0.22]); if (o.lit === null) k.box('wood', '#17131c', 0.08, 0.09, 0.02, [u, 0.13, 0.22]); else k.box('glow', o.lit ?? '#ffb65c', 0.08, 0.09, 0.02, [u, 0.13, 0.22]) }
    if (o.lit !== null) k.box('glow', o.lit ?? '#ffb65c', 0.02, 0.09, 0.08, [0.305, 0.13, 0])
  })
}
/** A cart with sacks of grain. */
function cart(k: Kit, at: XYZ, turn: number, size: number, sacks = 5, snow?: string) {
  k.within({ at, turn: [0, turn, 0], size }, () => {
    const wood = '#7a5233', r = k.random
    k.box('wood', wood, 0.62, 0.03, 0.34, [0, 0.17, 0]); for (const s of [-1, 1]) { k.box('wood', '#8a6040', 0.62, 0.1, 0.02, [0, 0.19, s * 0.17]); k.tube('wood', '#5d3f2a', [[0.28, 0.18, s * 0.1], [0.55, 0.13, s * 0.1], [0.78, 0.05, s * 0.1]], 0.014, 5) } k.box('wood', '#8a6040', 0.02, 0.1, 0.34, [-0.3, 0.19, 0])
    for (const x of [-0.17, 0.15]) for (const s of [-1, 1]) { k.add('wood', new THREE.TorusGeometry(0.12, 0.016, 5, 18), '#4e3423', { at: [x, 0.13, s * 0.21] }); for (let q = 0; q < 4; q++) k.add('wood', new THREE.BoxGeometry(0.23, 0.014, 0.014), '#6a4830', { at: [x, 0.13, s * 0.21], turn: [0, 0, (q / 4) * Math.PI] }) }
    for (let q = 0; q < sacks; q++) k.lathe('cloth', '#cdb084', [[0, 0], [0.075, 0.01], [0.09, 0.06], [0.07, 0.12], [0.025, 0.15], [0.04, 0.175], [0, 0.17]], 10, { at: [-0.2 + (q % 3) * 0.17, 0.19 + Math.floor(q / 3) * 0.11, (r() - 0.5) * 0.12], turn: [(r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4], low: '#8f744e' })
    if (snow) k.box('snow', snow, 0.5, 0.05, 0.28, [-0.02, 0.2, 0])
  })
}
/** A stream across the land: its bed, its shining water, and stones along it. */
function stream(k: Kit, way: [number, number][], wide: number, tint = '#5d93b8', bank = '#8d8678') {
  const c = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = 46, r = k.random
  const strip = (w: number, y: number, stuff: 'stone' | 'glow', color: string) => { const p: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const a = c.getPointAt(i / n), t = c.getTangentAt(i / n), q = w * (0.5 + 0.09 * Math.sin(i * 1.3)); p.push(a.x - t.z * q, y, a.z + t.x * q, a.x + t.z * q, y, a.z - t.x * q); if (i < n) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); k.add(stuff, g, color) }
  strip(wide + 0.16, 0.006, 'stone', bank); strip(wide, 0.012, 'glow', new THREE.Color(tint).multiplyScalar(0.62).getStyle())
  for (let q = 0; q < 5; q++) { const off = (q - 2) * wide * 0.17, p: XYZ[] = []; for (let i = 0; i <= 14; i++) { const u = clamp(q * 0.16 + (i / 14) * 0.36, 0, 1), a = c.getPointAt(u), t = c.getTangentAt(u); p.push([a.x - t.z * off, 0.014, a.z + t.x * off]) } k.tube('glow', new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.42).getStyle(), p, 0.006, 3) }
  for (let i = 0; i < 44; i++) { const u = r(), a = c.getPointAt(u), t = c.getTangentAt(u), q = (r() < 0.5 ? -1 : 1) * (wide * 0.56 + r() * 0.07), z = 0.03 + r() * 0.05; k.add('rock', new THREE.DodecahedronGeometry(z, 0), new THREE.Color(bank).multiplyScalar(0.75 + r() * 0.5).getStyle(), { at: [a.x - t.z * q, 0.01, a.z + t.x * q], turn: [r() * 3, r() * 3, 0], size: [1.3, 0.7, 1] }) }
}
/** The stone table by the river with a board on it, where two boys once played. */
function table(k: Kit, at: XYZ, size: number) {
  k.within({ at, size, turn: [0, 0.4, 0] }, () => {
    k.lathe('stone', '#a59c90', [[0.2, 0], [0.16, 0.05], [0.09, 0.1], [0.1, 0.24], [0.3, 0.29], [0.31, 0.35], [0, 0.35]], 14, { low: '#6e665e' }); k.box('wood', '#5a3c28', 0.4, 0.02, 0.4, [0, 0.35, 0])
    for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) k.box('stone', (x + z) % 2 ? '#e8dcc2' : '#3a2f4a', 0.046, 0.008, 0.046, [(x - 3.5) * 0.046, 0.368, (z - 3.5) * 0.046])
    for (let q = 0; q < 12; q++) k.lathe('stone', q % 2 ? '#f4ead2' : '#2b2238', [[0.017, 0], [0.009, 0.018], [0.013, 0.04], [0, 0.055]], 7, { at: [((q * 5) % 8 - 3.5) * 0.046, 0.376, ((q * 3) % 7 - 3) * 0.046] })
    for (const s of [-1, 1]) k.lathe('stone', '#978d80', [[0.13, 0], [0.11, 0.04], [0.1, 0.15], [0.14, 0.18], [0, 0.185]], 12, { at: [s * 0.5, 0, 0], low: '#645c54' })
  })
}
/** Lanterns on a line from one place to another, hanging in a bow. */
function lanterns(k: Kit, from: XYZ, to: XYZ, n: number, tints = ['#ffb84f', '#ff8f4a', '#ffd98a']) {
  const at = (u: number): XYZ => [lerp(from[0], to[0], u), lerp(from[1], to[1], u) - 0.2 * Math.sin(u * Math.PI), lerp(from[2], to[2], u)]
  k.tube('wood', '#3a2a24', Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.005, 3); for (let i = 1; i < n; i++) { const [x, y, z] = at(i / n); k.lathe('glow', tints[i % tints.length], [[0, 0], [0.03, 0.012], [0.036, 0.04], [0.026, 0.066], [0, 0.07]], 8, { at: [x, y - 0.085, z] }); k.box('wood', '#3a2a24', 0.03, 0.012, 0.03, [x, y - 0.016, z]) }
}
const pole = (k: Kit, x: number, z: number, h: number) => { k.tube('wood', '#4a3429', [[x, 0, z], [x, h / 2, z], [x, h, z]], 0.016, 5); k.ball('gold', '#c9973f', 0.028, [x, h + 0.01, z], 7) }
/** A stone set up for someone who died. */
function grave(k: Kit, x: number, z: number, h: number, turn: number, snow?: string) {
  k.within({ at: [x, 0, z], turn: [0.06, turn, 0.05] }, () => { k.box('stone', '#7c7688', 0.2, h * 0.75, 0.06, [0, 0, 0], undefined, '#3f3a4c'); k.add('stone', new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16).rotateX(Math.PI / 2), '#7c7688', { at: [0, h * 0.75, 0] }); k.box('stone', '#5f596c', 0.27, 0.05, 0.14, [0, 0, 0]); k.box('glow', '#b48aff', 0.07, 0.008, 0.01, [0, h * 0.62, 0.03]); k.box('glow', '#b48aff', 0.008, 0.09, 0.01, [0, h * 0.58 - 0.02, 0.03]); if (snow) k.box('snow', snow, 0.2, 0.03, 0.08, [0, h * 0.86, 0]) })
}

// ---------------------------------------------------------------- the islands of King Edward

/** The river between two kingdoms on a summer day long ago. The boys belong to it, whichever king tells of them. */
const river = (bright: boolean) => (k: Kit, i: Isle) => {
  const G = bright ? '#80a845' : '#5c7d58', D = bright ? '#2f5f2c' : '#25433a', B = bright ? '#5f9640' : '#456a50', F = bright ? '#fff3da' : '#d5c4f4'
  stream(k, [[-2.55, -0.75], [-1.6, -0.25], [-0.7, -0.5], [0.3, 0.05], [1.1, 0.75], [1.35, 1.95]], 0.52, bright ? '#6fb4d8' : '#6f7fc8')
  // An old oak that leans over the table.
  k.tree(-1.25, 0.62, 2.3, G, D, { wide: 1.3 }); table(k, [-0.3, 0, 0.95], 0.95)
  const s = new THREE.Shape(); s.moveTo(-0.6, 0); for (let q = 0; q <= 14; q++) { const x = -0.6 + (q / 14) * 1.2; s.lineTo(x, 0.06 + 0.24 * (1 - (x / 0.6) ** 2)) } s.lineTo(0.6, 0); s.lineTo(0.34, 0); for (let q = 0; q <= 12; q++) { const a = (q / 12) * Math.PI; s.lineTo(Math.cos(a) * 0.34, Math.sin(a) * 0.2) } s.closePath()
  k.within({ at: [0.42, 0, 0.12], turn: [0, 0.75, 0] }, () => { k.add('stone', new THREE.ExtrudeGeometry(s, { depth: 0.44, bevelEnabled: false }).translate(0, 0, -0.22), bright ? '#cdbb9c' : '#86808c', { low: bright ? '#8d7d64' : '#4b4655' }); for (const z of [-0.2, 0.2]) for (let q = 0; q < 7; q++) { const x = -0.54 + q * 0.18, y = 0.06 + 0.24 * (1 - (x / 0.6) ** 2); k.box('stone', bright ? '#dccdb0' : '#9b94a2', 0.05, 0.13, 0.05, [x, y, z]); if (q < 6) { const u = x + 0.18, v = 0.06 + 0.24 * (1 - (u / 0.6) ** 2); k.add('stone', new THREE.BoxGeometry(Math.hypot(0.18, v - y) + 0.03, 0.03, 0.06), bright ? '#e8dcc4' : '#aaa3b0', { at: [x + 0.09, (y + v) / 2 + 0.13, z], turn: [0, 0, Math.atan2(v - y, 0.18)] }) } } })
  if (bright) {
    for (const [x, z, h] of [[2.15, -0.5, 1.35], [1.55, -1.15, 1.2], [0.55, -1.45, 1.05], [-1.6, -1.25, 1.1], [2.3, 0.45, 0.9]]) k.tree(x, z, h, G, D, { wide: 1.15 }); arbour(k, [1.35, 0, -0.35], 0.6, 2, '#fff0dc'); i.rail(k, 0.42, 1.15); i.rail(k, 2.0, 2.75); i.ivy(k, [0.8, 2.3, 3.7])
  } else {
    // On the side of Blackthorn the mountains begin at once.
    for (const [x, z, h, w] of [[1.75, -0.95, 1.55, 0.62], [1.1, -1.35, 1.15, 0.55], [2.35, -0.45, 0.95, 0.5], [-1.9, -1.15, 0.85, 0.5]]) k.add('rock', crag(w, h, x * 3), '#5c5866', { at: [x, -0.03, z], low: '#2b2734' })
    for (const [x, z, h] of [[2.2, 0.35, 0.8], [1.9, 0.75, 0.62], [-2.35, 0.15, 0.85], [-2.1, 0.95, 0.6], [0.25, -1.5, 0.75], [-1.05, -1.35, 0.8], [2.55, 0.02, 0.55]]) k.fir(x, z, h, '#3c6358')
  }
  for (const [x, z, r] of [[-1.85, 1.05, 0.22], [0.62, 1.42, 0.2], [2.05, 1.0, 0.2], [-0.9, -1.0, 0.24], [1.0, -0.95, 0.22], [-2.3, 0.55, 0.18]]) k.bush(x, z, r, B, D, F)
  i.meadow(k, 230, bright ? '#76a843' : '#5f7f62', (x, z) => Math.abs(z - (x * 0.55 - 0.05)) > 0.45, bright ? ['#fff3da', '#ffe08c', '#ffd0df'] : ['#d5c4f4', '#f0e6ff'])
}
/** A steep rock with several edges. */
function crag(w: number, h: number, seed: number) {
  const g = new THREE.ConeGeometry(w, h, 11, 6).translate(0, h / 2, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), n = 1 + 0.26 * Math.sin(a * 3 + seed + y * 2.2) + 0.16 * Math.sin(a * 5 - y * 6 + seed * 2); p.setXYZ(i, x * n + 0.12 * h * Math.sin(y * 3 + seed), y * (1 + 0.05 * Math.sin(a * 2 + seed)), z * n) }
  return g
}
function granary(k: Kit, i: Isle) {
  // The great barn of the kingdom, and the wagons that leave it full.
  k.within({ at: [-0.75, 0, -0.62], turn: [0, 0.22, 0] }, () => {
    cottage(k, [0, 0, 0], 0, 2.35, { wall: '#d9c7a4', low: '#a08a66', roof: '#8a4a2c', lit: '#ffcf7d', beams: '#6b4630' })
    k.lathe('stone', '#d2c0a0', [[0.3, 0], [0.28, 1.35], [0.33, 1.38]], 16, { at: [1.12, 0, -0.18], low: '#93805f' }); k.lathe('wood', '#8a4a2c', [[0.38, 0], [0.26, 0.2], [0, 0.62]], 16, { at: [1.12, 1.36, -0.18], low: '#5e2f1d' }); k.lathe('gold', GOLD, [[0.02, 0], [0.03, 0.04], [0, 0.2]], 8, { at: [1.12, 1.95, -0.18] }); for (const y of [0.45, 0.95]) k.box('glow', LIT, 0.08, 0.15, 0.02, [1.12, y, 0.105])
  })
  cart(k, [0.55, 0, 0.72], -0.35, 1.15, 6); cart(k, [1.55, 0, 0.32], -0.5, 1.05, 6); cart(k, [-0.65, 0, 1.08], -0.12, 1.1, 5)
  for (const [x, z] of [[-1.75, 0.62], [-1.55, 0.75], [-1.7, 0.85], [-1.48, 0.52], [0.05, 0.42], [0.22, 0.36]]) k.lathe('cloth', '#cdb084', [[0, 0], [0.1, 0.01], [0.12, 0.09], [0.09, 0.17], [0.03, 0.21], [0.05, 0.24], [0, 0.23]], 10, { at: [x, 0, z], low: '#8f744e' })
  // Sheaves of corn on the field behind it.
  for (let q = 0; q < 13; q++) { const x = 0.95 + (q % 5) * 0.32, z = -1.25 + Math.floor(q / 5) * 0.34, c = new THREE.Color('#e0b04e'); if (Math.hypot(x / LONG, z / DEEP) > 0.8) continue; for (let j = 0; j < 4; j++) k.tuft(x + (j % 2) * 0.05, z + (j >> 1) * 0.05, 0.32, c.clone().multiplyScalar(0.8 + j * 0.08)); k.lathe('cloth', '#b98a3a', [[0.06, 0], [0.035, 0.1], [0.06, 0.2]], 8, { at: [x + 0.02, 0, z + 0.02] }) }
  for (const [x, z, h] of [[-2.3, -0.35, 1.15], [-1.95, -1.05, 1.2], [2.35, -0.25, 1.0], [-2.45, 0.45, 0.8], [2.3, 0.72, 0.72], [0.35, -1.6, 1.05]]) k.tree(x, z, h, '#e8a838', '#9c5a1c', { wide: 1.2, also: '#b5752a' })
  for (const [x, z, r] of [[-1.5, 1.3, 0.2], [1.2, 1.22, 0.2], [2.0, 1.0, 0.16], [-2.1, 0.95, 0.18]]) k.bush(x, z, r, '#93933e', '#5b4f22', '#ffd98a')
  i.rail(k, 0.45, 1.3); i.rail(k, 1.85, 2.7); i.meadow(k, 150, '#b59a44', (x, z) => Math.hypot(x / LONG, z / DEEP) > 0.6, ['#ffd98a', '#fff3da']); i.ivy(k, [0.9, 2.4, 3.8], '#a08a3a')
}
function terrace(k: Kit, i: Isle) {
  // The garden from the first story, years earlier: the queen's pavilion, roses, and a pool.
  k.lathe('stone', PALE, [[0.98, 0], [0.98, 0.08], [0.86, 0.08], [0.86, 0.16], [0, 0.16]], 40, { at: [-0.55, 0, -0.45], low: SHADE })
  for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU + 0.39, x = -0.55 + Math.cos(a) * 0.72, z = -0.45 + Math.sin(a) * 0.72; k.lathe('stone', PALE, [[0.06, 0], [0.06, 0.05], [0.038, 0.07], [0.034, 0.86], [0.065, 0.9], [0.065, 0.94]], 12, { at: [x, 0.16, z], low: '#bfae8e' }); k.heap([x, 0.42, z], [0.085, 0.3, 0.085], 9, '#5f9440', { deep: '#2f5a2c', size: 0.9 }); k.heap([x, 0.62, z], [0.1, 0.32, 0.1], 9, '#ff9fc2', { tile: BLOOM, size: 0.7 }) }
  k.lathe('stone', PALE, [[0.72, 0], [0.84, 0.02], [0.84, 0.1], [0.72, 0.1]], 40, { at: [-0.55, 1.1, -0.45], low: '#cbb997' }); k.add('gold', new THREE.TorusGeometry(0.845, 0.014, 5, 48).rotateX(Math.PI / 2), GOLD, { at: [-0.55, 1.15, -0.45] })
  k.lathe('stone', '#6f86b8', Array.from({ length: 11 }, (_, q) => [0.8 * Math.cos((q / 10) * 1.53), 0.56 * Math.sin((q / 10) * 1.53)] as [number, number]), 32, { at: [-0.55, 1.2, -0.45], low: '#3d4f80' }); for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; k.tube('gold', GOLD, Array.from({ length: 7 }, (_, j) => { const b = (j / 6) * 1.5; return [-0.55 + Math.cos(a) * 0.81 * Math.cos(b), 1.2 + 0.57 * Math.sin(b), -0.45 + Math.sin(a) * 0.81 * Math.cos(b)] as XYZ }), 0.011, 4) } k.lathe('gold', '#efbd5c', [[0.06, 0], [0.08, 0.05], [0.03, 0.1], [0.05, 0.15], [0, 0.36]], 10, { at: [-0.55, 1.74, -0.45] })
  // The pool and its white swans.
  k.lathe('stone', CREAM, [[0.74, 0], [0.74, 0.1], [0.62, 0.1], [0.62, 0.02]], 40, { at: [1.2, 0, 0.45], size: [1, 1, 0.72], low: SHADE }); k.add('glow', new THREE.CircleGeometry(0.63, 40).rotateX(-Math.PI / 2), '#3f7da6', { at: [1.2, 0.06, 0.45], size: [1, 1, 0.72] }); for (const q of [0.52, 0.38, 0.22]) k.add('glow', new THREE.TorusGeometry(q, 0.004, 3, 40).rotateX(Math.PI / 2), '#a9d4ea', { at: [1.12, 0.064, 0.42], size: [1, 1, 0.72] })
  for (const [x, z, turn] of [[1.02, 0.4, 0.6], [1.42, 0.56, 2.6]]) k.within({ at: [x, 0.06, z], turn: [0, turn, 0], size: 0.8 }, () => { k.add('snow', new THREE.SphereGeometry(0.09, 12, 8), '#f1eee8', { at: [0, 0.03, 0], size: [1.5, 0.75, 0.85] }); k.tube('snow', '#f1eee8', [[0.1, 0.05, 0], [0.16, 0.12, 0], [0.12, 0.2, 0], [0.17, 0.235, 0]], 0.02, 6); k.add('gold', new THREE.ConeGeometry(0.014, 0.05, 5).rotateZ(-1.7), '#e58a2e', { at: [0.21, 0.228, 0] }) })
  for (const [x, z, h, c, d] of [[-2.25, -0.35, 1.35, '#f9a3c4', '#c2507f'], [-1.75, -1.15, 1.2, '#ffd3e0', '#d98aa6'], [1.9, -0.75, 1.5, '#f9a3c4', '#c2507f'], [1.05, -1.3, 1.25, '#ffd3e0', '#d98aa6'], [2.4, 0.15, 0.95, '#f9a3c4', '#c2507f']] as const) k.tree(x, z, h, c, d, { tile: BLOOM, wide: 1.2, also: '#9db95a' })
  for (const [x, z, r, f] of [[-1.7, 0.75, 0.26, '#fff0dc'], [-1.15, 1.2, 0.24, '#ff9fc2'], [-0.4, 1.42, 0.22, '#fff0dc'], [0.4, 1.4, 0.2, '#ff9fc2'], [2.1, 0.9, 0.2, '#ffd3e0'], [0.4, -1.5, 0.24, '#ff9fc2']] as const) k.bush(x, z, r, '#649c3b', '#2f6a2c', f)
  for (const [x, z] of [[0.45, -0.75], [0.42, 0.95], [-2.2, 0.55]]) cypress(k, x, z, 0.62)
  i.rail(k, 0.42, 1.36); i.rail(k, 1.78, 2.75); i.rail(k, 5.5, 6.1); i.meadow(k, 130, '#76a843', (x, z) => Math.hypot(x + 0.55, z + 0.45) > 1.1 && Math.hypot(x - 1.2, (z - 0.45) * 1.3) > 0.85, ['#ffd0df', '#fff3da']); i.ivy(k, [0.75, 2.2, 3.6, 5.7])
}

// ---------------------------------------------------------------- the islands of the Black King

function festival(k: Kit, i: Isle) {
  // The last autumn in Blackthorn: a feast on the green, with lanterns from roof to roof.
  const H = (wall: string, roof: string): Hut => ({ wall, low: '#6b5344', roof, lit: '#ffbe5c', beams: '#4a3026' })
  cottage(k, [-1.35, 0, -0.65], 0.45, 1.5, H('#c9ab84', '#7a3f2a')); cottage(k, [0.35, 0, -1.1], 0, 1.6, H('#bfa07c', '#6b3a34')); cottage(k, [1.75, 0, -0.45], -0.6, 1.4, H('#cdb08c', '#824a2c')); cottage(k, [-2.0, 0, 0.45], 1.05, 1.05, H('#b89a78', '#6b3a34'))
  for (const [x, z] of [[-0.75, 0.62], [0.85, 0.62], [-1.25, 1.15], [1.35, 1.05], [0.05, -0.1]]) pole(k, x, z, 1.0)
  lanterns(k, [-0.75, 1, 0.62], [0.05, 1, -0.1], 6); lanterns(k, [0.05, 1, -0.1], [0.85, 1, 0.62], 6); lanterns(k, [-0.75, 1, 0.62], [0.85, 1, 0.62], 8); lanterns(k, [-1.25, 1, 1.15], [-0.75, 1, 0.62], 5); lanterns(k, [1.35, 1, 1.05], [0.85, 1, 0.62], 5); lanterns(k, [-1.15, 0.95, -0.3], [0.05, 1, -0.1], 7); lanterns(k, [1.45, 0.9, -0.2], [0.05, 1, -0.1], 8)
  // A long table, barrels and pumpkins round the fire.
  k.box('wood', '#8a5a34', 0.95, 0.03, 0.24, [0.95, 0.2, 1.32], [0, 0.3, 0]); for (const s of [-1, 1]) k.box('wood', '#6b4428', 0.04, 0.2, 0.2, [0.95 + s * 0.38, 0, 1.32 - s * 0.115], [0, 0.3, 0]); for (let q = 0; q < 6; q++) k.ball('gold', ['#d98a2e', '#c9502c', '#e0b04e'][q % 3], 0.035, [0.62 + q * 0.125, 0.26, 1.41 - q * 0.038], 7)
  for (const [x, z, s] of [[-1.0, 0.95, 0.11], [-0.86, 1.08, 0.08], [1.75, 0.55, 0.12], [1.9, 0.68, 0.08], [-1.65, 0.95, 0.09], [0.1, 1.55, 0.1], [0.27, 1.5, 0.07]]) { k.add('cloth', new THREE.SphereGeometry(s, 12, 8), '#dd7a26', { at: [x, s * 0.7, z], size: [1.15, 0.8, 1.15], low: '#9c4614' }); k.box('wood', '#5b6b2c', 0.02, 0.05, 0.02, [x, s * 1.4, z]) }
  for (const [x, z] of [[-0.35, -0.55], [-0.2, -0.48], [1.15, -0.2]]) { k.lathe('wood', '#7a4e2c', [[0.075, 0], [0.095, 0.09], [0.075, 0.19], [0, 0.19]], 12, { at: [x, 0, z] }); for (const y of [0.05, 0.14]) k.add('wood', new THREE.TorusGeometry(0.09, 0.006, 4, 16).rotateX(Math.PI / 2), '#2f2a2c', { at: [x, y, z] }) }
  i.fires.push([0.05, 0.04, 0.72], [0.1, 0.05, 0.68]); for (let q = 0; q < 7; q++) { const a = (q / 7) * TAU; k.add('wood', new THREE.CylinderGeometry(0.02, 0.026, 0.3, 5), '#3a2418', { at: [0.07 + Math.cos(a) * 0.06, 0.07, 0.7 + Math.sin(a) * 0.06], turn: [Math.sin(a), 0, -Math.cos(a)] }); k.add('rock', new THREE.DodecahedronGeometry(0.045, 0), '#6b5f5c', { at: [0.07 + Math.cos(a) * 0.2, 0.02, 0.7 + Math.sin(a) * 0.2] }) }
  for (const [x, z, h, c] of [[-2.45, -0.15, 1.1, '#e07a2c'], [-0.6, -1.55, 1.2, '#e9a63a'], [1.35, -1.35, 1.25, '#e07a2c'], [2.45, 0.15, 0.95, '#e9a63a'], [2.2, 0.8, 0.7, '#d1552a'], [-2.1, 1.0, 0.62, '#e9a63a'], [-1.9, -1.15, 1.1, '#d1552a']] as const) k.tree(x, z, h, c, '#8a3a1a', { wide: 1.2, also: '#a8622a' })
  i.meadow(k, 150, '#9c7638', (x, z) => Math.hypot(x - 0.05, (z - 0.6) * 1.2) > 0.75, ['#ffb46a', '#ffd98a']); rubble(k, i, 50, '#5f5058', (x, z) => Math.hypot(x / LONG, z / DEEP) > 0.75)
}
function famine(k: Kit, i: Isle) {
  // The same village under deep snow. Only one window still has a candle.
  const cold = (lit: string | null): Hut => ({ wall: '#6f6773', low: '#403a48', roof: '#3f3238', snow: '#ccd7ea', lit, beams: '#2f262b' }), r = k.random
  cottage(k, [-1.35, 0, -0.65], 0.45, 1.5, cold(null)); cottage(k, [0.35, 0, -1.1], 0, 1.6, cold('#ffb65c')); cottage(k, [1.75, 0, -0.45], -0.6, 1.4, cold(null)); cottage(k, [-2.0, 0, 0.45], 1.05, 1.05, cold(null))
  for (let q = 0; q < 46; q++) { const [x, , z] = i.spot(r() * TAU, Math.sqrt(r()) * 0.93), s = 0.16 + r() * 0.34; k.add('snow', new THREE.SphereGeometry(s, 12, 6), ['#d3dcec', '#c0cce4', '#dbe3f0'][q % 3], { at: [x, -s * 0.12, z], turn: [0, r() * 3, 0], size: [1.4, 0.3, 1] }) }
  cart(k, [0.55, 0.02, 0.55], 0.5, 1.15, 0, '#d3dcec'); k.box('wood', '#4b3930', 0.6, 0.02, 0.06, [-0.6, 0.05, 0.75], [0, 0.6, 0.06])
  for (const [x, z, h] of [[-2.4, -0.2, 1.25], [-0.6, -1.5, 1.35], [1.3, -1.35, 1.3], [2.4, 0.2, 1.1], [1.75, 0.95, 0.8], [-1.35, 1.2, 0.85]]) dead(k, x, z, h, '#3a3038'); for (const [x, z, h] of [[2.15, 0.62, 0.62], [-2.35, 0.75, 0.6], [-1.75, -1.2, 0.85], [2.2, -0.9, 0.7]]) k.fir(x, z, h, '#3f5a66', '#d3dcec')
  // Two small stones on the hill, and the wooden horse between them.
  grave(k, 0.55, 1.35, 0.34, -0.12, '#dbe3f0'); grave(k, 0.98, 1.24, 0.28, -0.25, '#dbe3f0')
  for (let q = 0; q < 11; q++) { const x = -0.95 + q * 0.17, z = 1.62 - 0.012 * q * q; if (q > 7) break; k.box('wood', '#4b3930', 0.03, 0.24, 0.03, [x - 0.5, 0, z - 0.1], [0, 0, (r() - 0.5) * 0.3]); if (q < 7) k.box('wood', '#4b3930', 0.18, 0.02, 0.02, [x - 0.41, 0.15, z - 0.1]) }
}
function bargain(k: Kit, i: Isle) {
  // The hill with two graves, the dead oak, and the ring of stones where he asked the dark for help.
  const r = k.random
  k.lathe('rock', '#6d5c8c', [[1.75, -0.02], [1.45, 0.14], [1.0, 0.3], [0.5, 0.38], [0, 0.4]], 26, { at: [-0.75, 0, -0.35], size: [1, 1, 0.82], low: '#43365f' })
  k.within({ at: [0, 0.36, 0] }, () => { dead(k, -1.25, -0.55, 2.5, '#54424f'); grave(k, -0.78, -0.02, 0.44, 0.1); grave(k, -0.36, -0.08, 0.36, -0.08); for (const [x, z] of [[-0.95, 0.2], [-0.6, 0.24], [-0.2, 0.16]]) { k.lathe('cloth', '#e8dcc2', [[0.022, 0], [0.02, 0.08], [0, 0.085]], 8, { at: [x, -0.06, z] }); k.add('glow', new THREE.SphereGeometry(0.016, 6, 5), '#ffcf7d', { at: [x, 0.045, z], size: [1, 1.9, 1] }) } })
  const X = 1.35, Z = 0.25
  for (let q = 0; q < 9; q++) { const a = (q / 9) * TAU + 0.2, x = X + Math.cos(a) * 0.92, z = Z + Math.sin(a) * 0.78, h = 0.5 + 0.45 * Math.abs(Math.sin(q * 2.3)); if (Math.hypot(x / LONG, z / DEEP) > 0.87) continue; k.add('stone', crag(0.13, h, q * 3).scale(1, 1, 0.7), '#8674a6', { at: [x, -0.03, z], turn: [0, -a, 0], low: '#3d305a' }); for (const y of [0.35, 0.55]) k.box('glow', '#a35cff', 0.05, 0.012, 0.012, [x - Math.cos(a) * 0.12, h * y, z - Math.sin(a) * 0.1], [0, -a + Math.PI / 2, 0.7 * (y > 0.4 ? 1 : -1)]) }
  for (const [q, w] of [[0.6, 0.014], [0.44, 0.008], [0.18, 0.01]]) k.add('glow', new THREE.TorusGeometry(q, w, 3, 48).rotateX(Math.PI / 2), '#a35cff', { at: [X, 0.02, Z], size: [1, 1, 0.85] }); for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU, b = a + TAU * 0.4; k.tube('glow', '#8f3dff', [[X + Math.cos(a) * 0.6, 0.02, Z + Math.sin(a) * 0.51], [X + (Math.cos(a) + Math.cos(b)) * 0.3, 0.02, Z + (Math.sin(a) + Math.sin(b)) * 0.255], [X + Math.cos(b) * 0.6, 0.02, Z + Math.sin(b) * 0.51]], 0.007, 3) }
  for (let q = 0; q < 22; q++) { const a = r() * TAU, d = 0.76 + r() * 0.2; if (!i.clear(a, 0.22)) continue; k.add('rock', new THREE.ConeGeometry(0.1, 1, 5).translate(0, 0.45, 0), '#5a3f86', { at: i.spot(a, d, -0.05), turn: [(r() - 0.5) * 0.7, r() * 3, (r() - 0.5) * 0.7], size: [0.9, 0.2 + r() ** 2 * 0.65, 0.9], low: '#1d1529' }) }
  dead(k, 2.35, -0.75, 1.1); dead(k, -2.4, 0.5, 0.9); dead(k, 0.55, -1.5, 1.0); banner(k, 2.3, 0.75, 0.95, 0.1); banner(k, 0.35, 1.15, 1.05, -0.07)
  i.fires.push([0.45, 0.03, 0.85], [2.15, 0.03, -0.35], [-1.9, 0.03, 0.95]); rubble(k, i, 110, '#6a5a80'); i.meadow(k, 90, '#6d5a92', (x, z) => Math.hypot(x - X, z - Z) > 0.95, [], 0.2)
}
function hall(k: Kit, i: Isle) {
  for (const [x, z, h] of [[2.45, -0.2, 0.95], [2.15, 0.6, 0.72], [-2.5, -0.2, 0.95], [-2.15, 0.62, 0.72], [1.7, -1.35, 0.95], [-1.65, -1.35, 0.95]]) cypress(k, x, z, h)
  for (const s of [-1, 1]) { k.box('stone', PALE, 0.26, 0.22, 0.26, [s * 0.85, 0, 1.38], undefined, SHADE); k.within({ at: [s * 0.85, 0.22, 1.38], turn: [0, s * 0.3, 0] }, () => { k.lathe('gold', '#d9a441', [[0.06, 0], [0.09, 0.05], [0.055, 0.17], [0.085, 0.24], [0.03, 0.28], [0.045, 0.33], [0.035, 0.39], [0, 0.4]], 10); k.tube('gold', '#d9a441', [[0.06, 0.22, 0], [0.12, 0.15, 0.06], [0.05, 0.1, 0.1]], 0.02, 5) }) }
  for (const [x, z, r] of [[-1.5, 1.12, 0.17], [1.5, 1.12, 0.17], [-0.45, 1.5, 0.13], [0.45, 1.5, 0.13]]) k.bush(x, z, r, '#5f8f45', '#2b4f2e', '#e4d6ff', { share: 0.8 })
  i.rail(k, 0.45, 1.36); i.rail(k, 1.78, 2.7); i.rail(k, 3.7, 4.4); i.meadow(k, 130, '#6f9450', (x, z) => Math.abs(x) > 1.6 || z > 1.3, ['#e4d6ff', '#fff3da']); i.ivy(k, [0.9, 2.25, 3.4])
}

const slabs = (g: CanvasRenderingContext2D) => { paved(g, 0.2, 0.42, 0.78); path(g, [[0.2, 0.42], [0.35, 1.3], [0.3, 2.0]], 0.42); path(g, [[0.2, 0.42], [-0.6, -0.2], [-0.8, -1.1], [-0.4, -2]], 0.4); path(g, [[0.2, 0.42], [1.2, 0.3], [2.2, 1.0], [2.8, 1.2]], 0.34); path(g, [[0.2, 0.42], [0.6, -0.7], [1.6, -1.9]], 0.34) }
const LAWN = { land: '#5c8c36', high: '#87ad49', deep: '#40642a' }
export const KINDS: Record<string, Kind> = {
  morning: { ...LAWN, edge: 'royal', draw: slabs, dress: whitehaven },
  family: { ...LAWN, high: '#93b452', edge: 'royal', draw: (g) => { paved(g, -0.25, -0.1, 1.62, '#d2bf9b', '#97836a'); path(g, [[-0.25, 1.2], [-0.1, 2.1]], 0.5, '#d2bf9b'); path(g, [[1.2, 0.2], [2.8, 0.6]], 0.36, '#d2bf9b') }, dress: fountain },
  invasion: { land: '#352a47', high: '#574670', deep: '#1c1528', rock: '#31264a', edge: 'raw', cracks: '#8a35ff', dress: battlefield },
  lost: { land: '#5d7a74', high: '#dce6f5', deep: '#3d5458', edge: 'royal', stone: '#c9cbd9', draw: (g) => { path(g, [[0, 0.6], [0, 2.2]], 0.5, '#c3c4d3', '#7d8098'); paved(g, 0, 1.35, 0.42, '#c3c4d3', '#7d8098') }, dress: nightGarden, mini: 1 },
  voice: { land: '#a08c42', high: '#cdb45a', deep: '#6b5626', edge: 'royal', draw: (g) => { path(g, [[0, 0.9], [0, 2.2]], 0.7) }, dress: cathedral, mini: 1.08 },
  road: { land: '#cfdcf2', high: '#ffffff', deep: '#8fa3c8', rock: '#3c4866', edge: 'ice', dress: mountain },
  crown: { land: '#8d93b4', high: '#c8d2ee', deep: '#565b80', rock: '#3a3a5c', edge: 'raw', draw: (g) => { paved(g, 0, -0.1, 1.9, '#a9aac4', '#6d6d8c') }, dress: ruins },
  terms: { land: '#cbbd9e', high: '#efe4cb', deep: '#8d7d64', edge: 'royal', dress: court },
  heart: { land: '#d8b36a', high: '#fbe6b0', deep: '#8f6630', rock: '#4a3850', edge: 'royal', stone: '#efdfba', dress: heart },
  dusk: { land: '#3a344e', high: '#6b6284', deep: '#271c48', rock: '#241a3c', edge: 'royal', stone: '#47405c', dark: true, dress: heart },
  w1: { ...LAWN, edge: 'royal', dress: river(true) },
  w2: { land: '#a4884a', high: '#cdb46a', deep: '#6f5a34', edge: 'royal', draw: (g) => path(g, [[-1.6, 0.9], [-0.6, 1.0], [0.8, 0.75], [1.8, 0.2], [2.9, -0.6]], 0.62, '#b89a68', '#8a6f46'), dress: granary },
  w3: { ...LAWN, high: '#a4c062', edge: 'royal', draw: (g) => { paved(g, -0.55, -0.45, 1.12); path(g, [[-0.5, 0.6], [-0.1, 1.3], [0, 2.1]], 0.42); path(g, [[0.3, 0], [0.7, 0.1], [1.2, -0.3], [2.6, -0.4]], 0.34); paved(g, 1.2, 0.45, 0.86, '#cbb893', '#8f7c5e', 0.64) }, dress: terrace },
  w4: { land: '#6f8a4c', high: '#a0b36c', deep: '#4a5f36', edge: 'royal', draw: (g) => { path(g, [[0, 0.6], [0, 2.2]], 0.62); paved(g, 0, 1.3, 0.5) }, dress: hall, mini: 1 },
  w5: { land: '#cbbd9e', high: '#efe4cb', deep: '#8d7d64', edge: 'royal', dress: court },
  b1: { land: '#56694f', high: '#87967a', deep: '#36463a', rock: '#37323f', edge: 'raw', dress: river(false) },
  b2: { land: '#7a5a34', high: '#a87c46', deep: '#4b3524', rock: '#33283a', edge: 'raw', draw: (g) => paved(g, 0.05, 0.6, 0.72, '#8f7a66', '#5a4a40'), dress: festival },
  b3: { land: '#b9c6de', high: '#dbe3f0', deep: '#7f90b4', rock: '#3a4460', edge: 'ice', dress: famine },
  b4: { land: '#4a3d66', high: '#7a669a', deep: '#271d38', rock: '#2a2040', edge: 'raw', cracks: '#8a35ff', dress: bargain },
  b5: { land: '#3a344e', high: '#6b6284', deep: '#271c48', rock: '#241a3c', edge: 'royal', stone: '#47405c', dark: true, dress: court },
}
