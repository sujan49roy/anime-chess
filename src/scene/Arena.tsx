import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { calm } from '../settings'
import { figure } from './figures'
import { crystal, marble, pulse, weather } from './materials'
import { boulder } from './rocks'
import { isSmall, live } from './stage'

/** The floor lies this far below the board, which stands on its dais. */
export const FLOOR = -1.6
/** Where the sunlight comes from: low, through the open end behind White, so shadows run long but miss the board. */
export const SUNLIGHT = new THREE.Vector3(-9, 13.5, 20).normalize()
const BAYS = 48
const WALL = 18.5
const STOREY = 3.1
const TAU = Math.PI * 2
/** Seats and wall fill 45 degrees either side of the X axis. Both ends stay open to the sky. */
const HALF = Math.PI / 4
const OPEN = Math.cos(HALF)
/** The ground is a rounded rectangle: long under the seats, short at the open ends. */
const edge = (a: number) => {
  const c = Math.abs(Math.cos(a)) / 21.4, s = Math.abs(Math.sin(a)) / 14.6
  // A bay cut into each open end lets the sky show close behind the far pieces.
  const bay = THREE.MathUtils.smoothstep(Math.abs(Math.sin(a)), 0.82, 0.97)
  return Math.pow(c ** 4 + s ** 4, -0.25) * (1 - bay * 0.27)
}
/** Storeys standing in each bay: tall at the sides, broken down towards both ends so the sky shows. */
function storeys(i: number) {
  const side = Math.abs(Math.cos(((i + 0.5) / BAYS) * TAU)) // 1 at the sides, 0 at the ends
  const h = side + [0, 0.06, -0.05, 0.03][(i * 7) % 4]
  return side < OPEN ? -1 : h > 0.93 ? 3 : h > 0.84 ? 2 : h > 0.77 ? 1 : 0
}

export const plain = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') n.deleteAttribute(k)
  return n
}
/** Darkens a geometry by a rule, which is how corners get their soft shade without costing anything per frame. */
export function shaded(g: THREE.BufferGeometry, tone: (x: number, y: number, z: number) => number) {
  const n = plain(g), p = n.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const t = tone(p.getX(i), p.getY(i), p.getZ(i)); c.set([t, t * (0.93 + 0.07 * t), t * (0.95 + 0.05 * t)], i * 3) }
  n.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return n
}
export const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(plain))!
/** A block with every edge cut at an angle, so it catches the light with few triangles. */
export function block(w: number, h: number, d: number, r = 0.05) {
  const c = Math.min(r, w / 4, h / 4, d / 4), x = w / 2 - c, y = h / 2 - c
  const face = new THREE.Shape([[x, y - c], [x - c, y], [c - x, y], [-x, y - c], [-x, c - y], [c - x, -y], [x - c, -y], [x, c - y]].map(([a, b]) => new THREE.Vector2(a, b)))
  return new THREE.ExtrudeGeometry(face, { depth: d - c * 2, bevelThickness: c, bevelSize: c, bevelSegments: 1 }).translate(0, 0, c - d / 2)
}

export function instances(geometry: THREE.BufferGeometry, material: THREE.Material, spots: THREE.Matrix4[], cast = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
  spots.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.castShadow = cast
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  mesh.computeBoundingSphere()
  return mesh
}

export const archPath = (w: number, foot: number, spring: number) =>
  new THREE.Path().moveTo(-w, foot).lineTo(w, foot).lineTo(w, spring).absarc(0, spring, w, 0, Math.PI, false).lineTo(-w, foot)

