import * as THREE from 'three'
import { FIGURES } from '../characters'
import { calm } from '../settings'
import { heavens } from './Sky'

/** What the parts of the war share. Everything here stands still while effects are reduced. */
export const war = {
  /** Runs only while the war does. */
  clock: { value: 0 },
  /** How fiercely it burns: low while someone is thinking over the board, 1 out in the open. */
  rage: { value: 1 },
  /** Where each figure of the courts stands at this moment, in the order of FIGURES. */
  spots: FIGURES.map((f) => new THREE.Vector3(...f.at)),
  /** The four gods beyond the courts: where they stand, how tall, how strongly they burn. */
  gods: [] as { at: THREE.Vector3; tall: number; side: number; power: number }[],
}
export function advance(delta: number) {
  if (!calm()) war.clock.value += Math.min(delta, 0.1)
  war.rage.value = calm() ? 0.5 : 0.3 + 0.7 * heavens.battle
}

/** The roads the two hosts charge along, each from a gate at |z| = LONG to the front at z = 0. */
export const LONG = 92
export const ROADS: [x: number, y: number][] = [[-70, -7], [34, -37], [112, 2], [-16, -64]]
/** The same bend for the ground and for whoever runs on it: t is 0 at the gate and 1 at the front. */
export const ROAD = /* glsl */ `
vec3 road(vec2 at, float side, float t){
  float back = 1. - t;
  return vec3(at.x + sin(t * 4.2 + at.y) * 5. * back, at.y + back * back * 20. + sin(t * 7. + at.x) * 1.2 * back, side * mix(${LONG}., 1.5, t));
}`

/** Light, quick noise for fire: two turns of a value noise. */
export const FIRE = /* glsl */ `
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fire(vec2 p){ return n2(p) * .62 + n2(p * 2.3 + 7.) * .38; }
/** Golden fire for the light, violet lightning edged with crimson for the dark. \`k\` runs from the cool edge to the hot heart. */
vec3 flame(float k, float side){
  vec3 gold = mix(mix(vec3(.96, .36, .06), vec3(1., .68, .14), smoothstep(0., .45, k)), vec3(1., .97, .78), smoothstep(.45, .95, k));
  vec3 dusk = mix(mix(vec3(.62, .04, .20), vec3(.52, .14, .98), smoothstep(0., .45, k)), vec3(.94, .82, 1.), smoothstep(.45, .95, k));
  return mix(dusk, gold, side);
}`

/** A quad for every instance, with the given per-instance numbers. */
export function quads(count: number, attributes: Record<string, [size: number, fill: (i: number) => number[]]>, sx = 1, sy = 1) {
  const flat = new THREE.PlaneGeometry(1, 1, sx, sy), g = new THREE.InstancedBufferGeometry()
  g.index = flat.index; g.setAttribute('position', flat.attributes.position); g.setAttribute('uv', flat.attributes.uv)
  for (const [name, [size, fill]] of Object.entries(attributes)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => fill(i)).flat()), size))
  g.instanceCount = count
  return g
}
/** A see-through surface that shines without writing depth. */
export const glowing = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, additive = false) => new THREE.ShaderMaterial({
  uniforms: { clock: war.clock, rage: war.rage, ...uniforms }, vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
})
export const rnd = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }
