import * as THREE from 'three'
import type { Point } from './actor'

/** The light and magic of the story. Everything is drawn by small shaders and moves only with the time it is given. */

const glow = `float dots(vec2 p){ float d = length(p - .5) * 2.; return d > 1. ? 0. : pow(1. - d, 2.4) + smoothstep(.28, 0., d); }`
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** Points of light that are placed by hand at each moment. */
export class Sparks {
  readonly object: THREE.Points
  private at: THREE.BufferAttribute
  private look: THREE.BufferAttribute
  /** `solid` ones cover what is behind them, to be seen against a bright day. */
  constructor(n: number, color: string, size: number, solid = false) {
    const g = new THREE.BufferGeometry()
    this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.look = new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)
    g.setAttribute('position', this.at); g.setAttribute('power', this.look)
    this.object = new THREE.Points(g, new THREE.ShaderMaterial({
      ...add, ...(solid ? { blending: THREE.NormalBlending } : {}), uniforms: { tint: { value: new THREE.Color(color) }, size: { value: size } },
      vertexShader: 'attribute float power; uniform float size; varying float vP; void main(){ vP = power; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = size * sqrt(max(power, 0.)) * 900. / max(.5, -p.z) * projectionMatrix[1][1] / 2.; }',
      fragmentShader: `uniform vec3 tint; varying float vP; ${glow} void main(){ float a = dots(gl_PointCoord) * min(vP, 1.); if (a < .01) discard; gl_FragColor = ${solid ? 'vec4(mix(tint, vec3(1., .98, .8), smoothstep(.5, 1.2, a)), min(1., a * 1.5)); \n#include <colorspace_fragment>\n' : 'vec4(mix(tint, vec3(1.), a * .5) * a, 1.);'} }`,
    }))
    this.object.frustumCulled = false
  }
  set(i: number, x: number, y: number, z: number, power = 1) { this.at.setXYZ(i, x, y, z); this.look.setX(i, power) }
  flush() { this.at.needsUpdate = this.look.needsUpdate = true }
}

/** Snow, dust or embers falling or rising through a box around a point. */
export function flurry(n: number, box: Point, centre: Point, color: string, size: number, fall: Point) {
  const r = random(91), p = new Float32Array(n * 3), g = new THREE.BufferGeometry()
  for (let i = 0; i < n * 3; i++) p[i] = r()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  const time = { value: 0 }, power = { value: 1 }
  const o = new THREE.Points(g, new THREE.ShaderMaterial({
    ...add, blending: THREE.NormalBlending, uniforms: { time, power, tint: { value: new THREE.Color(color) }, size: { value: size }, box: { value: new THREE.Vector3(...box) }, mid: { value: new THREE.Vector3(...centre) }, fall: { value: new THREE.Vector3(...fall) } },
    vertexShader: `uniform float time, size; uniform vec3 box, mid, fall; varying float vA;
      void main(){ vec3 k = fract(position + fall * time / box); vec3 q = mid + (k - .5) * box; q.x += sin(time * .7 + position.y * 40.) * .25; q.z += cos(time * .6 + position.x * 40.) * .25;
        vec3 e = abs(k - .5) * 2.; vA = (1. - smoothstep(.8, 1., max(e.x, max(e.y, e.z)))) * (.45 + .55 * fract(position.x * 71.));
        vec4 p = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * 900. / max(.6, -p.z), 0., 26.); }`,
    fragmentShader: 'uniform vec3 tint; uniform float power; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2., a = smoothstep(1., .1, d) * vA * power; if (a < .01) discard; gl_FragColor = vec4(tint, a); }',
  }))
  o.frustumCulled = false
  return { object: o, time, power }
}

/**
 * A sphere of stars with a slow band of coloured dust, for everything that happens outside the world. `neon` adds a
 * second band across it and bright threads in both; by `day` the sky is light, and stars and dust are drawn onto it.
 */
