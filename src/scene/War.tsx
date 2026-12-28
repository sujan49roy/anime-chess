import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { FIGURES } from '../characters'
import { calm } from '../settings'
import { loadBytes } from './gltf'
import { HAZE } from './materials'
import { isSmall, live } from './stage'
import { duel } from './field'
import { missiles, storm, volleys } from './volleys'
import { advance, FIRE, glowing, quads, rnd, ROAD, ROADS, war } from './rage'

/**
 * The war around the arena: two hosts charging along a road of light, powers burning around
 * every figure, spells and arrows crossing between the courts, and lightning from one
 * side to the other. The graphics card moves nearly all of it.
 */

interface Unit { name: string; strike: number; count: number; faces: number; index: number; at: number; color: number }
/** Reads the baked soldiers: see scripts/host.mjs. */
async function loadHost() {
  const data = await loadBytes('war/host.bin'), long = new DataView(data).getUint32(0, true), base = 4 + long
  const { frames: walk, fight, units } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as { frames: number; fight: number; units: Unit[] }, frames = walk + fight
  return units.map((u) => {
    const at = new Int16Array(data, base + u.at, u.count * frames * 3), texels = new Uint16Array(u.count * frames * 4), g = new THREE.InstancedBufferGeometry()
    for (let i = 0; i < u.count * frames; i++) for (let k = 0; k < 3; k++) texels[i * 4 + k] = THREE.DataUtils.toHalfFloat((at[i * 3 + k] / 32767) * 2)
    const poses = new THREE.DataTexture(texels, u.count, frames, THREE.RGBAFormat, THREE.HalfFloatType)
    poses.needsUpdate = true
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, base + u.index, u.faces * 3), 1))
    // The place itself comes from the picture of poses; this one only counts the corners.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: u.count }, (_, i) => [i, 0, 0]).flat()), 3))
    // How each corner faces in the first pose, so that bodies look round.
    const first = new THREE.BufferGeometry().setIndex(g.index)
    first.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(at.subarray(0, u.count * 3)), 3)); first.computeVertexNormals()
    g.setAttribute('facing', first.attributes.normal)
    g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(data, base + u.color, u.count * 3), 3, true))
    return { name: u.name, geometry: g, poses, frames: walk, fight, strike: u.strike }
  })
}

