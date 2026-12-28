import * as THREE from 'three'
import type { Color } from '../game/rules'
import { file } from '../files'
import { texture } from '../scene/bitmaps'

/**
 * What lies around the islands of the story: a sky full of slow clouds, stars between them, clouds near enough to
 * fly through, and the two planets of the kings. The skies, the clouds and the ground of the planets were drawn
 * ahead by marching light through real volumes, so here they cost no more than a picture.
 */
const TAU = Math.PI * 2, { clamp } = THREE.MathUtils
/** The pictures of a universe, so that they can be fetched before it is asked for. */
export const SKIES = (realm: Color | null) => [`sky-${realm ?? 'all'}`, 'puffs', 'pearl', 'pearl-d', 'ash', 'ash-d']
const kept = new Map<string, Promise<THREE.Texture>>()
export function picture(name: string) {
  let t = kept.get(name)
  if (!t) {
    t = texture(file(`story/sky/${name}.webp`))
    t.catch(() => kept.delete(name)); kept.set(name, t)
  }
  return t
}
/** Lets go of the pictures of the skies that are not `kept`. A phone has no room for all of them. */
export function forgetSkies(keep: string[] = []) { for (const [name, t] of kept) if (!keep.includes(name)) { kept.delete(name); void t.then((x) => x.dispose(), () => {}) } }
const color = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }

/** Where the light comes from: low on the left, behind the white planet. */
export const DAWN = new THREE.Vector3(-0.8, 0.36, -0.74).normalize()