export function heavens(top = '#0b0922', bottom = '#2c1a55', dust = '#8a62e0', neon = '', day = false) {
  const group = new THREE.Group(), r = random(7), n = 2600, p = new Float32Array(n * 3), s = new Float32Array(n), v = new THREE.Vector3()
  const time = { value: 0 }, dark = { value: 0 }
  for (let i = 0; i < n; i++) { v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(420).toArray(p, i * 3); s[i] = 0.4 + r() ** 5 * 2.6 }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1))
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { top: { value: new THREE.Color(top) }, low: { value: new THREE.Color(bottom) }, dust: { value: new THREE.Color(dust) }, neon: { value: new THREE.Color(neon || dust) }, time, dark },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 top, low, dust, neon; uniform float time, dark; varying vec3 d;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ vec3 e = normalize(d); float c = n(e * 3. + time * .004) * .55 + n(e * 7.) * .3 + n(e * 15.) * .15, band = exp(-pow((e.y * .8 + e.x * .45 + (c - .5) * .7) * 2.2, 2.));
        vec3 k = mix(low, top, smoothstep(-.6, .7, e.y)); ${!neon ? 'k += dust * band * c * c * .5;' : `float g = n(e * 4. + 7.) * .6 + n(e * 11. + 3.) * .4, cross = exp(-pow((e.y * .7 - e.x * .6 + e.z * .25 + (g - .5) * .9) * 2.3, 2.)), thread = pow(1. - abs(c - .5) * 2., 14.) * band, line = pow(1. - abs(g - .5) * 2., 14.) * cross; ${day ? 'k = mix(k, dust, band * smoothstep(.25, .8, c) * .75); k = mix(k, neon, cross * smoothstep(.25, .8, g) * .7); k += (thread + line) * .1;' : 'k += dust * (band * c * c * .62 + thread * .1) + neon * (cross * g * g * .62 + line * .1) * (1. - band * .72);'}`} gl_FragColor = vec4(k * (1. - dark * .8), 1.); 
        #include <colorspace_fragment>
      }`,
  }))
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({
    ...add, ...(day ? { blending: THREE.NormalBlending } : {}), uniforms: { time, dark },
    vertexShader: 'attribute float size; uniform float time; varying float a; void main(){ a = .6 + .4 * sin(time * (.5 + fract(size * 7.)) + size * 90.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 1.5 + size * 3.6; }',
    fragmentShader: `uniform float dark; varying float a; ${glow} void main(){ float k = dots(gl_PointCoord) * a * (1. - dark); if (k < .02) discard; gl_FragColor = ${day ? 'vec4(.86, .56, .16, min(1., k) * .8)' : 'vec4(vec3(1., .95, .88) * k, 1.)'}; }`,
  }))
  dome.renderOrder = -2; stars.renderOrder = -1
  dome.frustumCulled = stars.frustumCulled = false
  group.add(dome, stars)
  return { group, time, /** 0 is a full sky, 1 has no stars left. */ dark }
}

/** A round doorway of turning violet light, facing +z. `open` runs from 0 to 1. */
export function portal(radius: number, inner = '#2a0a52', rim = '#c07bff') {
  const time = { value: 0 }, open = { value: 0 }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.8, radius * 2.8), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { time, open, inner: { value: new THREE.Color(inner) }, rim: { value: new THREE.Color(rim) } },
    vertexShader: 'varying vec2 v; void main(){ v = (uv - .5) * 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, open; uniform vec3 inner, rim; varying vec2 v;
      void main(){ float r = length(v), a = atan(v.y, v.x), R = open * (1. + .035 * sin(a * 5. + time * 3.) + .03 * sin(a * 9. - time * 4.));
        float s = .5 + .5 * sin(a * 3. + log(r + .02) * 7. + time * 2.6), t = .5 + .5 * sin(a * 7. - r * 11. + time * 1.7);
        float edge = exp(-abs(r - R) * 15.), halo = exp(-max(r - R, 0.) * 5.) * .5, in_ = smoothstep(R + .02, R - .04, r);
        vec3 c = mix(inner * .5, rim, pow(s, 3.) * .5 * r + pow(t, 6.) * .18) * in_ + rim * edge * 1.6 + rim * halo * (1. - in_);
        float k = clamp(in_ * .97 + edge + halo * .8, 0., 1.) * smoothstep(0., .1, open) * smoothstep(1.4, 1.1, r); if (k < .004) discard; gl_FragColor = vec4(c, k);
        #include <colorspace_fragment>
      }`,
  }))
  o.renderOrder = 4
  return { object: o, time, open }
}

