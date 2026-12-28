import * as THREE from 'three'
import { breathe } from '../pace'

/**
 * What grass, soil, stone and snow look like from close by. The files only paint broad colours; here blades,
 * grains, cracks and drifts are laid over them, with a little relief that catches the light. One small picture
 * holds all four, so it costs next to nothing.
 */
const SIZE = 512
/** Noise that repeats at the edges of the picture, so that it can be laid side by side. */
function field(cells: number, seed: number) {
  const grid = new Float32Array(cells * cells); let s = seed
  for (let i = 0; i < grid.length; i++) { s = (s * 16807) % 2147483647; grid[i] = s / 2147483647 }
  return (x: number, y: number) => {
    const a = (x / SIZE) * cells, b = (y / SIZE) * cells, i = Math.floor(a), j = Math.floor(b), f = (v: number) => v * v * (3 - 2 * v), u = f(a - i), v = f(b - j), at = (p: number, q: number) => grid[((q % cells + cells) % cells) * cells + ((p % cells + cells) % cells)]
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
}
let picture: THREE.DataTexture | undefined, drawing: Generator<void, THREE.DataTexture> | undefined
function details() {
  drawing ??= draw()
  while (!picture) { const step = drawing.next(); if (step.done) picture = step.value }
  return picture
}
/** Draws it ahead, a little in every frame. */
export async function warmGround() {
  drawing ??= draw()
  while (!picture) { await breathe(); if (picture) return; const step = drawing.next(); if (step.done) picture = step.value }
}
function* draw(): Generator<void, THREE.DataTexture> {
  const out = new Uint8Array(SIZE * SIZE * 4), blades = new Float32Array(SIZE * SIZE), [a, b, c, d, e] = [field(8, 11), field(24, 23), field(64, 37), field(160, 53), field(256, 71)]
  // Grass: thousands of short strokes, each lighter towards its tip.
  let s = 97
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 9000; i++) {
    const x = r() * SIZE, y = r() * SIZE, turn = r() * 6.283, long = 7 + r() * 13, light = 0.25 + r() * 0.75, bow = (r() - 0.5) * 0.09
    for (let k = 0; k < long; k += 0.7) { const u = turn + k * bow, px = (Math.floor(x + Math.cos(u) * k) + SIZE) % SIZE, py = (Math.floor(y + Math.sin(u) * k) + SIZE) % SIZE; blades[py * SIZE + px] = light * (0.35 + 0.65 * (k / long)) }
  }
  // Stone: the borders between random points are its cracks.
  const n = 9, dots = Array.from({ length: n * n }, () => [r(), r()])
  for (let y = 0; y < SIZE; y++) { if (y % 16 === 0) yield; for (let x = 0; x < SIZE; x++) {
    const at = (y * SIZE + x) * 4, wx = x + 26 * (b(x, y) - 0.5) + 9 * (c(x, y) - 0.5), wy = y + 26 * (b(y, x) - 0.5) + 9 * (c(y, x) - 0.5), gx = (wx / SIZE) * n, gy = (wy / SIZE) * n
    let one = 9, two = 9
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = Math.floor(gx) + i, q = Math.floor(gy) + j, dot = dots[((q + n) % n) * n + ((p + n) % n)], l = Math.hypot(p + dot[0] - gx, q + dot[1] - gy); if (l < one) { two = one; one = l } else if (l < two) two = l }
    const grain = 0.5 * d(x, y) + 0.5 * e(x, y), crack = Math.min(1, (two - one) * 9)
    out[at] = 255 * Math.min(1, 0.2 + 0.8 * blades[y * SIZE + x])
    out[at + 1] = 255 * (0.42 * grain + 0.33 * c(x, y) + 0.25 * (d(y, x) > 0.8 ? 1 : 0.35)) // soil, with small stones in it
    out[at + 2] = 255 * (0.3 + 0.7 * crack) * (0.62 + 0.38 * (0.5 * grain + 0.5 * b(x, y)))
    out[at + 3] = 255 * (0.45 * a(x, y) + 0.3 * b(x, y * 0.999) + 0.13 * c(x, y) + 0.12 * e(x, y)) // snow
  } }
  const picture = new THREE.DataTexture(out, SIZE, SIZE); picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.magFilter = THREE.LinearFilter; picture.generateMipmaps = true; picture.anisotropy = 8; picture.needsUpdate = true
  return picture
}