/** The dome. Its clouds move without ever going away: two copies of the picture flow a little way and take turns. */
export async function firmament(realm: Color | null) {
  const map = await picture(`sky-${realm ?? 'all'}`), time = { value: 0 }, group = new THREE.Group()
  map.wrapS = THREE.RepeatWrapping; map.minFilter = map.magFilter = THREE.LinearFilter; map.generateMipmaps = false; map.colorSpace = THREE.NoColorSpace
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { map: { value: map }, time },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float time; varying vec3 d;
      void main(){ vec3 e = normalize(d); vec2 u = vec2(atan(e.x, -e.z) / 6.2831853 + .5, 1. - acos(clamp(e.y, -1., 1.)) / 3.14159265);
        float low = smoothstep(.72, .5, u.y) * smoothstep(0., .12, u.y); vec2 flow = vec2(.011 + .004 * sin(u.x * 18.85), .0035 * sin(u.x * 12.566 + u.y * 9.)) * low;
        float a = fract(time * .012), b = fract(a + .5), k = abs(a * 2. - 1.);
        vec3 c = mix(textureLod(map, u - flow * (a - .5), 0.).rgb, textureLod(map, u - flow * (b - .5), 0.).rgb, k);
        ${realm ? '' : 'c *= vec3(.86, .9, 1.03);'} c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.55) - .5) / 200.; gl_FragColor = vec4(c, 1.); }`,
  }))
  dome.renderOrder = -10; dome.frustumCulled = false
  // Stars only where the sky is dark, never in front of a cloud.
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const g = c.getContext('2d', { willReadFrequently: true })!; if (!map.flipY) g.setTransform(1, 0, 0, -1, 0, 256) // it is stored upside down
  g.drawImage(map.image as CanvasImageSource, 0, 0, 512, 256)
  const seen = g.getImageData(0, 0, 512, 256).data, at: number[] = [], size: number[] = []
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < (realm === 'w' ? 500 : 5200); i++) {
    const y = r() * 1.5 - 0.5, a = r() * TAU, w = Math.sqrt(1 - Math.min(1, y * y)), px = ((Math.floor(((a / TAU + 0.5) % 1) * 512)) + Math.floor((Math.acos(clamp(y, -1, 1)) / Math.PI) * 255) * 512) * 4
    const light = Math.max(seen[px], seen[px + 1] * 1.1, seen[px + 2] * 0.62), big = 0.3 + r() ** 7 * 3
    if (light > (realm === 'w' ? 999 : 56) || y < -0.1) continue
    at.push(Math.sin(a) * w * 430, y * 430, -Math.cos(a) * w * 430); size.push(big)
  }
  const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); p.setAttribute('size', new THREE.Float32BufferAttribute(size, 1))
  const stars = new THREE.Points(p, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { time, power: { value: realm === 'w' ? 0.5 : 1 } },
    vertexShader: 'attribute float size; uniform float time; varying float a, big; void main(){ a = (.62 + .38 * sin(time * (.4 + fract(size * 7.)) + size * 90.)) * min(1., .32 + size * .7); big = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 2.4 + size * 4.6; }',
    fragmentShader: 'uniform float power; varying float a, big; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.; float d = length(q), k = smoothstep(.42, .0, d) + step(1.4, big) * max(0., 1. - q.x * q.y * 60.) * max(0., 1. - d) * .55; gl_FragColor = vec4(mix(vec3(.8, .87, 1.), vec3(1., .9, .72), fract(big * 5.3)) * k * a * power, 1.); }',
  }))
  stars.renderOrder = -9; stars.frustumCulled = false
  group.add(dome, stars)
  return { group, time }
}

/** Clouds in the air between the islands. They face the camera, drift, and thin out when it comes close. */
export async function vapour(all: { at: [number, number, number]; size: number }[], sun: string, shade: string, power = 1) {
  const map = await picture('puffs'); map.colorSpace = THREE.NoColorSpace
  const g = new THREE.InstancedBufferGeometry(), one = new THREE.PlaneGeometry(2, 1.25), time = { value: 0 }
  g.index = one.index; g.attributes.position = one.attributes.position; g.attributes.uv = one.attributes.uv
  g.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from(all.flatMap((c) => [...c.at, c.size])), 4))
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(Float32Array.from(all, (_, i) => i), 1))
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { map: { value: map }, time, sun: { value: new THREE.Color(sun) }, shade: { value: new THREE.Color(shade) }, power: { value: power } },
    vertexShader: `attribute vec4 spot; attribute float kind; uniform float time; varying vec2 u; varying float a;
      void main(){ vec3 c = spot.xyz; c.x += sin(time * .03 + kind * 1.7) * 1.6; c.y += sin(time * .11 + kind) * .12; vec4 p = viewMatrix * vec4(c, 1.); float flip = mod(kind, 2.) < 1. ? 1. : 1.; p.xy += position.xy * spot.w * vec2(flip, 1.);
        a = smoothstep(spot.w * .5 + .6, spot.w * 1.4 + 2.5, -p.z) * smoothstep(150., 90., -p.z); float q = mod(floor(kind * 1.618), 4.); u = (uv + vec2(mod(q, 2.), floor(q / 2.))) * .5; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sun, shade; uniform float power; varying vec2 u; varying float a;
      void main(){ vec4 t = texture2D(map, u); float k = t.a * a * power; if (k < .004) discard; gl_FragColor = vec4(sun * t.r * 1.1 + shade * (.28 + .72 * t.g), k);
        #include <colorspace_fragment>
      }`,
  }))
  m.frustumCulled = false; m.renderOrder = 2
  // The furthest first, so that they lie over each other as they should. The order changes slowly.
  const order = all.map((_, i) => i), spot = g.attributes.spot as THREE.InstancedBufferAttribute, kind = g.attributes.kind as THREE.InstancedBufferAttribute, v = new THREE.Vector3()
  let last = -9
  return { object: m, fly(t: number, camera: THREE.Camera) {
    time.value = t
    if (Math.abs(t - last) < 0.4) return
    last = t
    const far = all.map((c) => v.set(...c.at).distanceToSquared(camera.position)); order.sort((a, b) => far[b] - far[a])
    order.forEach((k, i) => { spot.setXYZW(i, ...all[k].at, all[k].size); kind.setX(i, k) }); spot.needsUpdate = kind.needsUpdate = true
  } }
}

/** A thin shell of light around a planet, strongest at its edge on the side of the sun. */
function air(size: number, tint: string, power: number, round: number) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(size * round, 56, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { tint: { value: new THREE.Color(tint) }, power: { value: power }, sun: { value: DAWN }, edge: { value: Math.sqrt(1 - 1 / (round * round)) } },
    vertexShader: 'varying vec3 n, e, w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = normalize(mat3(modelMatrix) * normal); n = w; e = normalize(p.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform vec3 tint, sun; uniform float power, edge; varying vec3 n, e, w; void main(){ float k = clamp(dot(normalize(n), normalize(e)) / edge, 0., 1.); k = pow(k, 3.4); float s = .35 + .65 * smoothstep(-.6, .8, dot(normalize(w), sun)); gl_FragColor = vec4(tint * k * power * s, 1.); }',
  }))
  m.renderOrder = -4
  return m
}
/** One or more fine rings, tilted, with light that runs round them. */
function rings(size: number, tint: string, all: [number, number, number][], time: { value: number }) {
  const o = new THREE.Group()
  for (const [r, thick, k] of all) o.add(new THREE.Mesh(new THREE.TorusGeometry(size * r, size * thick, 6, 200).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, toneMapped: false, uniforms: { tint: { value: new THREE.Color(tint) }, time, power: { value: k } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 tint; uniform float time, power; varying vec2 u; void main(){ float run = pow(.5 + .5 * cos((u.x - time * .02) * 6.2831), 14.) + pow(.5 + .5 * cos((u.x + .43 - time * .02) * 6.2831), 22.); gl_FragColor = vec4(mix(tint, vec3(1., .95, .82), min(1., run)) * (.72 + run * 1.3) * power, min(1., power + run * .4));
      #include <colorspace_fragment>
    }`,
  })))
  return o
}
export interface Planet { group: THREE.Group; at: THREE.Vector3; size: number; turn(t: number): void }
/** The White King's planet is pearl with rivers of gold, the Black King's is burnt rock with violet light in its cracks. */
export async function planet(side: Color, at: [number, number, number], size: number, glow: (color: string, size: number, k: number) => THREE.Object3D): Promise<Planet> {
  const white = side === 'w', [map, data] = await Promise.all((white ? ['pearl', 'pearl-d'] : ['ash', 'ash-d']).map(picture))
  color(map); map.wrapS = data.wrapS = THREE.RepeatWrapping; data.anisotropy = 4
  const time = { value: 0 }, group = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map, roughness: white ? 0.55 : 0.95, metalness: 0 })
  m.customProgramCacheKey = () => `story-planet-${side}`
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { data: { value: data }, time, sun: { value: DAWN } })
    p.vertexShader = p.vertexShader.replace('void main() {', 'varying vec3 vOut;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvOut = normalize(mat3(modelMatrix) * objectNormal);')
    p.fragmentShader = p.fragmentShader.replace('void main() {', `uniform sampler2D data; uniform float time; uniform vec3 sun; varying vec3 vOut; vec4 what;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      void main() {`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        what = texture2D(data, vMapUv); float close = smoothstep(26., 6., length(vViewPosition)), grain = nn(vMapUv * vec2(1400., 700.)) * .6 + nn(vMapUv * vec2(3600., 1800.)) * .4; diffuseColor.rgb *= 1. + (grain - .5) * ${white ? '.10' : '.5'} * close;`)
      .replace('#include <roughnessmap_fragment>', white ? 'float roughnessFactor = what.b;' : 'float roughnessFactor = roughness;')
      .replace('#include <metalnessmap_fragment>', white ? 'float metalnessFactor = what.r * .55;' : 'float metalnessFactor = 0.;')
      // The heights of the picture bend the light, twice as finely as the screen shows them.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv); if (abs(dx.x) < .3 && abs(dy.x) < .3) { float h0 = what.g + grain * .05 * close, h1 = texture2D(data, vMapUv + dx).g + grain * .05 * close, h2 = texture2D(data, vMapUv + dy).g + grain * .05 * close; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 slope = sign(det) * ((h1 - h0) * r1 + (h2 - h0) * r2) * ${(size * (white ? 0.045 : 0.15)).toFixed(3)}; normal = normalize(abs(det) * normal - slope); } }`)
      .replace('#include <emissivemap_fragment>', `float day = smoothstep(-.55, .75, dot(normalize(vOut), sun)); vec3 eye = normalize(vViewPosition); float rim = pow(1. - max(0., dot(normalize(vNormal), eye)), 3.);
        ${white ? 'totalEmissiveRadiance += diffuseColor.rgb * (.10 + .10 * what.r) + vec3(1., .82, .52) * rim * (.12 + .75 * day);'
        : 'float beat = .72 + .28 * sin(time * .9 + vMapUv.x * 40. + vMapUv.y * 17.); float fire = what.r * what.r * (.35 + .65 * what.r); totalEmissiveRadiance += mix(vec3(.30, .04, .95), vec3(.92, .60, 1.), fire) * fire * 2.6 * beat + vec3(.36, .13, .8) * rim * (.16 + .45 * day);'}`)
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(size, 72, 44), m), tilt = new THREE.Group().add(ball); tilt.rotation.set(0.25, 0, white ? 0.32 : -0.28)
  const ring = rings(size, white ? '#ffc65a' : '#c98f4c', white ? [[1.32, 0.007, 1], [1.37, 0.0025, 0.6]] : [[1.27, 0.0055, 0.8]], time); ring.rotation.set(0.2, 0.4, white ? 0.33 : -0.36)
  const veil = glow(white ? '#ffcf87' : '#7a3cff', size * (white ? 6.4 : 5.6), white ? 0.5 : 0.42)
  group.add(tilt, ring, air(size, white ? '#ffd9a0' : '#8a4dff', white ? 0.75 : 0.6, 1.1)); group.position.set(...at)
  veil.renderOrder = -6
  return { group: new THREE.Group().add(group, veil), at: group.position, size, turn(t) {
    time.value = t; ball.rotation.y = t * (white ? 0.022 : -0.018) + (white ? 2.2 : 4.4); ring.rotation.y = 0.4 + t * 0.012; veil.position.copy(group.position)
  } }
}
/** Sparks that travel in long bows from the islands up to the planets. */
export function pilgrims(from: THREE.Vector3[], to: THREE.Vector3[], tints: [string, string]) {
  const n = 180, p = new Float32Array(n * 3), q = new Float32Array(n * 3), k = new Float32Array(n * 2), time = { value: 0 }, r = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
  for (let i = 0; i < n; i++) { from[i % from.length].toArray(p, i * 3); to[i % 2].toArray(q, i * 3); k[i * 2] = r(i, 1); k[i * 2 + 1] = i % 2 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('goal', new THREE.BufferAttribute(q, 3)); g.setAttribute('seed', new THREE.BufferAttribute(k, 2))
  const o = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { time, a: { value: new THREE.Color(tints[0]) }, b: { value: new THREE.Color(tints[1]) } },
    vertexShader: `attribute vec3 goal; attribute vec2 seed; uniform float time; varying float on, side; float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
      void main(){ float u = fract(seed.x + time * (.008 + .007 * h(seed.x * 9.))), e = u * u * (3. - 2. * u); vec3 wide = vec3(h(seed.x * 3.) - .5, h(seed.x * 5.) - .5, h(seed.x * 7.) - .5); vec3 p = mix(position + wide * vec3(5., 1.6, 4.), goal, e); p += wide * vec3(16., 9., 12.) * sin(u * 3.14159); p.y += sin(time * .5 + seed.x * 60.) * .25;
        on = smoothstep(0., .06, u) * smoothstep(1., .8, u) * (.55 + .45 * sin(time * 1.7 + seed.x * 200.)); side = seed.y; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(70. / max(1., -q.z), 1.6, 9.) * (.7 + h(seed.x * 11.)); }`,
    fragmentShader: 'uniform vec3 a, b; varying float on, side; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = pow(max(0., 1. - d), 1.8) * on; gl_FragColor = vec4(mix(a, b, side) * k * 1.5, 1.); }',
  }))
  o.frustumCulled = false; o.renderOrder = 6
  return { object: o, time }
}