/** Light falling from above, brightest at its top. */
export function shaft(top: number, bottom: number, high: number, color: string) {
  const power = { value: 0 }, time = { value: 0 }
  const o = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, high, 48, 1, true).translate(0, high / 2, 0), new THREE.ShaderMaterial({
    ...add, side: THREE.DoubleSide, uniforms: { power, time, tint: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 v; varying vec3 n, e; void main(){ v = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float power, time; uniform vec3 tint; varying vec2 v; varying vec3 n, e;
      void main(){ float a = v.x * 6.2832, s = .55 + .45 * sin(a * 5. + time * .3) * sin(a * 11. - time * .2), f = pow(abs(dot(normalize(n), normalize(e))), 1.5);
        gl_FragColor = vec4(tint * power * s * f * smoothstep(0., .25, v.y) * mix(.35, 1., v.y), 1.); }`,
  }))
  o.renderOrder = 3
  return { object: o, power, time }
}

/** A soft round glow that always faces the camera. */
export function halo(color: string, size: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, '#fff'); f.addColorStop(0.18, '#ffffffa0'); f.addColorStop(0.5, '#ffffff30'); f.addColorStop(1, '#fff0')
  g.fillStyle = f; g.fillRect(0, 0, 128, 128)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, ...add }))
  s.scale.setScalar(size); s.renderOrder = 5
  return s
}

/** Lines written in gold light in the air. `drawn` writes them from left to right. */
export function writing(lines: string[], wide: number, color = '#ffd98a') {
  const c = document.createElement('canvas'), row = 104; c.width = 1400; c.height = lines.length * row + 40
  const g = c.getContext('2d')!
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "400 62px 'Mochiy Pop One', 'Arial Rounded MT Bold', sans-serif"
  g.shadowColor = '#fff'; g.fillStyle = '#fff'
  lines.forEach((l, i) => { for (const b of [26, 10, 0]) { g.shadowBlur = b; g.fillText(l, 700, 20 + row * (i + 0.5), 1340) } })
  const drawn = { value: 0 }, power = { value: 1 }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, (wide * c.height) / c.width), new THREE.ShaderMaterial({
    ...add, side: THREE.DoubleSide, uniforms: { map: { value: new THREE.CanvasTexture(c) }, drawn, power, rows: { value: lines.length }, tint: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float drawn, rows, power; uniform vec3 tint; varying vec2 v;
      void main(){ float line = floor((1. - v.y) * rows), at = (line + v.x) / rows, on = smoothstep(at - .0, at + .06, drawn * 1.08), tip = exp(-abs(drawn * 1.08 - at) * 60.) * step(drawn, .999);
        float a = texture2D(map, v).a; gl_FragColor = vec4(mix(tint, vec3(1.), .25 + tip) * a * (on + tip) * power, 1.); }`,
  }))
  o.renderOrder = 6
  return { object: o, drawn, power }
}

/**
 * Lets a place dissolve into light. Returns the amount, from 0 to 1. With `lit`, the place lies in the dark until light
 * spreads through it from `heart`: x is how far it has come, y how far the ring in front of it is, z how bright that ring.
 */
