import * as THREE from 'three'
import { file } from '../files'
import { fetchAhead } from '../keep'
import { breathe } from '../pace'
import type { Point } from './actor'
import { halo, Sparks, squares } from './effects'
import { load, release } from './assets'
import type { Color } from '../game/rules'
import { KINDS } from './dress'
import { weather } from './ground'
import { house, type House } from './houses'
import { DEEP, Isle, LONG } from './isle'
import { wind } from './kit'
import { PASTS } from './pasts'
import { bit } from './progress'
import { SHARED } from './planets'
import type { Scene } from './scenes'
import { isSmall } from '../scene/stage'
import { DAWN, firmament, forgetSkies, picture, pilgrims, planet, SKIES, vapour, type Planet } from './sky'
import { Stage } from './theatre'

/**
 * The story universe: islands that float among the clouds, one for each story, joined by a golden path that
 * climbs from the first to the Crown. Above them hang the two planets of the kings. Whoever chooses a side flies to
 * its planet, and finds the islands of that king there. The camera goes wherever the player likes, always.
 */

const { smoothstep: smooth, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2
/** What stands above the Crown after the stories of a king, and on the button there. */
export const VOW = { w: 'Let’s save them', b: 'Let them not have them' }
export const around = (realm: Color | null): Scene[] => (realm ? PASTS[realm] : SHARED)
/** The files that a universe is made of. */
export const UNIVERSE = (realm: Color | null) => [realm ? 'kings' : 'worlds', 'crystal-cage', 'astral-crown']
/** Its pictures, fetched ahead. */
export const warmSky = (realm: Color | null) => { for (const name of SKIES(realm)) picture(name).catch(() => {}) }
/** The same, but only into the browser's store. */
export const storeSky = (...realms: (Color | null)[]) => fetchAhead(realms.flatMap((r) => SKIES(r).map((n) => file(`story/sky/${n}.webp`))))
/** From one island to the next: to the other side, higher, and further away. On a phone held upright they stand more above each other. */
const spot = (i: number, slim: boolean): Point => slim ? [(i % 2 ? 1.9 : -1.9) + 0.35 * Math.sin(i * 1.9), i * 2.5, i * -4.9] : [(i % 2 ? 4.1 : -4.1) * (1 - i * 0.012) + 0.7 * Math.sin(i * 2.4), i * 1.12 + 0.28 * Math.sin(i * 2.3), i * -4.9]
/** How near and how far the camera may be, and the space that it may fly through. */
const NEAR = 1.1, FAR = 90, SPACE = new THREE.Box3(new THREE.Vector3(-85, -30, -135), new THREE.Vector3(85, 75, 45))
/** How large the small places from the files are, and how the camera looks down at the islands. */
const MINI = 1.72, TILT = 1.36

interface Mood { sun: [string, number]; fill: [string, string, number]; cloud: [string, string, number]; path: string; heart: string; white: [Point, number]; black: [Point, number]; exposure: number }
/** The light of each universe, and where the two planets hang in it. A king's own is close to his islands. */
const MOODS: Record<'all' | Color, Mood> = {
  all: { sun: ['#ffd7a3', 3.5], fill: ['#8f9ae6', '#3a2c5e', 1.7], cloud: ['#ffc796', '#4a4c78', 0.9], path: '#ffc761', heart: '#ffc772', white: [[-43, 22.5, -108], 13], black: [[47, 24, -118], 11.5], exposure: 1.06 },
  w: { sun: ['#ffe6bf', 3.6], fill: ['#dfe6ff', '#a08fa8', 2.1], cloud: ['#fff0d8', '#aab2d6', 0.95], path: '#ffb93c', heart: '#ffd27a', white: [[-34, 15, -60], 14], black: [[66, 26, -118], 5], exposure: 1.05 },
  b: { sun: ['#d9bcff', 3.5], fill: ['#9a86dc', '#3a2650', 2.3], cloud: ['#8a5fd6', '#2b2048', 0.9], path: '#c78bff', heart: '#a05cff', white: [[-70, 28, -118], 5], black: [[35, 16, -60], 14], exposure: 1.1 },
}

/** On a narrow screen the planets hang closer together, so that both are seen at once. */
const SLIM: Record<'all' | Color, Pick<Mood, 'white' | 'black'>> = {
  all: { white: [[-13.5, 35, -108], 9], black: [[14, 41, -118], 8.5] },
  w: { white: [[-13, 27, -66], 9], black: [[17, 40, -118], 4] },
  b: { white: [[-17, 40, -118], 4], black: [[13, 27, -66], 9] },
}

/** The golden path between two islands: a fine bright line in a soft glow, with light that runs along it. */
function stretch(from: THREE.Vector3, to: THREE.Vector3, side: number, tint: string) {
  const d = to.clone().sub(from), across = new THREE.Vector3(d.z, 0, -d.x).normalize(), at = (k: number, out: number, up: number) => from.clone().lerp(to, k).addScaledVector(across, out).add(new THREE.Vector3(0, up, 0))
  const way = new THREE.CatmullRomCurve3([from, at(0.22, side * 0.62, -0.02), at(0.55, side * 0.32, 0.12), at(0.8, side * -0.3, 0.12), to]), uniforms = { tint: { value: new THREE.Color(tint) }, time: { value: 0 }, power: { value: 1 } }
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }
  const line = new THREE.ShaderMaterial({
    ...add, uniforms, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 tint; uniform float time, power; varying vec2 u; void main(){ float q = fract(u.x * 1.5 - time * .22), run = pow(q, 9.) * smoothstep(1., .9, q); gl_FragColor = vec4(mix(tint, vec3(1., .96, .86), .55 + .45 * run) * (.5 + .5 * power + run) * smoothstep(0., .02, u.x) * smoothstep(1., .98, u.x), 1.); }',
  }), glow = new THREE.ShaderMaterial({
    ...add, uniforms, vertexShader: 'varying vec2 u; varying vec3 n, e; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 tint; uniform float time, power; varying vec2 u; varying vec3 n, e; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 3.), q = fract(u.x * 1.5 - time * .22), run = pow(q, 7.) * smoothstep(1., .88, q); gl_FragColor = vec4(tint * f * (.2 + .22 * power + .9 * run * power) * smoothstep(0., .05, u.x) * smoothstep(1., .95, u.x), 1.); }',
  })
  const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.TubeGeometry(way, 72, 0.017, 6), line), new THREE.Mesh(new THREE.TubeGeometry(way, 56, 0.12, 10), glow))
  return { object: o, way, show(t: number, power: number) { uniforms.time.value = t; uniforms.power.value = power } }
}
/** Small fires, all drawn at once. Each spark is born at its fire, rises and goes out. */
function flames(at: THREE.Vector3[]) {
  const n = 26, p = new Float32Array(at.length * n * 3), seed = new Float32Array(at.length * n), time = { value: 0 }
  at.forEach((a, i) => { for (let k = 0; k < n; k++) { a.toArray(p, (i * n + k) * 3); seed[i * n + k] = (k + 0.5) / n + i * 0.137 } })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  const o = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { time },
    vertexShader: `attribute float seed; uniform float time; varying float age, hot; float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
      void main(){ float s = fract(seed), far = step(.82, h(seed * 3.)); age = fract(time * mix(1.1, .32, far) + h(seed * 7.)); hot = 1. - far; float a = h(seed * 5.) * 6.283 + time * .8; vec3 q = position + vec3(cos(a), 0., sin(a)) * (.075 * (1. - age * .7) * h(seed * 9.) + far * age * .3); q.y += age * mix(.34 + .16 * h(seed * 2.), 1.3, far);
        vec4 e = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * e; gl_PointSize = mix(1., 1. - age * .6, hot) * mix(.02, .2, hot) * 900. / max(.6, -e.z); }`,
    fragmentShader: 'varying float age, hot; void main(){ float d = length(gl_PointCoord - .5) * 2., k = pow(max(0., 1. - d), 1.6) * sin(min(1., age * 1.05 + .08) * 3.1416); vec3 c = mix(vec3(1., .78, .32), vec3(1., .2, .03), age); gl_FragColor = vec4(c * k * mix(1.6, .62, hot), 1.); }',
  }))
  o.frustumCulled = false; o.renderOrder = 4
  return { object: o, time }
}
/** The water of a fountain: a pool, smaller ones above it, and what falls from one into the other. */
function water(tiers: { r: number; y: number }[], falls: { r: number; top: number; low: number; out: number }[]) {
  const time = { value: 0 }, o = new THREE.Group(), pool = new THREE.ShaderMaterial({
    uniforms: { time, sun: { value: DAWN } }, vertexShader: 'varying vec3 w; varying vec2 p; void main(){ p = position.xz; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `uniform float time; uniform vec3 sun; varying vec3 w; varying vec2 p; void main(){ float d = length(p); vec2 s = vec2(sin(d * 34. - time * 5.) * .5 + sin(p.x * 21. + time * 1.7) * .4, cos(d * 29. - time * 4.4) * .5 + cos(p.y * 19. - time * 1.4) * .4); vec3 n = normalize(vec3(s.x * .13, 1., s.y * .13)), e = normalize(cameraPosition - w); float f = pow(1. - max(0., dot(n, e)), 3.), g = pow(max(0., dot(reflect(-sun, n), e)), 60.);
      vec3 c = mix(vec3(.05, .2, .34), vec3(.42, .56, .86), f * .8 + .12) + vec3(.1, .22, .3) * smoothstep(.55, 1., sin(p.x * 13. + s.x * 2.) * sin(p.y * 13. + s.y * 2.)) + vec3(1., .85, .6) * g; gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
  }), fall = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time; varying vec2 u; float h(float n){ return fract(sin(n * 91.7) * 43758.5); } void main(){ float c = u.x * 34., i = floor(c), x = abs(fract(c) - .5) * 2., on = step(.3, h(i)), q = fract(u.y * 1.4 + time * (1.3 + .5 * h(i + 4.)) + h(i)); float a = on * smoothstep(.62 + .3 * (1. - u.y), .1, x) * (.34 + .5 * smoothstep(.5, 1., q)) * smoothstep(0., .1, u.y); gl_FragColor = vec4(vec3(.82, .92, 1.), a);
      #include <colorspace_fragment>
    }`,
  })
  for (const { r, y } of tiers) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), pool); m.position.y = y; o.add(m) }
  for (const { r, top, low, out } of falls) { const pts = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return new THREE.Vector2(r + out * Math.sqrt(1 - k), lerp(low, top, k)) }); const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), fall); m.renderOrder = 3; o.add(m) }
  return { object: o, time }
}

let first: { slim: boolean; made: Promise<Universe> } | null = null
const narrow = () => innerWidth < innerHeight * 0.8
/** Builds the first universe while the player is still on their way to it. */
export function beginUniverse() { if (!first) { const made = new Universe(null).build(); made.catch(() => { first = null }); first = { slim: narrow(), made } } }
/** Lets go of it if the player goes elsewhere. */
export const forgetUniverse = () => { if (!first) return; const { made } = first; first = null; if (isSmall()) void made.then((u) => { u.stage.dispose(); release(new Set(), true); forgetSkies() }, () => {}) }
/** The one that was begun ahead, if it is what is asked for. It is given away once. */
export function begun(realm: Color | null) { if (realm || !first) return null; const { slim, made } = first; first = null; return slim === narrow() ? made : null }

export class Universe {
  readonly stage = new Stage()
  readonly scenes: Scene[]
  /** Where the islands are, and after them the Crown. */
  private spots: Point[]; private last: number
  /** The island that the camera is nearest to. */
  near = 0
  /** Which stories have been told, as `progress` keeps it. The path shines as far as the next one. */
  told = 0
  /** Flies for as long as the keys are held: to the right, up, and ahead. */
  walk = new THREE.Vector3(); fast = false; private pace = new THREE.Vector3()
  /** How high the place on each island reaches. */
  private tops: number[] = []
  private hits: THREE.Mesh[] = []
  private houses: (House | undefined)[] = []
  private planets: Record<Color, Planet> | null = null
  /** The island being entered, whose roof lifts. */
  private entered = -1; private lift = 0
  // What the camera turns around, how it stands to it, and where both are heading.
  private at = new THREE.Vector3(); private to = new THREE.Vector3()
  private turn = { yaw: 0, tilt: 1.1, far: 10 }; private goal = { yaw: 0, tilt: 1.1, far: 10 }
  private flight: { from: THREE.Vector3; to: THREE.Vector3; was: { yaw: number; tilt: number; far: number }; t: number; long: number; swing: number } | null = null
  /** While a side is chosen the camera leans to the planet that is being thought about. */
  lean = 0; private leaning = 0
  private slim = narrow()
  private before = 0
  private a = new THREE.Vector3(); private b = new THREE.Vector3()

  constructor(readonly realm: Color | null) {
    this.scenes = around(realm); this.last = this.scenes.length
    this.spots = Array.from({ length: this.last + 1 }, (_, i) => spot(i, this.slim))
    const end = this.spots[this.last]; end[1] += 1.6; end[0] *= 0.3; end[2] -= 2.2
  }
  async build() {
    const s = this.stage, spots = this.spots, mood = { ...MOODS[this.realm ?? 'all'], ...(this.slim ? SLIM[this.realm ?? 'all'] : null) }, day = this.realm === 'w'
    const far = Math.abs(spots[this.last][2]) / 2
    s.stageLook({ exposure: mood.exposure, env: 0.3, sky: mood.fill, sun: [[-30, 34, 30 - far], mood.sun[1], mood.sun[0], 28] })
    s.sun.target.position.set(0, spots[this.last][1] / 2, -far); s.sun.position.set(-24, spots[this.last][1] / 2 + 26, 20 - far); s.sun.shadow.normalBias = 0.05; s.sun.shadow.bias = -0.0008
    const shine = (color: string, size: number, k: number) => { const h = halo(color, size); if (day) h.material.blending = THREE.NormalBlending; h.material.opacity = k; return h }
    warmSky(this.realm)
    const [sky, files, cageFile, crownFile, , ...both] = await Promise.all([firmament(this.realm), load(UNIVERSE(this.realm)[0]), load('crystal-cage'), load('astral-crown'), document.fonts.load("500 24px 'Crimson Pro'").catch(() => {}), planet('w', ...mood.white, (c, z, k) => shine(c, z, k)), planet('b', ...mood.black, (c, z, k) => shine(c, z, k))])
    const minis = files.scene, planets = this.planets = { w: both[0], b: both[1] }
    s.scene.add(sky.group, planets.w.group, planets.b.group)
    for (const side of ['w', 'b'] as const) { const hit = new THREE.Mesh(new THREE.SphereGeometry(planets[side].size * 1.1, 16, 12), new THREE.MeshBasicMaterial({ visible: false })); hit.position.copy(planets[side].at); hit.userData.side = side; s.scene.add(hit); this.hits.push(hit) }
    // The other planet lights the islands from behind.
    const back = new THREE.DirectionalLight(this.realm === 'b' ? '#ff5c8a' : '#8f62ff', day ? 0.25 : 1.15); back.position.set(26, 14, -40 - far); back.target.position.set(0, 4, -far); s.scene.add(back, back.target)

    // The small places from the files are square. Their ground ends where the island does.
    const round = (o: THREE.Object3D, place: THREE.Vector3) => o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return
      const own = m.material = (m.material as THREE.MeshStandardMaterial).clone(); m.castShadow = m.receiveShadow = true
      own.onBeforeCompile = (p) => {
        p.uniforms.place = { value: place }
        p.vertexShader = p.vertexShader.replace('void main() {', 'varying vec3 vPlace;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;')
        p.fragmentShader = p.fragmentShader.replace('void main() {', `varying vec3 vPlace; uniform vec3 place;\nvoid main() {\n vec3 q = vPlace - place; if (length(q.xz / vec2(${(LONG * 0.76).toFixed(3)}, ${(DEEP * 0.76).toFixed(3)})) > 1.) discard;`)
      }
      own.customProgramCacheKey = () => 'story-mini'
      weather(own, 'land', 1.5, 0.8)
    })
    const fires: THREE.Vector3[] = [], bodies: THREE.Object3D[] = []
    const gates = (i: number) => [i - 1, i + 1].filter((k) => k >= 0 && k <= this.last).map((k) => Math.atan2((spots[k][2] - spots[i][2]) / DEEP, (spots[k][0] - spots[i][0]) / LONG))
    const hold = (i: number, body: THREE.Object3D, size: number) => {
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(LONG, LONG * 0.5, 2.4, 20).scale(1, 1, DEEP / LONG).translate(0, 0.1, 0), new THREE.MeshBasicMaterial({ visible: false })); hit.scale.setScalar(size); hit.userData.world = i; body.add(hit); this.hits.push(hit); bodies.push(body); s.scene.add(body)
      body.position.set(...spots[i]); body.scale.setScalar(size)
      s.on((t) => { body.position.y = spots[i][1] + Math.sin(t * 0.42 + i * 1.7) * 0.06; body.rotation.set(0.008 * Math.sin(t * 0.31 + i), 0, 0.009 * Math.sin(t * 0.37 + i * 2)) })
    }
    for (const [i, scene] of this.scenes.entries()) {
      const kind = KINDS[scene.id], isle = await new Isle(kind, i * 3.7 + 1, gates(i)).build(), body = isle.group, mini = kind.mini ? minis.getObjectByName(scene.id) : undefined, top = new THREE.Group(); top.position.y = 0.015
      if (mini) { const m = mini.clone(), k = MINI * kind.mini!; m.scale.multiplyScalar(k); m.position.multiplyScalar(k); m.updateMatrix(); const box = new THREE.Group().add(m); round(m, body.position); top.add(box); this.houses[i] = this.cover(scene.id, top) }
      else if (scene.id === 'terms' || scene.id === 'w5' || scene.id === 'b5') { const floor = squares(0.35), cage = cageFile.scene.clone(); floor.build(1); cage.scale.setScalar(0.62); floor.group.position.set(0, 0.07, -0.08); cage.position.set(0, 0.07, -0.08); cage.traverse((o) => { o.castShadow = true }); top.add(floor.group, cage) }
      for (const x of isle.things) { const o = crownFile.scene.clone(), h = shine(mood.heart, 1.7, 0.5); o.scale.setScalar(x.size); h.position.set(...x.at); top.add(o, h); s.on((t) => { o.position.set(x.at[0], x.at[1] + 0.04 * Math.sin(t * 0.9), x.at[2]); o.rotation.y = t * 0.3 }) }
      if (scene.id === 'family') {
        const w = water([{ r: 1.0, y: 0.215 }, { r: 0.56, y: 0.825 }, { r: 0.355, y: 1.243 }], [{ r: 0.6, top: 0.84, low: 0.21, out: 0.09 }, { r: 0.385, top: 1.25, low: 0.83, out: 0.06 }, { r: 0.225, top: 1.555, low: 1.25, out: 0.05 }])
        w.object.position.set(-0.25, 0, -0.1); body.add(w.object); s.on((t) => { w.time.value = t })
      }
      await breathe(); body.add(top); hold(i, body, 1)
      body.updateMatrixWorld(true); for (const f of isle.fires) fires.push(new THREE.Vector3(...f).add(body.position))
      this.tops[i] = clamp(new THREE.Box3().setFromObject(body).max.y - spots[i][1] + 0.22, 1, 3)
    }
    // The Crown, where the path ends.
    const end = new THREE.Vector3(...spots[this.last]), rock = (await new Isle(this.realm === 'b' ? KINDS.dusk : KINDS.heart, 41, gates(this.last)).build()).group, crown = crownFile.scene.clone(), aura = shine(mood.heart, 9, 0.55)
    crown.scale.setScalar(1.45); rock.add(crown); hold(this.last, rock, 0.72); s.scene.add(aura); s.lamp(mood.heart, 14, [end.x, end.y + 2.4, end.z + 2.6], 12)
    s.on((t) => { crown.position.y = 1.0 + 0.07 * Math.sin(t * 0.7); crown.rotation.y = t * 0.16; this.behind(aura, this.a.copy(end).setY(end.y + 0.7), 3); aura.material.opacity = 0.42 + 0.06 * Math.sin(t) })
    if (fires.length) { const f = flames(fires); s.scene.add(f.object); s.on((t) => { f.time.value = t }); s.lamp('#ff8436', 5, fires.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / fires.length).setY(fires[0].y + 0.9).toArray(), 5) }

    await breathe()
    // The golden path, from the edge of each island to the edge of the next.
    const edge = (i: number, x: number, z: number) => { const a = Math.atan2(z / DEEP, x / LONG), k = i === this.last ? 0.72 : 1; return new THREE.Vector3(spots[i][0] + Math.cos(a) * LONG * k, spots[i][1] + 0.07, spots[i][2] + Math.sin(a) * DEEP * k) }
    const rays = Array.from({ length: this.last }, (_, i) => {
      const [x, , z] = spots[i], [u, , w] = spots[i + 1], r = stretch(edge(i, u - x, w - z), edge(i + 1, x - u, z - w), i % 2 ? 1 : -1, mood.path); s.scene.add(r.object)
      for (const k of [0, 1]) { const m = shine(mood.path, 0.75, 0.9), c = halo('#ffffff', 0.22); m.position.copy(r.way.getPoint(k)); c.position.copy(m.position); s.scene.add(m, c) }
      return r
    })
    await breathe()
    const n = 34, dust = new Sparks(n * rays.length, day ? '#e8a02a' : mood.path, 0.034, day), p = new THREE.Vector3(); s.scene.add(dust.object)
    s.on((t) => {
      for (const [i, r] of rays.entries()) {
        const on = this.told & bit(this.realm, i) ? 1 : 0.4; r.show(t + i * 0.4, on)
        for (let k = 0; k < n; k++) { const u = (k * 0.618 + t * 0.045 * (1 + (k % 3) * 0.4)) % 1, a = k * 2.4 + t * 0.5, d = 0.04 + 0.2 * ((k * 0.37) % 1) ** 2; r.way.getPoint(u, p); dust.set(i * n + k, p.x, p.y + Math.sin(a) * d, p.z + Math.cos(a) * d, (0.35 + 0.65 * on) * Math.sin(u * Math.PI) * (0.3 + 0.7 * Math.abs(Math.sin(t * 1.3 + k)))) }
      }
      dust.flush()
    })
    const souls = pilgrims(spots.map((q) => new THREE.Vector3(...q)), [planets.w.at, planets.b.at], ['#ffd27a', '#a86bff']); s.scene.add(souls.object)

    // Clouds in the air: below the islands, between them, and further out on both sides.
    const puffs: { at: Point; size: number }[] = [], r = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v) }
    for (let i = 0; i < 40; i++) {
      const u = r(i, 1) * (this.last + 2) - 1, side = i % 2 ? 1 : -1, wide = i < 14 ? 1 + r(i, 2) * 5 : 9 + r(i, 2) * 20, q = Math.max(0, Math.min(this.last, u))
      puffs.push({ at: [side * wide, q * 1.12 - (i < 14 ? 3.4 + r(i, 3) * 2.2 : 5 + r(i, 3) * 9), u * -4.7 - 2 + (r(i, 4) - 0.5) * 5], size: (i < 14 ? 2.6 : 5.5) + r(i, 5) * (i < 14 ? 2.6 : 6) })
    }
    const air = await vapour(puffs, ...mood.cloud); s.scene.add(air.object)
    let shadow = -9
    s.on((t) => {
      sky.time.value = souls.time.value = wind.value = t; planets.w.turn(t); planets.b.turn(t); air.fly(t, s.camera)
      // The islands move slowly, so their shadows are drawn anew only a few times a second.
      if (Math.abs(t - shadow) > 0.3) { shadow = t; s.sun.shadow.needsUpdate = true }
    })
    s.sun.shadow.autoUpdate = false
    s.fly = (camera, t, aspect) => this.look(camera, t, aspect)
    return this
  }

  /** Puts walls and a roof around a story that is told indoors. */
  private cover(id: string, top: THREE.Group): House | undefined {
    const at = new THREE.Box3().setFromObject(top), size = at.getSize(new THREE.Vector3()), mid = at.getCenter(new THREE.Vector3())
    if (id !== 'lost' && id !== 'w4') return
    const made = id === 'lost' ? house(size.x, size.z, size.y, { wall: '#e6d8c2', trim: '#efe6d4', roof: '#2c3a66', ridge: '#4a5c8e', glow: '#ffd68c', towers: true, mansard: true }) : house(size.x, size.z, size.y, { wall: '#dfd0b4', trim: '#eee4d0', roof: '#2d4066', ridge: '#4e678f', glow: '#ffd68c', dome: true })
    made.group.position.set(mid.x, 0, mid.z); made.open(0); top.add(made.group)
    top.scale.setScalar(id === 'lost' ? 0.8 : 0.78); top.position.z -= 0.16
    return made
  }

  /** Keeps a glow behind what it belongs to, wherever the camera is, so that it never cuts through it. */
  private behind(glow: THREE.Object3D, p: THREE.Vector3, far: number) { glow.position.copy(p).sub(this.stage.camera.position).setLength(p.distanceTo(this.stage.camera.position) + far).add(this.stage.camera.position) }

  /** What the camera looks at when it is at an island: a little way along the path, so that the next ones are in sight. */
  private aim(stop: number, out = new THREE.Vector3()) {
    out.set(...this.spots[stop])
    if (stop < this.last) out.lerp(this.b.set(...this.spots[stop + 1]), this.slim ? 0.25 : 0.5).setY(out.y + 1.9); else out.y += 1.1
    return out
  }
  private home = 12.4
  private side(stop: number) { return clamp(this.spots[stop][0] * -0.035, -0.16, 0.16) }
  /** Stands at an island at once. */
  stand(stop: number) {
    this.aim(stop, this.at); this.to.copy(this.at); this.near = stop; this.flight = null; this.entered = -1; this.lift = this.lean = this.leaning = 0
    this.goal = { yaw: this.side(stop), tilt: TILT, far: this.home }; this.turn = { yaw: this.goal.yaw + 0.3, tilt: TILT - 0.16, far: this.goal.far * 1.45 }
  }
  /** Takes the camera along to another place and another way of looking at it, the shorter way round. */
  private sail(to: THREE.Vector3, yaw: number, tilt: number, far: number, long: number, swing = 2.6) {
    const { turn } = this
    this.goal = { yaw: turn.yaw + (THREE.MathUtils.euclideanModulo(yaw - turn.yaw + Math.PI, TAU) - Math.PI), tilt, far }
    this.flight = { from: this.at.clone(), to: to.clone(), was: { ...turn }, t: 0, long, swing }; this.to.copy(to)
  }
  /** Flies along to an island from wherever the camera is. */
  go(stop: number) { const to = this.aim(stop); this.lean = 0; this.sail(to, this.side(stop), TILT, this.home, clamp(1.1 + this.at.distanceTo(to) * 0.05, 1.2, 3.2)); this.near = stop }
  /** Rises above the Crown to where both planets hang before the camera, for the choice between them. */
  overlook(at = false) {
    const end = this.spots[this.last], to = new THREE.Vector3(0, end[1] + (this.slim ? 5 : 3.6), end[2] - 4)
    this.near = this.last; this.lean = this.leaning = 0; this.entered = -1
    if (at) { this.at.copy(to); this.turn = { yaw: 0.2, tilt: 1.4, far: 30 } }
    this.sail(to, 0, 1.5, this.slim ? 24 : 20, at ? 2 : 3.2, 3)
  }
  /** Flies close to a planet and looks at it, coming from this side of it. */
  approach(side: Color) { const { at, size } = this.planets![side]; this.sail(at, side === 'w' ? 0.35 : -0.35, 1.45, size * (this.slim ? 4.4 : 3.1), 3.4, 0) }
  /** Flies down into a planet, to the islands of its king. */
  depart(side: Color) { const { at, size } = this.planets![side]; this.lean = 0; this.sail(at, side === 'w' ? 0.3 : -0.3, 1.5, size * 1.25, 3.6, 0) }
  /** Rushes down to the island, as its story opens. */
  plunge() { this.entered = this.near; this.to.set(...this.spots[this.near]); this.to.y += 0.4; this.goal.far = 3 }
  private look(camera: THREE.PerspectiveCamera, t: number, aspect: number) {
    const dt = clamp(t - this.before, 0, 0.1), { turn, goal } = this
    this.before = t
    this.pace.lerp(this.walk, 1 - Math.exp(-dt * 7))
    if (this.pace.lengthSq() > 1e-4) { const v = (this.fast ? 24 : 8) * dt; this.travel(this.pace.x * v, 0, this.pace.z * v, this.pace.y * v) }
    this.lift = clamp(this.lift + (this.entered < 0 ? -dt : dt) * 1.4, 0, 1)
    this.houses.forEach((h, i) => h?.open(i === this.entered ? smooth(this.lift, 0, 1) : 0))
    const f = this.flight
    if (f) {
      f.t += dt
      const u = clamp(f.t / f.long, 0, 1), k = u * u * u * (u * (u * 6 - 15) + 10)
      this.at.lerpVectors(f.from, f.to, k); turn.yaw = lerp(f.was.yaw, goal.yaw, k); turn.tilt = lerp(f.was.tilt, goal.tilt, k); turn.far = lerp(f.was.far, goal.far, k) + Math.sin(k * Math.PI) * f.swing
      if (f.t >= f.long) this.flight = null
    } else {
      const soft = 1 - Math.exp(-dt * 9)
      this.at.lerp(this.to, soft)
      turn.yaw += (goal.yaw - turn.yaw) * soft; turn.tilt += (goal.tilt - turn.tilt) * soft; turn.far += (goal.far - turn.far) * soft
    }
    this.leaning += (this.lean - this.leaning) * (1 - Math.exp(-dt * 2.4))
    const tall = clamp(1.5 / aspect, 1, 1.9), at = camera.position
    this.a.setFromSphericalCoords(turn.far * tall, clamp(turn.tilt + Math.sin(t * 0.31) * 0.008, 0.03, 3.11), turn.yaw + Math.sin(t * 0.22) * 0.012)
    at.copy(this.at).add(this.a)
    // Over the land the camera stays a little above it, and nowhere goes through rock.
    for (const [x, y, z] of this.spots) {
      const u = (at.x - x) / LONG, w = (at.z - z) / DEEP, d = Math.hypot(u, w), h = at.y - y
      if (d > 1.06 || h > 0.32 || h < -2.1) continue
      if (h > -0.5) at.y = y + 0.32; else { const k = 1.06 / Math.max(d, 0.01); at.x = x + u * k * LONG; at.z = z + w * k * DEEP }
    }
    for (const { at: p, size } of Object.values(this.planets!)) { const d = at.distanceTo(p), least = size * 1.13; if (d < least) at.sub(p).setLength(least).add(p) }
    camera.lookAt(this.b.copy(this.at).setY(this.at.y + 0.25 * Math.min(1, turn.far / 9)))
    if (Math.abs(this.leaning) > 1e-3) camera.rotateY(this.leaning * -0.1)
    camera.fov = aspect < 1 ? 56 : 46
  }
  /** Turns, moves or zooms. The camera belongs to the player at every moment, even on its way somewhere. */
  steer(how: 'turn' | 'move' | 'zoom', x: number, y: number) {
    const g = this.goal; this.take()
    if (how === 'turn') { g.yaw -= x * 3.4; g.tilt = clamp(g.tilt - y * 2.8, 0.04, 3.1) }
    else if (how === 'zoom') { const want = g.far * Math.exp(x); if (want < NEAR) this.travel(0, 0, NEAR - want + 0.3); g.far = clamp(want, NEAR, FAR) }
    else this.travel(-x * g.far, y * g.far, 0)
  }
  /** Ends a flight where it is. */
  private take() { if (this.flight) { this.flight = null; this.to.copy(this.at); this.goal = { ...this.turn } } }
  /** Goes to the right, upward as the camera sees it, ahead, and straight up, through the whole universe. */
  private travel(right: number, up: number, ahead: number, rise = 0) {
    this.take()
    const { yaw, tilt } = this.goal, c = Math.cos(yaw), k = Math.sin(yaw), high = Math.cos(tilt), wide = Math.sin(tilt), to = this.to
    to.x += right * c - ahead * k * wide - up * k * high; to.y += up * wide - ahead * high + rise; to.z += -right * k - ahead * c * wide - up * c * high
    SPACE.clampPoint(to, to)
    let best = Infinity
    for (const i of this.spots.keys()) { const d = to.distanceTo(this.aim(i, this.a)); if (d < best) { best = d; this.near = i } }
  }
  /** Which island is under a point of the screen, from -1 to 1 on both axes. */
  pick(x: number, y: number) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x, y), this.stage.camera)
    return (r.intersectObjects(this.hits, false)[0]?.object.userData as { world?: number; side?: Color } | undefined) ?? null
  }
  /** Where the name above an island stands on the screen, from 0 to 1, and how clearly it is seen. */
  label(i: number, out: { x: number; y: number; k: number }) {
    const c = this.stage.camera, p = this.a.set(...this.spots[i]), d = p.distanceTo(c.position)
    p.y += i === this.last ? 1.75 : this.tops[i]; p.project(c)
    out.x = (p.x + 1) / 2; out.y = (1 - p.y) / 2; out.k = p.z > 1 ? 0 : clamp(1.35 - d / 34, 0, 1)
    return out
  }
}