/** How many of each unit run on a road. White has the more riders, Black the more on foot. */
const FOOT = { white: 17, black: 22 }, HORSE = { white: 7, black: 5 }
function host(units: Awaited<ReturnType<typeof loadHost>>) {
  const group = new THREE.Group(), small = isSmall()
  for (const { name, geometry, poses, frames } of units) {
    const horse = name.endsWith('knight'), side = name.startsWith('white') ? 1 : -1, count = Math.round((horse ? HORSE : FOOT)[side > 0 ? 'white' : 'black'] * (small ? 0.5 : 1)) * ROADS.length
    // Shuffled, so that drawing fewer thins every road alike.
    const line = Array.from({ length: count }, (_, i) => i).sort((a, b) => rnd(a, 5) - rnd(b, 5))
    // They come in packs with gaps between them, a few stragglers, and here and there a champion.
    const where = (i: number) => { const r = i % ROADS.length, pack = Math.floor(rnd(i, 2) * 4), loose = rnd(i, 6) > 0.78; return [...ROADS[r], loose ? rnd(i, 8) : (pack + rnd(pack + r * 7, side + 4) * 0.5) / 4 + (rnd(i, 8) - 0.5) * 0.13 + 1, (rnd(i, 9) - 0.5) * (horse ? 12 : 13.5)] }
    const tall = (i: number) => (horse ? 5.4 + rnd(i) * 3 : rnd(i, 14) > 0.93 ? 7.4 : 3.1 + rnd(i) * 2.3)
    geometry.setAttribute('post', new THREE.InstancedBufferAttribute(new Float32Array(line.flatMap(where)), 4))
    geometry.setAttribute('body', new THREE.InstancedBufferAttribute(new Float32Array(line.flatMap((i) => [tall(i), rnd(i, 3)])), 2))
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: war.clock, poses: { value: poses } }, toneMapped: false, side: THREE.DoubleSide,
      defines: { FRAMES: `${frames}.`, SIDE: `${side}.`, PACE: horse ? '.105' : '.07', SKIP: side > 0 ? '.86' : '.52', BEAT: horse ? '2.1' : '1.7' },
      vertexShader: ROAD + /* glsl */ `attribute vec3 paint, facing; attribute vec4 post; attribute vec2 body; uniform sampler2D poses; uniform float clock; varying vec3 vC, vW, vN; varying float vT, vUp, vGone;
        void main(){
          float t = fract(post.z + clock * PACE * haste(post.xy, SIDE)), beat = clock * BEAT + body.y * 9., f = fract(beat) * FRAMES, a = floor(f), u = position.x; int n = int(u + .5);
          vec3 p = mix(texelFetch(poses, ivec2(n, int(a)), 0).xyz, texelFetch(poses, ivec2(n, int(mod(a + 1., FRAMES))), 0).xyz, f - a);
          // Some do not run all the way: they go out as light, and stand further on in the same instant. The dark does it far more often.
          float cut = .16 + .5 * fract(body.y * 37.7), leap = .10 + .20 * fract(body.y * 91.3); vGone = 1.;
          if (body.y > SKIP) { vGone = smoothstep(.0, .035, abs(t - cut)); t = t < cut ? t : mix(cut + leap, 1., (t - cut) / (1. - cut)); }
          // Bent into the charge, with a lift in every stride.
          p.z += p.y * p.y * .34; p.y += abs(sin(beat * 6.28318)) * .06; p *= body.x;
          vec3 at = road(post.xy, SIDE, t), on = road(post.xy, SIDE, t + .01), ahead = normalize(on - at), right = normalize(cross(vec3(0., 1., 0.), ahead));
          vec3 w = at + right * (p.x + post.w) + vec3(0., 1., 0.) * (p.y + .15) + normalize(vec3(ahead.x, 0., ahead.z)) * p.z;
          // A few lose their footing, slide over the side and fall.
          float slip = (t - .35 - .45 * fract(body.y * 53.3)) / (PACE * haste(post.xy, SIDE));
          if (fract(body.y * 71.7) > .84 && slip > 0.) {
            float s = sign(post.w), down = max(0., slip - .7), turn = min(slip * 1.6, 1.2) + down * 3.4; vec3 mid = at + right * post.w + vec3(0., body.x * .45, 0.), q = w - mid; q = q * cos(turn) + cross(ahead, q) * -s * sin(turn) + ahead * dot(ahead, q) * (1. - cos(turn));
            w = mid + q + right * s * (min(slip, .7) * (11. - abs(post.w)) / .7 + down * 5.) - vec3(0., 13. * down * down, 0.); vGone *= smoothstep(2.6, 2.1, down);
          }
          vC = paint; vW = w; vN = right * facing.x + vec3(0., facing.y, 0.) + ahead * facing.z; vT = t; vUp = p.y / body.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: HAZE + /* glsl */ `varying vec3 vC, vW, vN; varying float vT, vUp, vGone;
        void main(){
          // They step out of the gate as light, and are spent as light where the hosts meet.
          float whole = min(smoothstep(.0, .06, vT), smoothstep(1., .955, vT)) * vGone;
          if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > whole) discard;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), eye = normalize(cameraPosition - vW); if (dot(n, eye) < 0.) n = -n;
          vec3 round = normalize(vN); if (dot(round, n) > -.2) n = normalize(n * .25 + round);
          float l = dot(n, normalize(vec3(.3, .85, SIDE * .4))), rim = pow(1. - max(0., dot(n, eye)), 2.), hot = 1. - whole;
          vec3 fire = SIDE > 0. ? vec3(1., .70, .26) : vec3(.70, .26, 1.);
          vec3 c = vC * mix(SIDE > 0. ? vec3(.42, .37, .40) : vec3(.40, .34, .56), SIDE > 0. ? vec3(1.12, 1.02, .88) : vec3(1.05, .98, 1.12), smoothstep(-.35, .8, l));
          c += fire * (rim * .22 + hot * 1.2);
          gl_FragColor = vec4(haze(c, vW, .45), 1.);
        }`,
    })
    const m = new THREE.Mesh(geometry, material)
    m.frustumCulled = false
    m.userData.count = count
    group.add(m)
  }
  return group
}

/** The roads themselves and the gates they start from. */
function ways() {
  const group = new THREE.Group(), both = ROADS.flatMap(([x, y]) => [[x, y, 1], [x, y, -1]])
  // An old causeway torn out of the ground: worn flags on top, raw rock hanging along both sides.
  const road = new THREE.Mesh(quads(both.length, { way: [3, (i) => both[i]] }, 20, 72), glowing({}, FIRE + ROAD + `attribute vec3 way; varying vec2 at; varying float side, drop; varying vec3 vW; void main(){
      side = way.z; at = vec2(position.x * 2., position.y + .5); vec3 c = road(way.xy, way.z, at.y); float e = abs(at.x), torn = n2(vec2(at.y * 41., side * 7. + sign(at.x) * 3.)), rag = n2(vec2(at.y * 90., sign(at.x) * 5.));
      drop = step(.95, e); c.x += clamp(position.x, -.45, .45) * 20. * (1. + (torn - .5) * .16 * smoothstep(.75, .9, e)) - sign(at.x) * drop * 3.4; c.y -= drop * (2.2 + 6.5 * torn * torn + 2. * rag); c.y -= smoothstep(.8, .9, e) * rag * .25; vW = c; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
    FIRE + HAZE + `varying vec2 at; varying float side, drop; varying vec3 vW; uniform float clock, rage;
    float tall(vec2 p){ float row = floor(p.y), shift = mod(row, 2.) * .5 + h2(vec2(row, 3.)) * .3; vec2 f = vec2(fract(p.x + shift), fract(p.y)), g = min(f, 1. - f); return smoothstep(.0, .09, min(g.x * 1.5, g.y)) * (.75 + .25 * h2(vec2(floor(p.x + shift), row))) + fire(p * 5.) * .22 + n2(p * 17.) * .08; }
    void main(){
      float s = step(0., side), e = abs(at.x), run = at.y * 70.; vec2 p = vec2(at.x * 5.5, run), d = vec2(.05, 0.);
      vec3 grey = mix(vec3(.23, .20, .28), vec3(.76, .67, .56), s), c; float h = tall(p), worn = fire(vec2(at.x * 2.2, at.y * 24.));
      if (drop < .02) {
        vec2 lean = vec2(tall(p + d.xy) - h, tall(p + d.yx) - h) * 3.4; float l = max(0., dot(normalize(vec3(-lean.x, 1., -lean.y)), normalize(vec3(-.45, .72, .5))));
        c = grey * (.42 + .75 * l) * (.55 + .75 * worn) * (.62 + .45 * h);
        // Heat of the charge glows up between the flags, and more of it near the front.
        c += flame(.5, s) * smoothstep(.42, .16, h) * (.12 + .75 * smoothstep(.55, 1., at.y)) * (.6 + .4 * sin(at.y * 40. - clock * 2.)) * rage;
        c *= 1. - .35 * smoothstep(.7, .9, e);
      } else { vec2 q = vec2(at.y * 70., vW.y * .7); q += (fire(q * .6) - .5) * 1.6; float r = fire(q) * .42 + fire(q * vec2(4.1, 6.3)) * .34 + n2(q * vec2(17., 23.)) * .24; r *= .72 + .5 * smoothstep(.02, .20, abs(fire(q * 1.7 + 9.) - .5)); c = grey * mix(.85, .75, s) * (.18 + .95 * r * r) * (1. - .45 * drop); }
      gl_FragColor = vec4(haze(c + flame(.6, s) * smoothstep(.90, 1., at.y) * .5, vW, .45), smoothstep(0., .05, at.y) * smoothstep(1.0, .93, drop * (.6 + .5 * n2(vec2(at.y * 80., 2.))))); }`))
  road.material.depthWrite = true
  const gate = new THREE.Mesh(quads(both.length, { way: [3, (i) => both[i]] }), glowing({}, ROAD + 'attribute vec3 way; varying vec2 at; varying float side; void main(){ side = way.z; at = position.xy * 2.; float wide = 22. + 24. * haste(way.yx, way.z); vec3 c = road(way.xy, way.z, 0.) + vec3(position.x * wide, position.y * wide + 8., way.z * 1.); gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }',
    FIRE + `varying vec2 at; varying float side; uniform float clock; void main(){
      float r = length(at), a = atan(at.y, at.x), s = step(0., side); if (r > 1.) discard;
      float curl = fire(vec2(a * 1.9099 + r * 5. - clock * .6, r * 5. + clock * .5)) , seam = fire(vec2(-a * 1.9099 + r * 5. - clock * .6, r * 5. + clock * .5)); curl = mix(curl, seam, smoothstep(2.6, 3.14, abs(a)) * .5);
      float rim = exp(-pow((r - .80 - (curl - .5) * .14) / .045, 2.)), glow = exp(-pow((r - .80) / .16, 2.)) * .55, inside = smoothstep(.80, .55, r);
      vec3 deep = mix(vec3(.06, .01, .16), vec3(1., .95, .80), s) + flame(curl, s) * smoothstep(.45, .8, curl) * .8;
      float k = clamp(rim + glow * curl * 1.6, 0., 1.);
      gl_FragColor = vec4(mix(deep, flame(rim * .9, s), clamp(rim + glow, 0., 1.)), max(inside * .88, k)); }`))
  road.renderOrder = 1; gate.renderOrder = 1
  for (const m of [road, gate]) { m.frustumCulled = false; group.add(m) }
  return group
}