export function dissolve(place: THREE.Object3D, color = '#ffd98a', lit?: THREE.Vector3, heart = new THREE.Vector3()) {
  const gone = { value: 0 }, tint = { value: new THREE.Color(color) }, own = new Map<THREE.Material, THREE.Material>()
  place.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return
    const source = m.material as THREE.Material
    let mine = own.get(source)
    if (!mine) {
      own.set(source, mine = source.clone())
      mine.customProgramCacheKey = () => `story-dissolve${lit ? '-lit' : ''}`
      mine.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { gone, tint, lit: { value: lit }, heart: { value: heart }, ice: { value: source.name === 'crystal' ? 1 : source.name === 'ice' ? 0.7 : source.name === 'rock' ? 0.22 : 0 } })
        s.vertexShader = `varying vec3 vAt;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 here = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nhere = instanceMatrix * here;\n#endif\nvAt = (modelMatrix * here).xyz;')}`
        s.fragmentShader = `varying vec3 vAt; uniform float gone, ice; uniform vec3 tint, lit, heart;
          float hh(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5453); }
          float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
          ${s.fragmentShader
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat left = nn(vAt * 1.7) * .6 + nn(vAt * 6.) * .4 + length(vAt.xz) * .03 - gone * 1.7 + .06; if (gone > 0. && left < 0.) discard;')
            .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (lit ? 'float from = distance(vAt, heart) + nn(vAt * 1.3) * 1.4, on = smoothstep(lit.x, lit.x - 2.6, from), ring = exp(-pow((from - lit.y) * 1.5, 2.)) * lit.z; gl_FragColor.rgb *= mix(vec3(.2, .24, .36), vec3(1.), on); gl_FragColor.rgb += mix(tint, vec3(.55, .8, 1.), ice * .7) * (ring * (.32 + ice) + on * ice * .8 * (.75 + .25 * nn(vAt * 2.3)));\n' : '') + 'if (gone > 0.) gl_FragColor.rgb += tint * smoothstep(.09, 0., left) * 2.2;')}`
      }
    }
    m.material = mine
  })
  return gone
}

const marble = (dark: boolean) => {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = random(dark ? 5 : 3)
  g.fillStyle = dark ? '#2b2350' : '#f6ecdc'; g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = dark ? '#6d5fae50' : '#c9b49a50'; g.lineWidth = 0.5 + r() * 2; g.beginPath()
    let x = r() * 128, y = r() * 128; g.moveTo(x, y)
    for (let k = 0; k < 6; k++) { x += (r() - 0.4) * 46; y += (r() - 0.4) * 46; g.lineTo(x, y) }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** Sixty-four squares that rise out of the dark and close into a board. `built` runs from 0 to 1. */
export function squares(size: number) {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(size * 0.985, size * 0.24, size * 0.985).translate(0, -size * 0.12, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  const sets = [false, true].map((dark) => {
    const i = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ map: marble(dark), roughness: 0.28, metalness: dark ? 0.15 : 0 }), 32)
    i.receiveShadow = i.castShadow = true; i.frustumCulled = false; group.add(i)
    return i
  })
  const w = size * 8 + size * 0.5, gold = new THREE.MeshStandardMaterial({ color: '#e7b04a', roughness: 0.3, metalness: 0.85 }), frame = new THREE.Group()
  for (const [x, z, a, b] of [[0, 1, w, 0.25], [0, -1, w, 0.25], [1, 0, 0.25, w], [-1, 0, 0.25, w]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(a === w ? w : size * 0.25, size * 0.3, b === w ? w : size * 0.25), gold)
    bar.position.set(x * (size * 4.125), -size * 0.12, z * (size * 4.125)); bar.castShadow = bar.receiveShadow = true; frame.add(bar)
  }
  group.add(frame)
  let was = -1
  return {
    group,
    build(built: number) {
      if (built === was) return
      was = built
      const n = [0, 0]
      for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        const x = (f - 3.5) * size, z = (r - 3.5) * size, d = Math.hypot(f - 3.5, r - 3.5) / 5, k = THREE.MathUtils.clamp(built * 2 - d, 0, 1), s = 1 - (1 - k) ** 3, h = (f * 5 + r * 3) % 7
        m.compose(new THREE.Vector3(x * (1 + (1 - s) * 0.7), -(1 - s) * (3 + h) * size, z * (1 + (1 - s) * 0.7)), q.setFromEuler(e.set((1 - s) * (h - 3) * 0.5, (1 - s) * h * 0.4, (1 - s) * (3 - h) * 0.4)), new THREE.Vector3().setScalar(Math.max(0.001, Math.min(1, k * 3))))
        const dark = (f + r) % 2 === 0 ? 1 : 0
        sets[dark].setMatrixAt(n[dark]++, m)
      }
      for (const i of sets) i.instanceMatrix.needsUpdate = true
      frame.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(built, 0.75, 1))); frame.visible = built > 0.75
    },
  }
}

