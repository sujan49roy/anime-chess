import * as THREE from 'three'
import { FIGURES } from '../characters'
import { FIRE, front, glowing, quads, rnd, ROADS, war } from './rage'
import { isSmall, live } from './stage'

/** The powers that cross the sky: fire, burning stones and arrows that fly in high arcs, and lightning. */

/**
 * What every flying thing is drawn with. It leaves one place, bursts at another and is gone. A standing one
 * does so over and over by itself; one that was thrown does it once, from the moment it left the hand.
 */
const FLIGHT = (thrown: boolean) => glowing({}, /* glsl */ `attribute vec3 a, b; attribute vec4 fly; attribute vec2 kind; uniform float clock; varying vec2 at; varying vec4 look; varying float near;
      vec3 path(float t){ return mix(a, b, t) + vec3(0., fly.z * 4. * t * (1. - t), 0.); }
      void main(){
        near = 1.; float k = ${thrown ? '(clock - fly.x) * fly.y * .55' : 'fract(clock * fly.y + fly.x)'}, t = k / .55, burst = (k - .55) / .13; at = position.xy * 2.; look = vec4(kind.x, burst, kind.y, fract(fly.x * 7.31));
        if (k > .68 || k < .002) { gl_Position = vec4(2., 2., 2., 1.); return; }
        if (burst > 0.) { vec4 c = viewMatrix * vec4(b, 1.); near = smoothstep(8., 26., -c.z); c.xy += position.xy * fly.w * (kind.y > .5 && kind.y < 1.5 ? 5. : 9.) * (.35 + .65 * sqrt(burst)); c.z += 1.; gl_Position = projectionMatrix * c; return; }
        // The quad reaches from the head back along the way it came, and turns its face to the viewer.
        vec3 p = path(t), q = path(max(0., t - (kind.y > .5 && kind.y < 1.5 ? .05 : .11))), dir = p - q; near = smoothstep(6., 20., distance(p, cameraPosition)); float span = max(length(dir), .01); dir /= span;
        vec3 side = normalize(cross(dir, cameraPosition - p) + vec3(0., 1e-4, 0.)); at = vec2(position.x * 2., position.y + .5);
        vec3 w = mix(q, p + dir * fly.w, at.y) + side * position.x * 2. * fly.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    FIRE + /* glsl */ `varying vec2 at; varying vec4 look; varying float near; uniform float clock, rage; void main(){
      float s = step(0., look.x), a, k; if (look.z > 1.5) s = mix(s, .55, .8);
      if (look.y > 0.) {
        float r = length(at), ring = exp(-pow((r - .35 - .5 * look.y) / .07, 2.)), n = fire(at * 4. + look.w * 9.); a = (ring * .9 + smoothstep(.75, .1, r + (n - .5) * .5) * .8) * (1. - look.y); k = 1. - look.y * .8 - r * .4;
        s = look.z < .5 ? 1. - s : s; // what flares is the shield it struck
      } else if (look.z > .5 && look.z < 1.5) { a = smoothstep(1., .0, abs(at.x) / (.15 + .5 * smoothstep(.8, .95, at.y) * smoothstep(1., .95, at.y) * 2.)) * at.y; k = .35 + at.y * .6; }
      else {
        float y = at.y, n = fire(vec2(at.x * 2.4, y * 5. - clock * 7. + look.w * 20.)), wide = mix(.08, .62, y * y) , lick = fire(vec2(at.x * 5. + look.w * 31., y * 9. - clock * 9.)), head = length(vec2(at.x * 1.15, (y - .83) * 5.)) + (lick - .5) * .5;
        float tail = smoothstep(1., .25, abs(at.x) / wide + (n - .5) * 1.3 * (1.3 - y)) * smoothstep(0., .5, y) * smoothstep(.93, .80, y), ball = smoothstep(.85, .30, head), glow = smoothstep(1., .0, length(vec2(at.x, (y - .83) * 3.4))); a = max(max(tail * .9, ball), glow * glow * .5); k = max(smoothstep(.70, .12, head) * 1.15, tail * (.15 + y * .5));
      }
      a *= rage * rage * near; if // none ever fills the view
         (a < .01) discard; gl_FragColor = vec4(flame(clamp(k, 0., 1.), s), clamp(a, 0., 1.)); }`)

/** Volleys over the road and stones falling out of the sky, which never stop. */
export function missiles() {
  const small = isSmall(), list: number[][] = []
  const add = (a: number[], b: number[], seed: number, rate: number, arc: number, size: number, side: number, kind: number) => list.push([...a, ...b, seed, rate, arc, size, side, kind])
  for (let i = 0; i < (small ? 12 : 26); i++) {
    // White's archers shoot in volleys; Black answers with a few heavy, burning bolts.
    const [x, y] = ROADS[Math.floor(rnd(i, 15) * ROADS.length)], s = i % 4 ? 1 : -1, wave = Math.floor(i / 13), z = front(x)
    add([x + (rnd(i, 1) - 0.5) * 26, y + 12, z + s * (34 + rnd(i, 2) * 40)], [x + (rnd(i, 3) - 0.5) * 26, y + 3, z - s * (10 + rnd(i, 4) * 32)], wave * 0.27 + rnd(i, 5) * 0.07, s > 0 ? 0.16 : 0.09 + rnd(i, 7) * 0.05, (s > 0 ? 20 : 9) + rnd(i, 6) * 13, s > 0 ? 0.42 : 1.1, s, s > 0 ? 1 : 0)
  }
  for (let i = 0; i < 7; i++) {
    const s = i % 5 ? -1 : 1, a = rnd(i, 1) * 2.4 - 1.2, d = 120 + rnd(i, 2) * 110, x = Math.sin(a) * d, z = Math.cos(a) * d * s
    add([x + 70, 130 + rnd(i, 3) * 40, z], [x - 30, -95, z - s * 26], rnd(i, 4), 0.05 + rnd(i, 5) * 0.03, 0, 2.5 + rnd(i, 6) ** 2 * 8, s, 2)
  }
  list.sort((a, b) => rnd(a[6], 1) - rnd(b[6], 1))
  const m = new THREE.Mesh(quads(list.length, { a: [3, (i) => list[i].slice(0, 3)], b: [3, (i) => list[i].slice(3, 6)], fly: [4, (i) => list[i].slice(6, 10)], kind: [2, (i) => list[i].slice(10)] }), FLIGHT(false))
  m.frustumCulled = false
  m.renderOrder = 4
  m.userData.count = list.length
  return m
}

const SLOTS = 10, STRANDS = 4, POINTS = 15
/** Lightning thrown from one side at the other. Each bolt is thin and brief, and only a few strike in any second. */
export function storm() {
  const total = SLOTS * STRANDS * POINTS * 2, g = new THREE.BufferGeometry(), index: number[] = []
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); g.setAttribute('look', new THREE.BufferAttribute(new Float32Array(total * 4), 4))
  for (let s = 0; s < SLOTS * STRANDS; s++) for (let i = 0; i < POINTS - 1; i++) { const o = (s * POINTS + i) * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  g.setIndex(index)
  const m = new THREE.Mesh(g, glowing({}, 'attribute vec4 look; varying vec4 v; void main(){ v = look; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    `varying vec4 v; uniform float clock, rage; void main(){ float age = (clock - v.z) / .5; if (age > 1. || age < 0.) discard;
      float d = abs(v.x), core = smoothstep(.20, .05, d), glow = pow(1. - d, 2.2) * .6, fade = (1. - age) * (.72 + .28 * sin(age * 34.)) * (1. - .7 * v.y);
      vec3 hue = mix(vec3(.60, .24, 1.), vec3(1., .66, .16), v.w); gl_FragColor = vec4(mix(hue, vec3(1., .97, 1.), core * fade), (core + glow) * fade * (.35 + .65 * rage)); }`))
  m.frustumCulled = false
  m.renderOrder = 4
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), chain: THREE.Vector3[] = Array.from({ length: POINTS }, () => new THREE.Vector3())
  let slot = 0
  const strand = (n: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, gold: number, eye: THREE.Vector3, arc = 0) => {
    const P = g.attributes.position.array as Float32Array, L = g.attributes.look.array as Float32Array, long = from.distanceTo(to)
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1), loose = Math.sin(t * Math.PI) ** 0.5 * long * 0.075
      chain[i].lerpVectors(from, to, t).add(q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(loose * 2))
      chain[i].y += Math.sin(t * Math.PI) * arc
    }
    for (let i = 0; i < POINTS; i++) {
      const o = ((slot * STRANDS + n) * POINTS + i) * 2, t = i / (POINTS - 1), w = wide * (n ? 1 - t * 0.9 : 1)
      way.subVectors(chain[Math.min(POINTS - 1, i + 1)], chain[Math.max(0, i - 1)]); side.crossVectors(way, p.subVectors(eye, chain[i])).normalize().multiplyScalar(w)
      P.set([chain[i].x - side.x, chain[i].y - side.y, chain[i].z - side.z, chain[i].x + side.x, chain[i].y + side.y, chain[i].z + side.z], o * 3)
      L.set([-1, n ? t : 0, war.clock.value, gold, 1, n ? t : 0, war.clock.value, gold], o * 4)
    }
  }
  /** One bolt from `from` to `to`, bent upwards by `arc` on its way, with a few forks. */
  const bolt = (from: THREE.Vector3, to: THREE.Vector3, gold: number, eye: THREE.Vector3, arc = 0, loud = 0.35 + Math.random() * 0.4) => {
    const wide = Math.min(0.8 + from.distanceTo(to) * 0.007, 0.35 + Math.min(eye.distanceTo(from), eye.distanceTo(to), eye.distanceTo(p.lerpVectors(from, to, 0.5))) * 0.011)
    strand(0, from, to, wide, gold, eye, arc)
    const joints = chain.map((c) => c.clone())
    for (let n = 1; n < STRANDS; n++) { const start = joints[2 + n * 3], out = to.clone().sub(from).multiplyScalar(0.22 + Math.random() * 0.12); out.add(q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(out.length() * 1.5)); strand(n, start, out.add(start), wide * 0.6, gold, eye) }
    g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true
    slot = (slot + 1) % SLOTS
    p.lerpVectors(from, to, 0.5).y += arc
    if (loud) { live.thunder(p, loud); live.sky('zap', p, 0.8) }
  }
  /** One that strikes by itself, over the road or out in the storm. */
  const strike = (eye: THREE.Vector3) => {
    const gold = Math.random() < 0.42 ? 1 : 0, [x, y] = ROADS[Math.floor(Math.random() * ROADS.length)]
    if (Math.random() < 0.35) { b.set(x + (Math.random() - 0.5) * 20, y + 1, (gold ? -1 : 1) * (6 + Math.random() * 40)); a.set(b.x + (Math.random() - 0.5) * 40, b.y + 70, b.z + (gold ? 1 : -1) * 24) }
    else { const at = (gold ? 1 : -1) * (0.3 + Math.random() * 1.4), d = 105 + Math.random() * 70; a.set(Math.sin(at) * d, 70, Math.cos(at) * d * (gold ? 1 : -1)); b.set(a.x + (Math.random() - 0.5) * 50, -45, a.z + (Math.random() - 0.5) * 30) }
    bolt(a, b, gold, eye)
  }
  return { mesh: m, strike, bolt }
}

const THROWN = 56
/** The powers of the courts. Each figure throws its own as its blow lands, high over the arena at somebody of the other side. */
export function volleys({ bolt }: ReturnType<typeof storm>) {
  const m = new THREE.Mesh(quads(THROWN, { a: [3, () => [0, 0, 0]], b: [3, () => [0, 0, 0]], fly: [4, () => [-99, 1, 0, 1]], kind: [2, () => [1, 0]] }), FLIGHT(true)), at = (k: string) => m.geometry.attributes[k] as THREE.InstancedBufferAttribute
  for (const k of ['a', 'b', 'fly', 'kind']) at(k).setUsage(THREE.DynamicDrawUsage)
  m.frustumCulled = false
  m.renderOrder = 4
  const from = new THREE.Vector3(), to = new THREE.Vector3(), eye = new THREE.Vector3(), foes = FIGURES.map((f) => FIGURES.map((_, i) => i).filter((i) => FIGURES[i].kind[0] !== f.kind[0]))
  let slot = 0, due: { at: number; run: () => void }[] = []
  const wait = (seconds: number, run: () => void) => due.push({ at: war.clock.value + seconds, run })
  const hand = (i: number) => from.copy(war.spots[i]).setY(war.spots[i].y + FIGURES[i].size * 0.85), heart = (j: number) => to.copy(war.spots[j]).setY(war.spots[j].y + FIGURES[j].size * 0.55)
  /** How high the way must bend: whatever crosses near the board passes far above it. */
  const over = () => { const k = Math.abs(from.z) / (Math.abs(from.z) + Math.abs(to.z) || 1), x = from.x + (to.x - from.x) * k, y = from.y + (to.y - from.y) * k; return Math.max(12, Math.abs(x) < 36 ? 46 - y : 16) }
  const send = (i: number, j: number, kind: number, size: number, high: number, wide: number) => {
    hand(i); heart(j)
    const time = THREE.MathUtils.clamp(from.distanceTo(to) / 52, 1.5, 3.4), arc = over() * high, spread = () => (Math.random() - 0.5) * wide
    at('a').setXYZ(slot, from.x + spread() * 0.4, from.y + spread() * 0.4, from.z + spread() * 0.4); at('b').setXYZ(slot, to.x + spread(), to.y + spread() * 0.6, to.z + spread())
    at('fly').setXYZW(slot, war.clock.value, 1 / time, arc, size); at('kind').setXY(slot, FIGURES[i].kind[0] === 'w' ? 1 : -1, kind)
    for (const k of ['a', 'b', 'fly', 'kind']) at(k).needsUpdate = true
    slot = (slot + 1) % THROWN
    return time
  }
  const hit = (j: number, sound: string, gain: number) => { war.struck[j] = war.clock.value; live.sky(sound, heart(j), gain) }
  war.cast = (i) => {
    const f = FIGURES[i], few = live.level > 1 || war.rage.value < 0.4, all = foes[i], j = all[Math.floor(Math.random() * all.length)], gold = f.kind[0] === 'w' ? 1 : 0
    if (f.role === 'reign' || f.role === 'guard') {
      // A king throws a string of fireballs; a tower one great burning stone.
      const n = f.role === 'guard' ? 1 : few ? 2 : 4
      for (let k = 0; k < n; k++) wait(k * 0.26, () => { const time = send(i, j, 0, n === 1 ? 5.2 : 3.4 - k * 0.35, 0.95 + k * 0.10, k ? 9 : 2); if (!k) wait(time, () => hit(j, 'blast', n === 1 ? 1 : 0.8)) })
      live.sky('comet', hand(i), 0.8)
    } else if (f.role === 'cast') {
      // A queen's lightning leaps the whole sky, and leaps again.
      for (const [k, late] of (few ? [0] : [0, 0.16, 0.42]).entries()) wait(late, () => { hand(i); heart(j); bolt(from, to, gold, eye, over() * (0.75 + k * 0.15), k ? 0 : 0.7); if (!k) war.struck[j] = war.clock.value })
    } else if (f.role === 'bless') {
      // A bishop's prayer rises as a few sparks, and calls the bolt down on the foe from above.
      let time = 0
      for (let k = 0; k < (few ? 1 : 3); k++) time = send(i, j, 0, 1.7, 1 + k * 0.22, 7)
      wait(time, () => { heart(j); from.copy(to).add(new THREE.Vector3((Math.random() - 0.5) * 34, 72, (Math.random() - 0.5) * 34)); bolt(from, to, gold, eye, 0, 0.8); hit(j, 'zap', 0.6) })
    } else {
      // Those on foot and on horseback loose a flight of arrows.
      const n = few ? 4 : 9
      for (let k = 0; k < n; k++) wait(k * 0.05 + Math.random() * 0.08, () => { const time = send(i, j, 1, 0.85, 0.85 + Math.random() * 0.3, 11); if (!k) wait(time, () => hit(j, 'rockfall', 0.35)) })
      live.sky('volley', hand(i), 0.8)
    }
  }
  return {
    mesh: m,
    step(camera: THREE.Vector3) {
      eye.copy(camera)
      const now = due.filter((d) => d.at <= war.clock.value)
      if (!now.length) return
      due = due.filter((d) => d.at > war.clock.value)
      for (const d of now) d.run()
    },
    stop() { war.cast = () => {} },
  }
}