const MOST = 40
/** Fire and lightning around whoever carries power, always drawn just behind the figure. */
function auras() {
  const g = quads(MOST, { spot: [4, () => [0, 0, 0, 0]], kind: [3, () => [1, 0, 0]] })
  for (const k of ['spot', 'kind']) (g.attributes[k] as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage)
  const m = new THREE.Mesh(g, glowing({}, `attribute vec4 spot; attribute vec3 kind; varying vec2 at; varying vec3 look; void main(){
      vec3 away = normalize(spot.xyz - cameraPosition), c = spot.xyz + vec3(away.x, 0., away.z) * spot.w * .32, right = normalize(cross(away, vec3(0., 1., 0.)));
      at = vec2(position.x * 2., position.y + .5); look = kind; vec3 up = cross(right, away);
      gl_Position = projectionMatrix * viewMatrix * vec4(c + right * position.x * spot.w * 1.75 + up * (at.y * 1.75 - .2) * spot.w, 1.); }`,
    FIRE + `varying vec2 at; varying vec3 look; uniform float clock; void main(){
      if (look.y < .02) discard;
      float s = step(0., look.x), y = at.y, rise = clock * 1.15 + look.z * 11., n = fire(vec2(at.x * 2.6 + look.z * 7., y * 3.2 - rise)), m = n2(vec2(at.x * 7., y * 7. - rise * 2.1));
      // A tall tongue: wide at the hips, drawn in to a flickering point.
      float wide = (.30 + .62 * pow(max(0., sin(3.14159 * pow(clamp(y, 0., 1.), .62))), .8)) * (1. - y * .42), d = abs(at.x) / wide + (n - .5) * (.55 + y * 1.1) + (m - .5) * .28 + smoothstep(.62, 1., y) * .7;
      float body = smoothstep(1., .66, d) * smoothstep(0., .10, y) * smoothstep(1., .86, y), edge = body * smoothstep(.42, .92, d), heart = body * smoothstep(.75, .1, d);
      // Threads of lightning run up through the flame.
      float thin = max(.030, fwidth(at.x) * 1.6), bend = (fire(vec2(y * 5. + look.z * 30., floor(clock * 9.) * 3.7)) - .5) * 1.5, arc = smoothstep(thin, .0, abs(at.x - bend * .55)) + smoothstep(thin * .8, .0, abs(at.x + bend * .75 - .12)); arc *= step(.55, h2(vec2(floor(clock * 9.), look.z * 91.))) * smoothstep(.0, .2, y) * smoothstep(.95, .6, y);
      float a = (edge * .85 + heart * .34) * look.y;
      gl_FragColor = vec4(mix(flame(edge * .75 + m * .25, s), mix(vec3(.93, .86, 1.), vec3(1., .99, .86), s), clamp(arc, 0., 1.)), clamp(a + arc * look.y, 0., 1.)); }`))
  m.frustumCulled = false
  m.renderOrder = 1
  return m
}