/** One bolt of lightning, from high up to a point, that branches on its way. Shown for a moment at a time. */
export function bolt(to: Point, high: number, color: string, seed: number) {
  const r = random(seed * 977 + 13), group = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color, ...add }), core = new THREE.MeshBasicMaterial({ color: '#ffffff', ...add })
  const strand = (from: THREE.Vector3, end: THREE.Vector3, wide: number, n: number) => {
    const p = [from]
    for (let i = 1; i < n; i++) { const k = i / n, sway = from.distanceTo(end) * 0.09; p.push(from.clone().lerp(end, k).add(new THREE.Vector3((r() - 0.5) * sway, (r() - 0.5) * sway * 0.4, (r() - 0.5) * sway))) }
    p.push(end)
    const path = new THREE.CurvePath<THREE.Vector3>()
    for (let i = 0; i < n; i++) path.add(new THREE.LineCurve3(p[i], p[i + 1]))
    group.add(new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, n * 3, wide * 3.4, 5), light), new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, n * 3, wide, 5), core))
    return p
  }
  const end = new THREE.Vector3(...to), main = strand(new THREE.Vector3(to[0] + (r() - 0.5) * high * 0.5, to[1] + high, to[2] + (r() - 0.5) * high * 0.4), end, 0.05, 16)
  for (const i of [4, 7, 10]) strand(main[i], main[i].clone().add(new THREE.Vector3((r() - 0.5) * high * 0.4, -high * (0.12 + r() * 0.16), (r() - 0.5) * high * 0.3)), 0.022, 7)
  const flare = halo(color, high * 0.5); flare.position.copy(end); group.add(flare)
  group.traverse((o) => { o.frustumCulled = false })
  group.visible = false
  return { object: group, /** `power` 0 hides it. */ show(power: number) { group.visible = power > 0.02; light.opacity = 0.5 * power; core.opacity = power; flare.material.opacity = power } }
}

/** Fire that is thrown up from moving points and stays behind them. `at` says where each source was at a time. */
export class Fire {
  readonly object = new THREE.Group()
  private layers: Sparks[]
  constructor(private n: number, hot: string, deep: string, private at: (source: number, t: number, out: THREE.Vector3) => boolean, private sources: number, size = 0.62) {
    this.layers = [new Sparks(n, deep, size), new Sparks(n, hot, size * 0.5)]
    this.object.add(...this.layers.map((l) => l.object))
  }
  burn(t: number, power = 1) {
    const p = new THREE.Vector3(), life = 1.1
    for (let i = 0; i < this.n; i++) {
      const seed = (i * 0.61803) % 1, age = ((t / life + seed * 7.3) % 1 + 1) % 1, on = this.at(i % this.sources, t - age * life, p) && power > 0, a = seed * 41, wide = 0.14 + 0.5 * age
      const x = p.x + Math.cos(a) * wide * ((i * 0.37) % 1) + 0.1 * Math.sin(t * 5 + a), y = p.y + age * (1 + 2 * ((i * 0.73) % 1)), z = p.z + Math.sin(a) * wide * ((i * 0.37) % 1), k = on ? power * (1 - age) * Math.min(1, age * 9) : 0
      this.layers[0].set(i, x, y, z, k * 0.75); this.layers[1].set(i, x * 1, y - 0.05, z, k * k)
    }
    for (const l of this.layers) l.flush()
  }
}