/** One bay of wall. The opening is cut deep, with a raised moulding and a keystone. */
function archBay(width: number) {
  const s = new THREE.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, STOREY], [-width / 2, STOREY]].map(([x, y]) => new THREE.Vector2(x, y)))
  const w = width * 0.27, spring = STOREY * 0.5
  s.holes.push(archPath(w, 0.28, spring))
  const wall = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelThickness: 0.06, bevelSize: 0.06, bevelOffset: -0.06, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.6)
  // Drawn as one open horseshoe: a hole that touched the foot of its outline would be filled in.
  const rim = new THREE.Shape().moveTo(w + 0.01, 0.28).lineTo(w + 0.17, 0.28).lineTo(w + 0.17, spring).absarc(0, spring, w + 0.17, 0, Math.PI, false).lineTo(-w - 0.17, 0.28).lineTo(-w - 0.01, 0.28).lineTo(-w - 0.01, spring).absarc(0, spring, w + 0.01, Math.PI, 0, true) as THREE.Shape
  const moulding = [1, -1].map((side) => new THREE.ExtrudeGeometry(rim, { depth: 0.1, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, side > 0 ? 0.62 : -0.74))
  const key = block(0.3, 0.46, 1.62).translate(0, spring + w + 0.14, 0)
  const sill = block(w * 2 + 0.5, 0.14, 1.6, 0.04).translate(0, 0.24, 0)
  // The deeper into the opening, the darker.
  const inside = (x: number, y: number) => (Math.abs(x) < w + 0.02 && y < spring || Math.hypot(x, Math.max(0, y - spring)) < w + 0.02) && y > 0.3
  return merge([shaded(wall, (x, y, z) => (inside(x, y) ? 0.38 + 0.4 * Math.min(1, Math.abs(z) / 0.62) : 0.8 + 0.2 * Math.min(1, y / 1.1)) * (y > STOREY - 0.12 ? 0.72 : 1)),
    ...moulding.map((m) => shaded(m, () => 1)), shaded(key, () => 1.03), shaded(sill, () => 0.98)])
}
/** The shadowed back of an arch, warm at the bottom where a lamp stands. */
function niche(width: number, lit: boolean) {
  const outline = new THREE.Shape(archPath(width * 0.285, 0.26, STOREY * 0.5).getPoints(8)).getPoints(), at: number[] = []
  // Rings around the lamp, so the glow has corners to fade across.
  const steps = [0, 0.3, 0.6, 1], lamp = new THREE.Vector2(0, 0.7), ring = (k: number, i: number) => lamp.clone().lerp(outline[i % outline.length], k)
  for (const side of [1, -1]) for (let i = 0; i < outline.length; i++) for (let k = 0; k < 3; k++) {
    const a = ring(steps[k], i), b = ring(steps[k + 1], i), c = ring(steps[k + 1], i + 1), d = ring(steps[k], i + 1)
    for (const p of k ? [a, b, c, a, c, d] : [a, b, c]) at.push(p.x * side, p.y, 0.05 * side)
  }
  const g = new THREE.BufferGeometry(), c = new Float32Array(at.length), dark = new THREE.Color('#2a1226'), warm = new THREE.Color('#d9782f'), k = new THREE.Color()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  for (let i = 0; i < at.length; i += 3) k.lerpColors(dark, warm, lit ? Math.max(0, 1 - Math.hypot(at[i], at[i + 1] - 0.7) / 1.25) ** 1.4 * 0.85 : 0).toArray(c, i)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 2048
  const g = c.getContext('2d')!, U = 2048 / 48 // pixels per square
  g.translate(1024, 1024)
  const rings = 21
  for (let r = rings; r > 0; r--) {
    const n = 8 + r * 5, R = (r / rings) * 1024
    for (let i = 0; i < n; i++) {
      const v = Math.sin(i * 91.7 + r * 47.3) * 0.5 + 0.5, a = (i / n) * TAU, b = ((i + 1) / n) * TAU, inner = R - 1024 / rings
      g.fillStyle = r % 4 === 0 ? `hsl(${334 + v * 10} ${27 + v * 7}% ${33 + v * 6}%)` : `hsl(${16 + v * 10} ${25 + v * 9}% ${43 + v * 9}%)`
      g.beginPath(); g.arc(0, 0, R, a, b); g.lineTo(0, 0); g.fill()
      // Light on the outer edge of each slab and shade on the inner one makes it look worn round.
      g.lineWidth = 5; g.strokeStyle = 'rgba(255,226,196,.2)'; g.beginPath(); g.arc(0, 0, R - 4, a + 0.01, b - 0.01); g.stroke()
      g.strokeStyle = 'rgba(40,14,34,.22)'; g.beginPath(); g.arc(0, 0, inner + 4, a + 0.01, b - 0.01); g.stroke()
      g.strokeStyle = 'rgba(48,20,38,.8)'; g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, R, a, b); g.lineTo(Math.cos(b) * inner, Math.sin(b) * inner); g.stroke()
    }
  }
  // Soft shade where the dais, the seats and the wall meet the floor.
  const soft = (path: () => void, reach: number) => { for (let k = 1; k <= 12; k++) { g.beginPath(); path(); g.lineWidth = (k / 12) * reach * U * 2; g.strokeStyle = 'rgba(38,12,36,.075)'; g.stroke() } }
  soft(() => { DAIS(8.1).forEach(([x, z], i) => (i ? g.lineTo(x * U, z * U) : g.moveTo(x * U, z * U))); g.closePath() }, 1.9)
  for (const mid of [0, Math.PI]) soft(() => g.arc(0, 0, 10.8 * U, mid - HALF, mid + HALF), 2.2)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = isSmall() ? 4 : 8
  return t
}
/** The arena floor, textured from above and reaching the edge of the rock. */
function ground() {
  const g = new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv
  for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = edge(a); p.setXYZ(i, Math.cos(a) * r, 0, Math.sin(a) * r) }
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 48, 0.5 + p.getZ(i) / 48)
  return g
}

/** A square with its corners cut off, `half` wide. */
const DAIS = (half: number): [number, number][] => { const c = half * 0.72; return [[half, c], [c, half], [-c, half], [-half, c], [-half, -c], [-c, -half], [c, -half], [half, -c]] }
/** The raised marble stage: three bevelled steps, gold along every edge, and a carved band. */
function dais(group: THREE.Group, gold: THREE.Material) {
  const polished = new THREE.MeshPhysicalMaterial({ map: marble(), roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 0.75, vertexColors: true })
  const slab = (half: number, low: number, high: number, bevel: number) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(DAIS(half - bevel).map(([x, z]) => new THREE.Vector2(x, z))), { depth: high - low - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, low + bevel, 0)
    const p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = Math.abs(g.attributes.normal.getY(i)) > 0.7
      uv.setXY(i, up ? x / 9 : (x + z) / 9, up ? z / 9 : y / 9 + 0.3)
      const t = up ? 1 : 0.72 + 0.28 * ((y - low) / (high - low))
      c.set([t, t * 0.97, t * 0.97], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return g
  }
  const steps: [number, number, number][] = [[8.1, FLOOR, FLOOR + 0.36], [7.15, FLOOR + 0.36, FLOOR + 0.72], [6.25, FLOOR + 0.72, -0.5]]
  const stage = new THREE.Mesh(mergeGeometries(steps.map(([h, a, b]) => slab(h, a, b, 0.07))), polished)
  stage.castShadow = stage.receiveShadow = true
  group.add(stage)
  // Gold strips along the top of each step.
  const strips = steps.map(([h, , top]) => {
    const s = new THREE.Shape(DAIS(h + 0.015).map(([x, z]) => new THREE.Vector2(x, z)))
    s.holes.push(new THREE.Path(DAIS(h - 0.13).map(([x, z]) => new THREE.Vector2(x, z))))
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, top - 0.035, 0)
  })
  // The thick frame around the board, with gold on both edges.
  const bars = (half: number, w: number, h: number, y: number, r: number) => [0, 1, 2, 3].map((k) => block((half + w / 2) * 2, h, w, r).translate(0, y, half).rotateY((k * Math.PI) / 2))
  const frame = shaded(merge(bars(5.42, 0.86, 0.46, -0.27, 0.09)), (_, y) => 0.7 + Math.min(0.3, (y + 0.5) * 1.1))
  const marbleFrame = new THREE.Mesh(frame, new THREE.MeshPhysicalMaterial({ color: '#4a2f55', roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 1.1, vertexColors: true }))
  marbleFrame.castShadow = marbleFrame.receiveShadow = true
  group.add(marbleFrame)
  const trim = new THREE.Mesh(merge([...strips, ...bars(5.05, 0.09, 0.07, -0.035, 0.02), ...bars(5.8, 0.11, 0.1, -0.06, 0.03), ...bars(5.84, 0.08, 0.06, -0.47, 0.02),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.SphereGeometry(0.2, 16, 10).scale(1, 0.62, 1).translate(x * 5.42, 0, z * 5.42)))]), gold)
  trim.receiveShadow = true
  group.add(trim)
  // Carving: a row of little arches along the lowest step, and fluting on the one above.
  const lunette = new THREE.Shape(archPath(0.2, 0, 0.06).getPoints(6))
  const carve = new THREE.ExtrudeGeometry(lunette, { depth: 0.02, bevelThickness: 0.025, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 1, curveSegments: 6 })
  const spots: THREE.Matrix4[] = [], flutes: THREE.Matrix4[] = []
  const along = (half: number, y: number, gap: number, out: THREE.Matrix4[]) => {
    const pts = DAIS(half)
    pts.forEach(([x, z], i) => {
      const [u, v] = pts[(i + 1) % 8], length = Math.hypot(u - x, v - z), n = Math.floor((length - 0.3) / gap), turn = Math.atan2(x + u, z + v)
      for (let k = 0; k < n; k++) { const t = 0.5 + ((k + 0.5) / n - 0.5) * ((n * gap) / length); out.push(new THREE.Matrix4().makeRotationY(turn).setPosition(x + (u - x) * t, y, z + (v - z) * t)) }
    })
  }
  along(8.1, FLOOR + 0.06, 0.56, spots); along(7.15, FLOOR + 0.54, 0.3, flutes)
  group.add(instances(carve, new THREE.MeshStandardMaterial({ color: '#b98d97', roughness: 0.4 }), spots, false), instances(block(0.1, 0.19, 0.05, 0.02), gold, flutes, false))
}