export function War() {
  const [units, setUnits] = useState<Awaited<ReturnType<typeof loadHost>>>()
  // The game never waits for the hosts; without them the rest of the war still shows.
  useEffect(() => { loadHost().then(setUnits, (e) => console.warn('Could not load the hosts.', e)) }, [])
  const things = useMemo(() => ({ ways: ways(), auras: auras(), missiles: missiles(), storm: storm() }), []), thrown = useMemo(() => volleys(things.storm), [things])
  useEffect(() => thrown.stop, [thrown])
  const army = useMemo(() => units && host(units), [units]), field = useMemo(() => units && duel(units), [units]), wait = useRef(1)
  useFrame(({ camera }, delta) => {
    advance(delta)
    const { auras, missiles, storm } = things, level = live.level, quiet = calm(), share = [1, 0.6, 0.4, 0.25][level] * (war.rage.value < 0.4 ? 0.5 : 1)
    army?.children.forEach((m) => { ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(m.userData.count * share) })
    field?.step(level)
    thrown.step(camera.position)
    thrown.mesh.visible = !quiet
    missiles.visible = !quiet && war.rage.value > 0.34
    missiles.geometry.instanceCount = Math.ceil(missiles.userData.count * share)
    // Auras follow their owners, and burn lower while the player thinks.
    const spot = auras.geometry.attributes.spot as THREE.InstancedBufferAttribute, kind = auras.geometry.attributes.kind as THREE.InstancedBufferAttribute
    let n = 0
    FIGURES.forEach((f, i) => {
      const p = war.spots[i]
      spot.setXYZW(n, p.x, p.y, p.z, f.size); kind.setXYZ(n++, f.kind[0] === 'w' ? 1 : -1, (f.role === 'drill' ? 0.5 : 0.7) * (0.35 + 0.65 * war.rage.value), rnd(i, 12))
    })
    if (level < 2) for (const { at, tall, side, power } of war.gods) { if (n >= MOST) break; spot.setXYZW(n, at.x, at.y, at.z, tall); kind.setXYZ(n, side, power, rnd(n, 12)); n++ }
    auras.geometry.instanceCount = n
    spot.needsUpdate = kind.needsUpdate = true
    storm.mesh.visible = !quiet
    wait.current -= delta
    if (quiet || wait.current > 0) return
    // At most about one thin bolt a second, and far fewer while playing.
    // They come in fits: two close together, then a long quiet.
    wait.current = (Math.random() < 0.3 ? 0.9 + Math.random() * 0.4 : 1.6 + Math.random() ** 2 * 5) / war.rage.value ** 1.5
    storm.strike(camera.position)
  })
  return <>{army && <primitive object={army} />}{field && <primitive object={field.group} />}<primitive object={things.ways} /><primitive object={things.auras} /><primitive object={things.missiles} /><primitive object={thrown.mesh} /><primitive object={things.storm.mesh} /></>
}