/** Birds or butterflies that beat their wings. `at` says where each one is, and returns how large it is (0 hides it). */
export class Flock {
  readonly object: THREE.InstancedMesh
  private time = { value: 0 }
  private one = new THREE.Object3D(); private a = new THREE.Vector3(); private b = new THREE.Vector3()
  constructor(private n: number, color: string, private at: (i: number, t: number, out: THREE.Vector3) => number, beat = 11) {
    const g = new THREE.BufferGeometry()
    // A body like a leaf, and two wings of two panels each, seen from both sides.
    const p = [0, 0, 0.5, -0.09, 0, 0, 0.09, 0, 0, 0, 0.02, -0.55, 0.09, 0, 0, -0.09, 0, 0], w = [0, 0, 0, 0, 0, 0]
    for (const s of [-1, 1]) for (const [x, z, k] of [[0.05, 0.22, 0], [0.62, 0.12, 0.6], [0.05, -0.22, 0], [0.62, 0.12, 0.6], [0.6, -0.16, 0.6], [0.05, -0.22, 0], [0.62, 0.12, 0.6], [1.25, -0.2, 1.3], [0.6, -0.16, 0.6]]) { p.push(x * s, 0, z); w.push(k) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('beat', new THREE.Float32BufferAttribute(w, 1))
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => (i * 0.618) % 1), 1))
    this.object = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { time: this.time, tint: { value: new THREE.Color(color) }, speed: { value: beat } },
      vertexShader: `attribute float beat, seed; uniform float time, speed; varying float lit;
        void main(){ vec3 p = position; float f = sin(time * speed * (.85 + .3 * seed) + seed * 40.); p.y += beat * (.12 + .62 * f); p.x *= 1. - .22 * abs(f) * step(.01, beat); lit = .82 + .18 * f * step(.01, beat);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 tint; varying float lit; void main(){ gl_FragColor = vec4(tint * lit, 1.);\n#include <colorspace_fragment>\n}',
    }), n)
    this.object.frustumCulled = false
  }
  fly(t: number) {
    const { one, a, b } = this
    this.time.value = t
    for (let i = 0; i < this.n; i++) {
      const size = this.at(i, t, a)
      this.at(i, t + 0.08, b)
      one.position.copy(a); one.scale.setScalar(Math.max(1e-4, size))
      if (a.distanceToSquared(b) > 1e-7) one.lookAt(b)
      one.updateMatrix(); this.object.setMatrixAt(i, one.matrix)
    }
    this.object.instanceMatrix.needsUpdate = true
  }
}

/** Curtains of northern light. `power` lets them appear. */
export function aurora(wide: number, high: number, low = '#4dffb8', top = '#9a6bff') {
  const time = { value: 0 }, power = { value: 0 }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, high, 90, 1), new THREE.ShaderMaterial({
    ...add, side: THREE.DoubleSide, fog: false, uniforms: { time, power, low: { value: new THREE.Color(low) }, top: { value: new THREE.Color(top) }, wide: { value: wide } },
    vertexShader: 'uniform float time, wide; varying vec2 v; void main(){ v = uv; vec3 p = position; float a = uv.x * 9.; p.z += (sin(a + time * .22) + .5 * sin(a * 2.3 - time * .3)) * wide * .06; p.y += sin(a * .7 + time * .17) * wide * .03; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: `uniform float time, power; uniform vec3 low, top; varying vec2 v;
      void main(){ float x = v.x * 60., r = .5 + .5 * sin(x + sin(v.x * 17. + time * .6) * 3. + time * .8), q = .55 + .45 * sin(x * 2.7 - time * 1.1 + sin(v.x * 9.) * 4.);
        float a = smoothstep(0., .1, v.y) * pow(1. - v.y, 1.6) * (.35 + .65 * r * q) * smoothstep(0., .12, v.x) * smoothstep(1., .88, v.x);
        gl_FragColor = vec4(mix(low, top, smoothstep(.05, .7, v.y)) * a * power, 1.); }`,
  }))
  o.frustumCulled = false; o.renderOrder = -1
  return { object: o, time, power }
}

/**
 * Lines drawn over the whole picture, as anime draws speed: `rush` for streaks that fly past, `burst` for lines
 * that all point to the middle, and `ink` for the one drawn picture of a blow, black on white.
 */
export function speed() {
  const rush = { value: 0 }, burst = { value: 0 }, ink = { value: 0 }, time = { value: 0 }, way = { value: 1 }
  const object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { rush, burst, ink, time, way },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform float rush, burst, ink, time, way; varying vec2 u;
      float hash(float n){ return fract(sin(n * 91.7) * 43758.5); }
      void main(){
        float row = floor((u.y + 1.) * 46.), h = hash(row), x = fract(u.x * (.16 + .1 * h) + way * time * (1.6 + 1.5 * h) + h * 7.), edge = smoothstep(.28, .95, abs(u.y));
        float a = step(.62, h) * smoothstep(0., .5, x) * smoothstep(1., .92, x) * smoothstep(.5, .1, abs(fract((u.y + 1.) * 46.) - .5)) * edge * rush * .75;
        float turn = atan(u.y, u.x) * 28.6, spoke = floor(turn), beat = floor(time * 14.), g = hash(spoke + beat * 3.), d = length(u), thin = smoothstep(.5, .08, abs(fract(turn) - .5));
        float line = step(.5, g) * thin * smoothstep(.42 + .4 * g, 1.25, d);
        a = max(a, line * burst * .8);
        vec3 c = vec3(1., .985, .95);
        float drawn = step(.34, g) * smoothstep(.12 + .3 * hash(spoke + 5.), .5, d) * step(abs(fract(turn) - .5), .2 + .3 * d);
        c = mix(c, vec3(1. - drawn), ink); a = max(a, ink);
        if (a < .01) discard; gl_FragColor = vec4(c, a);
      }`,
  }))
  object.frustumCulled = false; object.renderOrder = 99
  return { object, rush, burst, ink, time, way }
}