/** Waving cloth: the further below the pole, the further it swings. */
function banners(group: THREE.Group, clock: { value: number }, base: number) {
  const paint = (cloth: string, edgeColor: string, sun: boolean) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 512
    const g = c.getContext('2d')!
    g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 430); g.lineTo(64, 512); g.lineTo(0, 430); g.closePath(); g.clip()
    g.fillStyle = cloth; g.fillRect(0, 0, 128, 512)
    g.strokeStyle = edgeColor; g.lineWidth = 16; g.stroke(); g.lineWidth = 4; g.strokeRect(18, 18, 92, 380)
    g.translate(64, 180); g.fillStyle = edgeColor
    if (sun) { for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.fillRect(-3, 26, 6, 14) } g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill() }
    else { g.beginPath(); g.arc(0, 0, 32, 0.6, TAU - 0.6); g.arc(14, 0, 24, TAU - 0.85, 0.85, true); g.fill() }
    // Years of wind: faded streaks, dark folds and a hem worn to threads.
    g.resetTransform()
    let s = 5
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 90; i++) { g.fillStyle = r() > 0.45 ? `rgba(20,6,24,${r() * 0.16})` : `rgba(255,235,205,${r() * 0.13})`; g.fillRect(r() * 128, r() * 380, 1 + r() * 7, 40 + r() * 260) }
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 34; i++) { const x = r() * 128, y = 512 - Math.abs(x - 64) * 1.28; g.beginPath(); g.moveTo(x - 1.5 - r() * 4, y + 4); g.lineTo(x + 1.5 + r() * 4, y + 4); g.lineTo(x + (r() - 0.5) * 5, y - 14 - r() * r() * 120); g.fill() }
    for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(r() * 128, 250 + r() * 200, 1.5 + r() * 3, 4 + r() * 11, r() - 0.5, 0, TAU); g.fill() }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const cloth = new THREE.PlaneGeometry(1.36, 5.2, 3, 12).translate(0, -2.6, 0)
  for (const [color, trim, sun, turn] of [['#c23a56', '#f4c95c', true, 0], ['#3f2c80', '#e6d2ff', false, 1]] as const) {
    const spots: THREE.Matrix4[] = []
    for (let i = turn * 2; i < BAYS; i += 4) if (storeys(i) === 3 && storeys((i + 47) % BAYS) === 3) {
      const a = (i / BAYS) * TAU, r = WALL - 1.15
      spots.push(new THREE.Matrix4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * r, base + STOREY * 2.95, Math.sin(a) * r))
    }
    const m = new THREE.MeshStandardMaterial({ map: paint(color, trim, sun), alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.6 })
    m.onBeforeCompile = (s) => {
      s.uniforms.clock = clock
      s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float hang = -position.y; float place = instanceMatrix[3].x + instanceMatrix[3].z * 1.7;
        transformed.z += (sin(clock * 1.7 - hang * 1.1 + place) * .085 + .05) * hang + sin(clock * 2.6 + position.x * 2.4 - hang * 1.9 + place) * .035 * hang;
        transformed.x += sin(clock * 1.1 - hang * .7 + place) * .022 * hang;`)
    }
    group.add(instances(cloth, m, spots, false))
  }
}

const flameShader = {
  vertexShader: `uniform float clock; varying vec2 vUv; varying float seed; void main(){ vUv = uv; vec4 at = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); seed = at.x * 3. + at.z;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); float s = length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * viewMatrix * (at + vec4((right * position.x + vec3(0., position.y, 0.)) * s, 0.)); }`,
  fragmentShader: `uniform float clock; varying vec2 vUv; varying float seed;
    void main(){ float t = clock * 2.4 + seed, y = vUv.y; float x = vUv.x - .5 + (sin(y * 7. - t * 2.2) * .07 + sin(y * 13. - t * 3.7) * .04) * y;
      float w = .30 * pow(1. - y, .7) * smoothstep(-.06, .22, y); float d = w - abs(x); if (d < 0.) discard;
      vec3 c = mix(vec3(1., .30, .10), vec3(1., .66, .16), smoothstep(.02, .07, d)); c = mix(c, vec3(1., .95, .66), smoothstep(.09, .17, d) * (1. - y));
      gl_FragColor = vec4(c, 1.); }`,
}
/** Soft light around every lamp and fire, all in one draw. */
function glows(spots: [THREE.Vector3, number, string][], clock: { value: number }) {
  const g = new THREE.BufferGeometry().setFromPoints(spots.map(([p]) => p))
  g.setAttribute('size', new THREE.Float32BufferAttribute(spots.map(([, s]) => s), 1))
  g.setAttribute('tint', new THREE.Float32BufferAttribute(spots.flatMap(([, , c]) => new THREE.Color(c).convertLinearToSRGB().toArray()), 3))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { clock, scale: { value: 600 } },
    vertexShader: 'attribute float size; attribute vec3 tint; uniform float clock, scale; varying vec3 vc; void main(){ float f = .84 + .1 * sin(clock * 7. + position.x * 9.) + .06 * sin(clock * 17. + position.z * 7.); vc = tint * f; vec4 at = modelViewMatrix * vec4(position, 1.); at.z += .4; gl_Position = projectionMatrix * at; gl_PointSize = min(220., size * scale / -at.z); }',
    fragmentShader: 'varying vec3 vc; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - r), 2.4); gl_FragColor = vec4(vc * a * .62, 1.); }',
  }))
  m.renderOrder = 3
  m.onBeforeRender = (renderer, _s, camera) => { m.material.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) }
  return m
}

/** The island: beds of rock stepping inwards to a closed point, with roots, crystals and thin falls. */
function island(group: THREE.Group, clock: { value: number }) {
  const beds: [number, number, string][] = [
    [1.0, 0, '#c9a08f'], [1.025, 0.5, '#c9a08f'], [1.01, 1.5, '#b98a86'], [0.93, 1.75, '#8f6277'], [0.95, 3.3, '#a4707f'], [0.93, 4.1, '#a4707f'], [0.8, 4.5, '#6f4a6b'],
    [0.82, 6.6, '#8b5d79'], [0.78, 7.6, '#8b5d79'], [0.6, 8.2, '#5b3d63'], [0.62, 11, '#775071'], [0.55, 12.4, '#775071'], [0.36, 13.2, '#4d345a'], [0.35, 16.5, '#664565'], [0.2, 18.6, '#5b3d63'], [0.0001, 23, '#4d345a'],
  ]
  // Each bed is cut into finer courses, so the broken edges of the rock have somewhere to go.
  const ROWS = 3, S = 168, courses = beds.slice(1).flatMap(([k, d, c], j) => Array.from({ length: ROWS }, (_, n): [number, number, string] => { const t = (n + 1) / ROWS, [k0, d0] = beds[j]; return [k0 + (k - k0) * t, d0 + (d - d0) * t, c] }))
  courses.unshift(beds[0])
  const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5; return s - Math.floor(s) }
  const at = (i: number, j: number) => {
    const a = ((i % S) / S) * TAU, [k, d] = courses[j], rough = Math.min(1, d / 2)
    // Whole slabs stand out or fall back together; single corners only shift a little.
    const slab = (hash(Math.floor((i % S) / 7), Math.floor(j / 2)) - 0.5) * 0.075 + (hash(i % S, j) - 0.5) * 0.035
    const wob = 1 + (Math.sin(a * 5 + d * 0.9) * 0.075 + Math.sin(a * 11 - d * 1.7) * 0.05 + Math.sin(a * 23 + d * 3.1) * 0.03 + Math.sin(a * 3 + 2) * 0.05 + slab) * rough
    const r = edge(a) * k * wob
    return [Math.cos(a) * r, -d + Math.sin(a * 7 + d) * 0.28 * rough, Math.sin(a) * r]
  }
  const p: number[] = [], c: number[] = [], tint = new THREE.Color()
  for (let j = 0; j < courses.length - 1; j++) for (let i = 0; i < S; i++) {
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
      p.push(...at(i + u, j + v))
      tint.set(courses[j + v][2]).multiplyScalar(0.94 + 0.12 * hash(i >> 2, j)); c.push(tint.r, tint.g, tint.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals()
  const rock = weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.9 }), { carving: 'rock', haze: 0.4, glow: 1.5 })
  const base = new THREE.Mesh(g, rock)
  base.position.y = FLOOR - 0.01
  group.add(base)

  // Roots push out under each ledge and hang in the air.
  const roots: THREE.BufferGeometry[] = []
  for (let i = 0; i < 34; i++) {
    const a = i * 2.399, low = i % 3, r = edge(a) * [0.985, 0.88, 0.7][low], y = FLOOR - [1.5, 4.2, 7.6][low], long = 2.2 + ((i * 7) % 5) * 1.05
    const x = Math.cos(a), z = Math.sin(a), pts = Array.from({ length: 6 }, (_, k) => { const t = k / 5, out = Math.sin(t * 1.6) * 0.75; return new THREE.Vector3(x * (r - 0.3 + out) + Math.sin(i + t * 5) * 0.35 * t, y - t * t * long - t * 0.6, z * (r - 0.3 + out) + Math.cos(i * 2 + t * 4) * 0.35 * t) })
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 1, 5), q = tube.attributes.position, centre = new THREE.Vector3()
    // Tapered from a thumb to a thread.
    for (let v = 0; v < q.count; v++) { const ring = Math.floor(v / 6), t = ring / 12; tube.parameters.path.getPointAt(t, centre); const w = 0.13 * (1 - t * 0.88); q.setXYZ(v, centre.x + (q.getX(v) - centre.x) * w, centre.y + (q.getY(v) - centre.y) * w, centre.z + (q.getZ(v) - centre.z) * w) }
    roots.push(tube)
  }
  group.add(new THREE.Mesh(merge(roots), weather(new THREE.MeshStandardMaterial({ color: '#7d5a45', roughness: 0.95 }), { haze: 0.4 })))

  // Crystals grow in clusters: amber under the light side, violet and red under the dark.
  const shard = merge([new THREE.CylinderGeometry(0.2, 0.26, 1.2, 6).translate(0, 0.6, 0), new THREE.ConeGeometry(0.2, 0.5, 6).translate(0, 1.45, 0)])
  shard.computeVertexNormals()
  const glow: Record<'l' | 'd', THREE.Matrix4[]> = { l: [], d: [] }, up = new THREE.Vector3(0, 1, 0)
  for (let k = 0; k < 18; k++) {
    const a = k * 2.399 + 0.5, bed = k % 3, r = edge(a) * [0.97, 0.86, 0.66][bed], y = FLOOR - [2.6, 5.4, 9.2][bed]
    for (let n = 0; n < 5; n++) {
      const b = a + (n - 2) * 0.05, s = (n === 2 ? 1.5 : 0.7 + ((n * 3 + k) % 4) * 0.16) * (0.9 + (k % 3) * 0.2), dir = new THREE.Vector3(Math.cos(a + (n - 2) * 0.42), -0.55 + (n % 2) * 0.5, Math.sin(a + (n - 2) * 0.42)).normalize()
      glow[Math.sin(a) > 0 ? 'l' : 'd'].push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(b) * r, y + (n % 2) * 0.3, Math.sin(b) * r), new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(s, s, s)))
    }
  }
  for (const [side, color, lit] of [['l', '#ffc65c', '#ff8a1e'], ['d', '#9a5cff', '#7a1fe0']] as const)
    group.add(instances(shard, crystal(color, lit), glow[side], false))

  // Thin falls slip over the rim where the seats leave gaps.
  const water = new THREE.ShaderMaterial({
    uniforms: { clock }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying float tone; void main(){ vUv = uv; tone = step(position.z, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float clock; varying vec2 vUv; varying float tone;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float d = 1. - vUv.y; float x = vUv.x + (n(vec2(d * 5. - clock * 1.1, 3.)) - .5) * .12 * d; float s = n(vec2(x * 8., d * 6. - clock * 2.3)) * .5 + n(vec2(x * 19., d * 13. - clock * 3.6)) * .3 + n(vec2(x * 43., d * 9. - clock * 4.2)) * .2;
        float edge = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x);
        float a = edge * (.42 + s * .7) * smoothstep(1., .45, d + s * .25); gl_FragColor = vec4(mix(mix(vec3(.50, .74, .95), vec3(.74, .70, .98), tone), vec3(1.), smoothstep(.40, .68, s) * .85 + smoothstep(.12, 0., d) * .3), a); }`,
  })
  const falls = [0.9, 2.28, -0.98, -2.2, 1.98].map((a, k) => {
    const w = [2.5, 1.7, 2.2, 1.6, 1.1][k], long = [24, 19, 21, 17, 13][k], f = new THREE.PlaneGeometry(w, 1, 3, 14).translate(0, -0.5, 0), q = f.attributes.position, r = edge(a)
    for (let i = 0; i < q.count; i++) { const t = -q.getY(i); q.setXYZ(i, q.getX(i) * (1 - t * 0.3), t < 0.02 ? 0.03 : -t * long, r - 0.35 + Math.min(1, t * 7) * 0.75 + t * 0.6) }
    return f.rotateY(Math.PI / 2 - a).translate(0, FLOOR, 0)
  })
  const fall = new THREE.Mesh(mergeGeometries(falls), water)
  fall.renderOrder = 2
  group.add(fall)

  // Spray hangs around the lower half of each fall.
  const SPRAY = 26, wet: number[] = [], when: number[] = []
  ;[0.9, 2.28, -0.98, -2.2, 1.98].forEach((a, k) => { for (let i = 0; i < SPRAY; i++) { wet.push(Math.cos(a) * (edge(a) + 1), FLOOR - [24, 19, 21, 17, 13][k] * (0.25 + 0.6 * hash(i, k)), Math.sin(a) * (edge(a) + 1)); when.push(hash(i, k + 9), hash(k, i + 4)) } })
  const mist = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wet, 3)).setAttribute('when', new THREE.Float32BufferAttribute(when, 2)), new THREE.ShaderMaterial({
    uniforms: { clock }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `attribute vec2 when; uniform float clock; varying float a; void main(){ float t = fract(clock * .16 + when.x); vec3 p = position + vec3((when.y - .5) * (2. + t * 4.), -t * 4., (when.x - .5) * (2. + t * 4.));
      vec4 at = modelViewMatrix * vec4(p, 1.); a = .20 * sin(t * 3.14); gl_Position = projectionMatrix * at; gl_PointSize = min(120., (1.6 + t * 3.) * 700. / -at.z); }`,
    fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.90, .93, 1., a * pow(max(0., 1. - r), 1.6)); }',
  }))
  mist.renderOrder = 3
  group.add(mist)

  // Loose rocks: a near layer that slides past quickly, and a ring close to the island.
  const loose = Array.from({ length: 22 }, (_, i) => {
    const near = i > 15, a = i * 2.4, r = near ? 43 + (i % 5) * 4 : 25 + (i % 5) * 3.2, s = near ? 1 + (i % 4) * 0.7 : 0.5 + (i % 4) * 0.55
    return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, near ? -20 + ((i * 7) % 11) : -9 - ((i * 5) % 13), Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, i * 3)), new THREE.Vector3(s, s * 1.4, s))
  })
  const stones = instances(boulder(5), weather(new THREE.MeshStandardMaterial({ color: '#8c8078', roughness: 0.94, envMapIntensity: 0.6 }), { carving: 'rock', scale: 0.16, depth: 1.25, haze: 0.4, glow: 0.5 }), loose, false)
  group.add(stones)
  return { stones, mist }
}

