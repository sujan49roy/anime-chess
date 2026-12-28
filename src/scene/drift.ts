import * as THREE from 'three'
import { ISLETS } from '../characters'

/**
 * The floating ground is never still. Each islet sails a slow loop of its own, rising, sinking, turning and
 * tilting as it goes, and carries whoever stands on it. The graphics card moves the ground by the same numbers.
 */
const rnd = (n: number, k = 0) => { const s = Math.sin(n * 91.7 + k * 57.3) * 43758.5453; return s - Math.floor(s) }
const ways = ISLETS.map(({ at, r }, i) => {
  const dark = at[2] < 0, size = Math.min(1, 9 / r)
  return { wide: (dark ? 4.4 : 3.4) * (0.7 + rnd(i) * 0.6) * size, high: (dark ? 4.2 : 3) * (0.7 + rnd(i, 1) * 0.6) * size, pace: (Math.PI * 2) / (15 + rnd(i, 2) * 15) * (rnd(i, 3) < 0.4 ? -1 : 1), turn: 0.16 + rnd(i, 4) * 0.26, tilt: 0.03 + rnd(i, 5) * 0.045, phase: rnd(i, 6) * 6.28 }
})
/** How far each islet is from its place, and how far it has turned (w). */
export const drift = ISLETS.map(() => new THREE.Vector4())
/** How it leans, towards x and towards z. */
export const lean = ISLETS.map(() => new THREE.Vector2())
const home = ISLETS.map(({ at }) => new THREE.Vector3(...at))

export function sail(time: number) {
  ways.forEach((w, i) => {
    const a = time * w.pace + w.phase
    drift[i].set(Math.sin(a) * w.wide, Math.sin(a * 1.31 + 1) * w.high, Math.sin(a * 0.73 + 2) * w.wide * 0.8, Math.sin(a * 0.61) * w.turn)
    lean[i].set(Math.sin(a * 1.17 + 3) * w.tilt, Math.sin(a * 0.89 + 4) * w.tilt)
  })
}
/** Which islet somebody stands on. */
export const under = (x: number, y: number, z: number) => home.reduce((best, h, i) => (Math.hypot(h.x - x, (h.y - y) * 2, h.z - z) < Math.hypot(home[best].x - x, (home[best].y - y) * 2, home[best].z - z) ? i : best), 0)
/** Moves a point along with islet `i`. */
export function carry(i: number, p: THREE.Vector3) {
  const d = drift[i], l = lean[i], h = home[i], x = p.x - h.x, y = p.y - h.y, z = p.z - h.z, c = Math.cos(d.w), s = Math.sin(d.w)
  const u = c * x + s * z, w = c * z - s * x
  return p.set(h.x + d.x + u - l.x * y, h.y + d.y + y + l.x * u + l.y * w, h.z + d.z + w - l.y * y)
}

/** The same for the graphics card: `isle` says which islet a corner belongs to. */
export const SAIL = /* glsl */ `
attribute float isle; uniform vec4 drift[${ISLETS.length}]; uniform vec2 lean[${ISLETS.length}]; uniform vec3 harbour[${ISLETS.length}];
vec3 swing(vec3 p, int i){ float c = cos(drift[i].w), s = sin(drift[i].w); vec3 q = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); vec2 l = lean[i]; return vec3(q.x - l.x * q.y, q.y + l.x * q.x + l.y * q.z, q.z - l.y * q.y); }
vec3 sail(vec3 p){ int i = int(isle + .5); return harbour[i] + drift[i].xyz + swing(p - harbour[i], i); }`
export const sailing = { drift: { value: drift }, lean: { value: lean }, harbour: { value: home } }

/** Lets a lit material sail along. Its carving stays where it was cut. */
export function afloat<T extends THREE.Material>(material: T): T {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (s, r) => {
    before.call(material, s, r)
    Object.assign(s.uniforms, sailing)
    s.vertexShader = SAIL + '\n' + s.vertexShader
      .replace('vec4 wpos = vec4(transformed, 1.); vec3 wnor = objectNormal;', 'vec4 wpos = vec4(position, 1.); vec3 wnor = normal;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = swing(objectNormal, int(isle + .5));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = sail(transformed);')
  }
  material.customProgramCacheKey = () => `${key}/afloat`
  return material
}