/** A ring of light that runs outward from a blow, flat on the ground or upright. */
export function ring(color: string, flat = true) {
  const grown = { value: 0 }, object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    ...add, side: THREE.DoubleSide, uniforms: { grown, tint: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float grown; uniform vec3 tint; varying vec2 u; void main(){ float d = length(u), r = 1. - (1. - grown) * (1. - grown); float k = (smoothstep(r - .22, r, d) * smoothstep(r + .02, r, d) + .35 * smoothstep(r, 0., d) * (1. - grown)) * (1. - grown) * step(d, 1.); gl_FragColor = vec4(tint * k * 1.6, 1.); }',
  }))
  if (flat) object.rotation.x = -Math.PI / 2
  return { object, show(k: number, size: number) { grown.value = k; object.visible = k > 0 && k < 1; object.scale.setScalar(size) } }
}

/** Splinters of the board that are thrown up at one moment, and fall. */
export class Splinters {
  readonly object = new THREE.Group()
  private sets: THREE.InstancedMesh[]
  private one = new THREE.Object3D()
  constructor(private all: { t: number; at: Point; go: Point; size: number; turn: number }[]) {
    const box = new THREE.BoxGeometry(1, 0.28, 0.7), n = Math.ceil(all.length / 2)
    this.sets = ['#efe0c6', '#2d2163'].map((color) => { const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color, roughness: 0.35 }), n); m.frustumCulled = false; return m })
    this.object.add(...this.sets)
  }
  fly(t: number) {
    const { one } = this
    for (const [i, b] of this.all.entries()) {
      const s = t - b.t, y = b.at[1] + b.go[1] * s - 6 * s * s, on = s > 0 && y > -0.3
      one.position.set(b.at[0] + b.go[0] * s, y, b.at[2] + b.go[2] * s); one.rotation.set(b.turn * s, b.turn * 0.7 * s + i, i); one.scale.setScalar(on ? b.size : 1e-4); one.updateMatrix()
      this.sets[i % 2].setMatrixAt(i >> 1, one.matrix)
    }
    for (const m of this.sets) m.instanceMatrix.needsUpdate = true
  }
}