function build() {
  const group = new THREE.Group(), clock = pulse
  const stone = weather(new THREE.MeshStandardMaterial({ color: '#f6e6d4', roughness: 0.92, envMapIntensity: 0.62, vertexColors: true }), { carving: 'stone', haze: 0.5 })
  const smooth = weather(new THREE.MeshStandardMaterial({ color: '#f6e8d8', roughness: 0.8, envMapIntensity: 0.65, vertexColors: true }), { carving: 'stone', depth: 0.45, haze: 0.5 })
  const shade = weather(new THREE.MeshStandardMaterial({ color: '#cd9c92', roughness: 0.85, envMapIntensity: 0.65 }), { carving: 'stone', depth: 0.65, haze: 0.5 })
  const gold = weather(new THREE.MeshStandardMaterial({ color: '#e6bd76', roughness: 0.3, metalness: 1, envMapIntensity: 1.3 }), { carving: 'gold', haze: 0.4 })
  const band = weather(new THREE.MeshStandardMaterial({ color: '#f4e2cd', roughness: 0.9, envMapIntensity: 0.62 }), { carving: 'frieze', haze: 0.5 })
  const iron = new THREE.MeshStandardMaterial({ color: '#3a2b3c', roughness: 0.45, metalness: 0.8 })
  const lights: [THREE.Vector3, number, string][] = []

  const floor = new THREE.Mesh(ground(), weather(new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.7, envMapIntensity: 0.6 }), { carving: 'rock', depth: 0.5, scale: 0.21, haze: 0.4 }))
  floor.position.y = FLOOR
  floor.receiveShadow = true
  group.add(floor)
  dais(group, gold)

  // Seating: stepped rings with rounded noses, spun from one profile. Each inner corner is shaded.
  const outline: [number, number, number][] = [[10.8, FLOOR - 0.5, 0.6], [10.8, FLOOR + 0.05, 0.6], [10.8, FLOOR + 0.82, 1], [10.87, FLOOR + 0.9, 1.05], [11.23, FLOOR + 0.9, 1.05], [11.3, FLOOR + 0.83, 1]]
  let y = FLOOR + 0.5
  for (let i = 0; i < 8; i++) {
    const r = 11.3 + i * 0.8
    outline.push([r, y, 0.52], [r + 0.3, y, 0.86], [r + 0.74, y, 0.9], [r + 0.8, y, 0.56])
    y += 0.42
    if (i < 7) outline.push([r + 0.8, y - 0.07, 1], [r + 0.87, y, 1.06])
  }
  const top = y - 0.42
  outline.push([19.34, top, 1], [19.4, top - 0.07, 1], [19.4, FLOOR - 1, 0.75])
  outline.reverse()
  const steps = outline.map(([r, h]) => new THREE.Vector2(r, h))
  const bank = (mid: number) => {
    const g = new THREE.LatheGeometry(steps, 40, mid - HALF, HALF * 2), c = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < c.length / 3; i++) { const t = outline[i % steps.length][2]; c.set([t, t * 0.96, t * 0.97], i * 3) }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return plain(g)
  }
  const cap = (mid: number, side: number) => shaded(new THREE.ShapeGeometry(new THREE.Shape(steps)).rotateY(mid + side * HALF - Math.PI / 2), (_, h) => 0.7 + Math.min(0.3, (h - FLOOR) * 0.12))
  const seats = mergeGeometries([Math.PI / 2, -Math.PI / 2].flatMap((mid) => [bank(mid), cap(mid, -1), cap(mid, 1)]))
  seats.computeVertexNormals()
  const bowl = new THREE.Mesh(seats, Object.assign(weather(stone.clone(), { carving: 'stone', depth: 0.8, haze: 0.5 }), { side: THREE.DoubleSide }))
  bowl.castShadow = bowl.receiveShadow = true
  group.add(bowl)

  // Stairways down through the seating, with low side walls.
  const flight = merge(Array.from({ length: 8 }, (_, i) => block(1.1, 0.68, 0.86, 0.06).translate(0, FLOOR + 0.28 + i * 0.42, -(11.6 + i * 0.8))))
  const rails = merge([-0.68, 0.68].flatMap((x) => Array.from({ length: 8 }, (_, i) => block(0.2, 0.62, 0.84, 0.05).translate(x, FLOOR + 0.56 + i * 0.42, -(11.6 + i * 0.8)))))
  const ways = [-0.42, 0.42].flatMap((a) => [a + Math.PI / 2, a - Math.PI / 2]).map((a) => new THREE.Matrix4().makeRotationY(a))
  group.add(instances(flight, shade, ways), instances(shaded(rails, () => 1), smooth, ways))

  // Outer wall: arched bays with columns and a cornice, stacked up to three high.
  const width = (TAU * WALL) / BAYS, base = top
  const arches: THREE.Matrix4[] = [], backs: THREE.Matrix4[] = [], glowing: THREE.Matrix4[] = [], columns: THREE.Matrix4[] = [], ledges: THREE.Matrix4[] = [], crowns: THREE.Matrix4[] = [], lamps: THREE.Matrix4[] = []
  const at = (i: number, r: number, h: number) => {
    const a = (i / BAYS) * TAU
    return new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * r, h, Math.sin(a) * r)
  }
  for (let i = 0; i < BAYS; i++) {
    const n = storeys(i), beside = storeys((i + 1) % BAYS)
    if (n < 0 && beside < 0) continue
    // One storey also stands below seat level, facing outwards.
    for (let k = n < 0 ? 0 : -1; k < n; k++) {
      const h = base + k * STOREY
      arches.push(at(i + 0.5, WALL, h)); ledges.push(at(i + 0.5, WALL, h + STOREY))
      // The highest arches stay open to the sky; the rest are deep niches with a lamp inside.
      if (k < 2 && (k < n - 1 || k < 0)) {
        ;((i + k) % 2 === 0 ? glowing : backs).push(at(i + 0.5, WALL, h))
        for (const r of [WALL - 0.42, WALL + 0.42]) if ((r > WALL || k >= 0) && (i + k) % 2 === 0) { const m = at(i + 0.5, r, h + 0.32); lamps.push(m); lights.push([new THREE.Vector3().setFromMatrixPosition(m).setY(h + 0.72), 1.7, '#ff9a3d']) }
      }
    }
    for (let k = -1; k < Math.max(n, beside); k++) columns.push(at(i + 1, WALL, base + k * STOREY))
    if (n === 3) crowns.push(at(i + 0.5, WALL, base + 3 * STOREY))
  }
  group.add(instances(archBay(width * 1.03), stone, arches))
  const recess = new THREE.MeshBasicMaterial({ vertexColors: true })
  group.add(instances(niche(width, true), recess, glowing, false), instances(niche(width, false), recess, backs, false))
  const lamp = merge([new THREE.CylinderGeometry(0.1, 0.14, 0.1, 8).translate(0, 0.05, 0), new THREE.CylinderGeometry(0.03, 0.12, 0.12, 8).translate(0, 0.56, 0)])
  group.add(instances(lamp, gold, lamps, false), instances(new THREE.SphereGeometry(0.115, 10, 8).scale(1, 1.6, 1).translate(0, 0.32, 0), new THREE.MeshBasicMaterial({ color: '#ffe0a0', toneMapped: false }), lamps, false))
  const shaft = new THREE.LatheGeometry([[0.25, 0.24], [0.27, 0.3], [0.23, 0.38], [0.2, 0.44], [0.185, STOREY - 0.62], [0.2, STOREY - 0.52], [0.27, STOREY - 0.42], [0.27, STOREY - 0.36]].map(([r, h]) => new THREE.Vector2(r, h)), 8)
  const column = merge([-0.78, 0.78].flatMap((z) => [shaded(shaft.clone().translate(0, 0, z), (_, h) => 0.82 + 0.18 * Math.min(1, h)), shaded(block(0.6, 0.26, 0.5).translate(0, 0.13, z), () => 1), shaded(block(0.62, 0.24, 0.52).translate(0, STOREY - 0.24, z), () => 1)]))
  group.add(instances(column, smooth, columns))
  group.add(instances(merge([block(width * 1.1, 0.16, 1.8, 0.05), block(width * 1.12, 0.14, 2.06, 0.05).translate(0, 0.13, 0)]), shade, ledges))
  group.add(instances(merge([block(width * 1.13, 0.1, 2.12, 0.03).translate(0, 0.25, 0), new THREE.ConeGeometry(0.16, 0.6, 6).translate(0, 0.58, 0), new THREE.SphereGeometry(0.13, 10, 8).translate(0, 0.92, 0)]), gold, crowns))
  // A carved band runs under every ledge, on both faces of the wall, and along the front of the seats.
  const carvedBand = mergeGeometries([1, -1].map((side) => { const g = new THREE.PlaneGeometry(width * 1.03, 0.52).translate(0, STOREY - 0.34, 0.632), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 1.25); return side > 0 ? g : g.rotateY(Math.PI) }))
  group.add(instances(carvedBand, band, arches, false))
  const front = mergeGeometries([Math.PI / 2, -Math.PI / 2].map((mid) => {
    const g = new THREE.CylinderGeometry(10.77, 10.77, 0.6, 40, 1, true, mid - HALF, HALF * 2), uv = g.attributes.uv, nor = g.attributes.normal
    for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * 7); nor.setXYZ(i, -nor.getX(i), 0, -nor.getZ(i)) }
    const a = g.index!.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]
    return g.translate(0, FLOOR + 0.42, 0)
  }))
  const seatBand = new THREE.Mesh(front, band)
  seatBand.receiveShadow = true
  group.add(seatBand)
  // Blocks that fell from the broken ends of the wall.
  const fallen = Array.from({ length: 14 }, (_, i) => {
    const q = i % 4, a = [0.86, Math.PI - 0.86, Math.PI + 0.86, -0.86][q] + Math.sin(i * 5.1) * 0.05, r = 15.2 + ((i * 7) % 9) * 0.42, k = 0.5 + ((i * 3) % 5) * 0.15
    return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, FLOOR + 0.17 * k, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(i % 3 ? 0 : 0.3, i * 1.9, i % 2 ? 0 : 0.22)), new THREE.Vector3(k, k, k))
  }).filter((m) => Math.abs(m.elements[14]) < 12.4)
  group.add(instances(shaded(block(0.95, 0.5, 0.6, 0.08), () => 0.95), stone, fallen))
  banners(group, clock, base)

  // An entrance gate in the middle of each side, with a portcullis and a lamp on either post.
  const gate = new THREE.Shape([[1.3, 0], [2.5, 0], [2.5, 4.1], [1.7, 4.1], [1.7, 4.6], [0, 5.5], [-1.7, 4.6], [-1.7, 4.1], [-2.5, 4.1], [-2.5, 0], [-1.3, 0], [-1.3, 2.3]].map(([a, b]) => new THREE.Vector2(a, b)))
  gate.absarc(0, 2.3, 1.3, Math.PI, 0, true)
  const face = new THREE.ExtrudeGeometry(gate, { depth: 2.4, bevelThickness: 0.09, bevelSize: 0.09, bevelOffset: -0.09, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -2.4)
  const posts = [-1, 1].flatMap((s) => [block(0.86, 4.5, 0.6, 0.08).translate(s * 2.1, 2.25, 0.2), block(1.06, 0.3, 0.8, 0.07).translate(s * 2.1, 0.15, 0.2), block(1.06, 0.28, 0.8, 0.07).translate(s * 2.1, 4.42, 0.2)])
  const stones = Array.from({ length: 11 }, (_, i) => block(0.4, 0.52, 0.36, 0.05).translate(0, 1.62, 0.04).rotateZ((i / 10 - 0.5) * Math.PI).translate(0, 2.3, 0))
  const gates = [0, Math.PI].map((a) => new THREE.Matrix4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * 10.7, FLOOR, Math.sin(a) * 10.7))
  group.add(instances(shaded(face, (x, h, z) => (Math.abs(x) < 1.32 && h < 3.65 && z < -0.1 ? 0.3 : 0.82 + 0.18 * Math.min(1, h))), stone, gates), instances(shaded(merge([...posts, ...stones]), () => 1.02), smooth, gates))
  const bars = [...[-0.95, -0.47, 0, 0.47, 0.95].map((x) => new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6).translate(x, 1.9, -0.9)), ...[0.7, 1.5, 2.3, 3].map((h) => block(2.7, 0.09, 0.07, 0.02).translate(0, h, -0.9))]
  group.add(instances(merge(bars), iron, gates, false), instances(new THREE.ShapeGeometry(new THREE.Shape(archPath(1.4, 0, 2.3).getPoints(10))).translate(0, 0, -1.7), new THREE.MeshBasicMaterial({ color: '#1d0c1e' }), gates, false))
  const emblem = merge([new THREE.TorusGeometry(0.34, 0.07, 8, 24).translate(0, 4.55, 0.13), new THREE.OctahedronGeometry(0.2).scale(1, 1.4, 0.6).translate(0, 4.55, 0.14), ...[-1, 1].map((s) => new THREE.ConeGeometry(0.2, 0.55, 6).translate(s * 2.1, 4.84, 0.2))])
  group.add(instances(emblem, gold, gates, false))
  const torch = gates.flatMap((m) => [-2.1, 2.1].map((x) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 2.7, 0.75))))
  group.add(instances(merge([new THREE.CylinderGeometry(0.14, 0.05, 0.5, 8).translate(0, -0.25, 0), block(0.08, 0.08, 0.4, 0.02).translate(0, -0.3, -0.2)]), iron, torch, false))

  // Braziers on the floor beside the open ends.
  const bowls = [-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.Matrix4().makeTranslation(x * 7.5, FLOOR, z * 7.35)))
  const stand = merge([new THREE.LatheGeometry([[0.62, 0], [0.62, 0.12], [0.4, 0.2], [0.17, 0.34], [0.13, 1.05], [0.2, 1.18], [0.5, 1.32], [0.68, 1.55], [0.72, 1.72], [0.62, 1.74], [0.4, 1.56], [0, 1.5]].map(([r, h]) => new THREE.Vector2(r, h)), 18), new THREE.TorusGeometry(0.7, 0.05, 6, 24).rotateX(Math.PI / 2).translate(0, 1.7, 0)])
  group.add(instances(stand, gold, bowls))
  const fires = [...bowls.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.52, 0)).multiply(new THREE.Matrix4().makeScale(1.5, 1.5, 1.5))), ...torch.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.06, 0)).multiply(new THREE.Matrix4().makeScale(0.85, 0.85, 0.85)))]
  const flames = instances(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ ...flameShader, uniforms: { clock }, side: THREE.DoubleSide, toneMapped: false }), fires, false)
  flames.receiveShadow = false; flames.frustumCulled = false
  group.add(flames)
  for (const m of bowls) { const v = new THREE.Vector3().setFromMatrixPosition(m); lights.push([v.clone().setY(FLOOR + 2.1), 5.2, '#ff8a34']) }
  for (const m of torch) lights.push([new THREE.Vector3().setFromMatrixPosition(m).add(new THREE.Vector3(0, 0.3, 0)), 2.6, '#ff8a34'])
  const glow = glows(lights, clock)
  group.add(glow)

  // Guardians in stone at the four ends of the seating: angels on the light side, demons on the dark.
  const pedestal = merge([block(2, 0.34, 2, 0.08).translate(0, 0.17, 0), block(1.6, 0.9, 1.6, 0.08).translate(0, 0.75, 0), block(1.85, 0.26, 1.85, 0.08).translate(0, 1.3, 0)])
  for (const z of [1, -1]) {
    const spots = [-1, 1].map((x) => new THREE.Matrix4().makeRotationY(Math.atan2(-x, -z * 0.55)).setPosition(x * 13.2, top, z * 11.1))
    group.add(instances(shaded(pedestal, (_, h) => 0.75 + 0.25 * Math.min(1, h)), smooth, spots))
    const g = figure(z > 0 ? 'swordAngel' : 'tridentDemon').clone().scale(5, 5, 5).translate(0, 3.93, 0)
    g.deleteAttribute('flap')
    group.add(instances(shaded(g, (_, h) => 0.7 + 0.3 * Math.min(1, (h - 1.4) / 2.5)), z > 0 ? smooth : Object.assign(weather(smooth.clone(), { carving: 'stone', depth: 0.45, haze: 0.5 }), { color: new THREE.Color('#8d6a86') }), spots))
  }

  const { stones: rocks, mist } = island(group, clock)

  // Sun shafts slanting in through the open arches of the west wall.
  const rays = new THREE.ShaderMaterial({
    uniforms: { power: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float power; void main(){ float a = smoothstep(0., .3, vUv.x) * smoothstep(1., .7, vUv.x) * smoothstep(0., .1, vUv.y) * pow(1. - vUv.y, 1.3); gl_FragColor = vec4(vec3(1., .80, .48) * a * .15 * power, 1.); }',
  })
  const strips: THREE.BufferGeometry[] = [], down = SUNLIGHT.clone().negate(), up = new THREE.Vector3(0, 1, 0), across = new THREE.Vector3().crossVectors(up, down).normalize(), over = new THREE.Vector3().crossVectors(down, across)
  for (let i = 0; i < BAYS; i++) {
    const a = ((i + 0.5) / BAYS) * TAU, n = storeys(i)
    if (n < 1 || Math.cos(a) > 0 || Math.sin(a) < -0.25) continue
    const from = new THREE.Vector3(Math.cos(a) * (WALL - 0.4), base + (n - 1) * STOREY + 1.5, Math.sin(a) * (WALL - 0.4)), long = 9 + n * 2.4
    for (const side of [across, over]) {
      const g = new THREE.PlaneGeometry(1, 1), q = g.attributes.position
      for (let v = 0; v < 4; v++) { const w = q.getX(v) * (1.25 + g.attributes.uv.getY(v) * 0.7), t = g.attributes.uv.getY(v) * long; q.setXYZ(v, from.x + side.x * w + down.x * t, from.y + side.y * w + down.y * t, from.z + side.z * w + down.z * t) }
      strips.push(g)
    }
  }
  const shafts = new THREE.Mesh(mergeGeometries(strips), rays)
  shafts.renderOrder = 4
  group.add(shafts)
  group.updateMatrixWorld(true)
  return { group, clock, shafts, rays, rocks, mist }
}

export function Arena() {
  const { group, clock, shafts, rays, rocks, mist } = useMemo(build, [])
  useFrame((_, delta) => {
    shafts.visible = live.level < 2
    mist.visible = live.level < 2 && !calm()
    if (calm()) return
    clock.value += Math.min(delta, 0.1)
    rays.uniforms.power.value = 0.85 + 0.15 * Math.sin(clock.value * 0.5)
    rocks.position.y = Math.sin(clock.value * 0.25) * 0.5
    rocks.updateMatrix(); rocks.updateMatrixWorld()
  })
  return <primitive object={group} />
}