const LAND = /^(grass|ground|snow|land)$/, STONE = /^(rock|stone|slab|pave|bark|trim)$/
const done = new WeakSet<THREE.Material>()
/** Gives a material the surface of what it is made of. `dense` is how often the picture repeats in one unit of length. */
export function weather(m: THREE.MeshStandardMaterial, kind: 'land' | 'stone', dense = 0.55, power = 1) {
  if (done.has(m)) return
  done.add(m)
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (p, renderer) => {
    before.call(m, p, renderer)
    p.uniforms.details = { value: details() }; p.uniforms.dense = { value: dense }; p.uniforms.worn = { value: power }
    p.vertexShader = p.vertexShader.replace('void main() {', 'varying vec3 vSpot, vSide;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.)).xyz; vSide = mat3(modelMatrix) * objectNormal;')
    p.fragmentShader = p.fragmentShader.replace('void main() {', 'uniform sampler2D details; uniform float dense, worn; varying vec3 vSpot, vSide;\nfloat relief;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 side = abs(normalize(vSide)), spot = vSpot * dense; float close = smoothstep(46., 7., length(vViewPosition));
      ${kind === 'land' ? `
      vec4 a = texture2D(details, spot.xz), b = texture2D(details, mat2(.82, .57, -.57, .82) * spot.xz * .37 + .3), wall = texture2D(details, side.x > side.z ? spot.zy : spot.xy);
      vec3 was = diffuseColor.rgb; float big = b.a, green = smoothstep(.0, .09, was.g - max(was.r * .96, was.b)), white = smoothstep(.42, .7, min(was.r, min(was.g, was.b))) * (1. - green), steep = smoothstep(.8, .55, side.y);
      vec4 g = texture2D(details, mat2(.6, .8, -.8, .6) * spot.xz * .52);
      vec3 grass = was * (.72 + .4 * g.r + .16 * a.r + .2 * (b.a - .5)) * mix(vec3(.93, .98, .82), vec3(1.1, 1.03, .92), smoothstep(.3, .7, big));
      vec3 soil = was * (.6 + .74 * a.g) * (.86 + .3 * big), snow = was * (.9 + .16 * a.a + .06 * (a.g - .5)) + .5 * step(.93, a.g * b.g * 2.3) * vec3(.2, .24, .3);
      vec3 bare = mix(was * vec3(.86, .68, .5), was, white) * (.5 + .75 * wall.b);
      vec3 all = mix(mix(soil, grass, green), snow, white); all = mix(all, bare, steep * (.75 - .35 * white));
      relief = mix(mix(a.g, g.r * .5, green), a.a * .8, white) * (1. - steep) + wall.b * steep * 1.4;
      diffuseColor.rgb = mix(was * (.93 + .16 * big), all, .35 + .65 * close);` : `
      vec3 w = pow(side, vec3(4.)); w /= w.x + w.y + w.z;
      vec4 a = texture2D(details, spot.zy * .8) * w.x + texture2D(details, spot.xz * .8) * w.y + texture2D(details, spot.xy * .8) * w.z;
      relief = a.b * 1.2 + a.g * .3; diffuseColor.rgb *= mix(1., (.56 + .5 * a.b + .22 * a.g), (.4 + .6 * close) * worn);`}
      relief *= close * worn;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * ${kind === 'land' ? '.035' : '.045'} / dense * .55; normal = normalize(abs(det) * normal - slope); }`)
  }
  m.customProgramCacheKey = () => `${key}|${kind}`
  m.needsUpdate = true
}
/** Goes through everything on a stage once, and gives land and stone their surface. */
export function weatherAll(o: THREE.Object3D) {
  o.traverse((x) => {
    if (!(x instanceof THREE.Mesh) || x instanceof THREE.SkinnedMesh) return
    for (const m of [x.material].flat()) if (m instanceof THREE.MeshStandardMaterial && !m.map) { if (LAND.test(m.name)) weather(m, 'land'); else if (STONE.test(m.name)) weather(m, 'stone', 0.55, /rock|slab|bark/.test(m.name) ? 1 : 0.24) }
  })
}
