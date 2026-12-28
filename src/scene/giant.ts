import * as THREE from 'three'
import { FIRE, glowing } from './rage'

/** What the gods beyond the courts are made of: their skin and cloth in the light of the sky, their wings, and how they reach. */
export const skinned = /* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
void main(){
  vUv = uv;
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vAt = (modelMatrix * vec4(transformed, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`
export const still = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv; uniform float clock, sway;
void main(){
  vUv = uv; vec3 p = position;
  // Cloth and wings move more the further out they reach.
  p += sway * uv.x * uv.x * vec3(sin(clock * .7 - uv.x * 4.), cos(clock * .55 - uv.x * 3.) * 1.2, sin(clock * .6 - uv.x * 5. + 1.));
  vN = normalize(mat3(modelMatrix) * normal); vAt = (modelMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`
/** Flesh, steel and cloth in the light of sun or moon, softened by the air between, with everything below the waist lost in the bank. */
export const flesh = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
float g1(vec3 p){ p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float grain(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(g1(i), g1(i + vec3(1,0,0)), f.x), mix(g1(i + vec3(0,1,0)), g1(i + vec3(1,1,0)), f.x), f.y), mix(mix(g1(i + vec3(0,0,1)), g1(i + vec3(1,0,1)), f.x), mix(g1(i + vec3(0,1,1)), g1(i + vec3(1,1,1)), f.x), f.y), f.z); }
uniform sampler2D map, bumps; uniform float dark, clash, detail, fade, great; uniform vec3 meet, tint, away;
void main(){
  // Back to where it was posed.
  vec3 own = (vAt - away) / great;
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), eye = normalize(cameraPosition - vAt), to = meet - own;
  vec3 paint; float gloss = .25, grit = .5;
  if (detail > .5) {
    paint = pow(texture2D(map, vUv).rgb, vec3(.4545));
    // The carved surface of the model, turned with the skin by how the picture lies on it.
    vec3 px = dFdx(vAt), py = dFdy(vAt), cut = texture2D(bumps, vUv).xyz * 2. - 1.; vec2 ux = dFdx(vUv), uy = dFdy(vUv);
    vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, u = a * ux.y + b * uy.y; float s = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-12));
    n = normalize(t * s * cut.x * 1.3 - u * s * cut.y * 1.3 + n * cut.z); gloss = .55;
  } else { grit = grain(own * .9) * .6 + grain(own * 2.7) * .4; paint = (dark > .5 ? vec3(.30, .24, .37) : vec3(1., .96, .90)) * (.84 + .30 * grit) * (.90 + .2 * grain(vec3(vUv.x * 90., own.y * 1.4, own.z * 1.4))); }
  vec3 lamp = normalize(vec3(.62, .62, dark > .5 ? .42 : .30)); float l = detail > .5 ? max(0., dot(n, lamp)) : .30 + .70 * abs(dot(n, lamp)), soft = .5 + .5 * n.y, rim = pow(1. - abs(dot(n, eye)), 3.), close = exp(-length(to) / 34.) * max(0., dot(n, normalize(to)) * .7 + .3), shine = pow(max(0., dot(n, normalize(lamp + eye))), 34.) * gloss;
  // Sun on one, moon on the other; sky from above, and the glow of the crossed blades.
  vec3 sun = dark < .5 ? vec3(1.05, .88, .66) : vec3(1.15, 1.00, 1.50), sky = dark < .5 ? vec3(.50, .47, .56) : vec3(.46, .36, .62), hot = dark < .5 ? vec3(1., .74, .36) : vec3(.72, .34, 1.);
  vec3 c = paint * (sky * (.45 + .75 * soft) + sun * l * (.9 + .25 * grit)) + sun * shine + hot * (rim * .30 + close * (.22 + clash * 1.1));
  // A god of fire or storm burns with its own colour from below.
  c += tint * (rim * .7 + smoothstep(34., -8., own.y) * .25);
  float lost = smoothstep(-12., 15., own.y + sin(own.z * .21) * 3. + sin(own.z * .53 + 1.) * 1.5);
  c = mix(c, dark < .5 ? vec3(.97, .88, .84) : vec3(.13, .055, .19), (1. - lost) * .85 + (dark < .5 ? .15 : .08));
  gl_FragColor = vec4(c, lost * .97 * fade);
}`

type V = [number, number, number]
const uvFlat = (g: THREE.BufferGeometry, reach = 0) => { const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, reach ? uv.getX(i) * reach : 0, 0); return g.index ? g.toNonIndexed() : g }

/** Long torn cloth streaming away behind a shoulder. */
export function streamer(from: V, to: V, wide: number, drop: number) {
  const g = new THREE.PlaneGeometry(1, 1, 26, 5), p = g.attributes.position, a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5, v = p.getY(i), w = wide * (0.45 + Math.sin(t * 2.3) * 0.75) * (1 - t * t * 0.75), fold = Math.sin(v * 9 + t * 6) * (0.5 + t * 1.6)
    p.setXYZ(i, a.x + (b.x - a.x) * t + fold, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * drop + v * w + Math.sin(t * 7) * 1.2 * t, a.z + (b.z - a.z) * t + fold * 0.6)
  }
  g.computeVertexNormals()
  return uvFlat(g, 1.6)
}
/** Turns `bone` so that its `end` points at `goal`, keeping everything above it as it is. */
const reachTools = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Quaternion(), p: new THREE.Quaternion() }
export function aim(bone: THREE.Object3D, end: THREE.Object3D, goal: THREE.Vector3) {
  const { a, b, c, q, w, p } = reachTools
  bone.getWorldPosition(a); end.getWorldPosition(b); b.sub(a).normalize(); c.copy(goal).sub(a).normalize()
  q.setFromUnitVectors(b, c); bone.getWorldQuaternion(w); bone.parent!.getWorldQuaternion(p)
  bone.quaternion.copy(p.invert().multiply(q.multiply(w)))
  bone.updateMatrixWorld(true)
}

/** The great wheel of runes that turns behind a god's shoulders; its spokes tell whose it is. `side` is 1 for the light, 0 for the dark. */
export const runes = (spokes: number, side: number, tint: V) => new THREE.Mesh(new THREE.PlaneGeometry(92, 92), glowing({ spokes: { value: spokes }, side: { value: side }, tint: { value: new THREE.Vector3(...tint) } }, 'varying vec2 at; void main(){ at = position.xy / 46.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    FIRE + `varying vec2 at; uniform float clock, spokes, side; uniform vec3 tint; float line(float d, float w){ return smoothstep(w, 0., abs(d)); }
    void main(){ float r = length(at), a = atan(at.y, at.x); if (r > 1.) discard;
      float turn = a + clock * .09, back = a - clock * .14, rune = step(.45, h2(vec2(floor(back * 7.0028), 3.))) * smoothstep(.40, .28, abs(fract(back * 7.0028) - .5));
      float glow = line(r - .70, .012) + line(r - .84, .008) + rune * smoothstep(.045, .03, abs(r - .77)) * .9 + smoothstep(.10, .0, abs(fract(turn * spokes / 6.28318) - .5) * 6.28318 / spokes * r) * smoothstep(.98, .72, r) * smoothstep(.36, .7, r) + line(r - .40, .008) * .7;
      float burn = smoothstep(.95, .70, r) * smoothstep(.62, .70, r) * fire(vec2(a * 3.8197, r * 7. - clock * 1.2)) * .7;
      gl_FragColor = vec4(flame(clamp(.35 + glow * .5, 0., 1.), side) + tint * .4, clamp(glow + burn, 0., 1.) * .8); }`))
