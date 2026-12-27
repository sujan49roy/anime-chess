import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { FIGURES } from '../characters'
import { calm } from '../settings'
import { loadBytes } from './gltf'
import { HAZE } from './materials'
import { isSmall, live } from './stage'
import { advance, FIRE, glowing, quads, rnd, ROAD, ROADS, war } from './rage'

/**
 * The war around the arena: two hosts charging along roads of light, powers burning around
 * every figure, spells and arrows crossing between the courts, and lightning from one
 * side to the other. The graphics card moves nearly all of it.
 */

interface Unit { name: string; count: number; faces: number; index: number; at: number; color: number }
/** Reads the baked soldiers: see scripts/host.mjs. */
async function loadHost() {
  const data = await loadBytes('war/host.bin'), long = new DataView(data).getUint32(0, true), base = 4 + long
  const { frames, units } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as { frames: number; units: Unit[] }
  return units.map((u) => {
    const at = new Int16Array(data, base + u.at, u.count * frames * 3), texels = new Uint16Array(u.count * frames * 4), g = new THREE.InstancedBufferGeometry()
    for (let i = 0; i < u.count * frames; i++) for (let k = 0; k < 3; k++) texels[i * 4 + k] = THREE.DataUtils.toHalfFloat((at[i * 3 + k] / 32767) * 2)
    const poses = new THREE.DataTexture(texels, u.count, frames, THREE.RGBAFormat, THREE.HalfFloatType)
    poses.needsUpdate = true
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, base + u.index, u.faces * 3), 1))
    // The place itself comes from the picture of poses; this one only counts the corners.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: u.count }, (_, i) => [i, 0, 0]).flat()), 3))
    g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(data, base + u.color, u.count * 3), 3, true))
    return { name: u.name, geometry: g, poses, frames }
  })
}

/** How many of each unit run on one road. */
const FOOT = 34, HORSE = 9
function host(units: Awaited<ReturnType<typeof loadHost>>) {
  const group = new THREE.Group(), small = isSmall()
  for (const { name, geometry, poses, frames } of units) {
    const horse = name.endsWith('knight'), side = name.startsWith('white') ? 1 : -1, each = Math.round((horse ? HORSE : FOOT) * (small ? 0.5 : 1)), count = each * ROADS.length
    // Shuffled, so that drawing fewer thins every road alike.
    const line = Array.from({ length: count }, (_, i) => i).sort((a, b) => rnd(a, 5) - rnd(b, 5))
    geometry.setAttribute('post', new THREE.InstancedBufferAttribute(new Float32Array(line.flatMap((i) => { const r = i % ROADS.length, n = Math.floor(i / ROADS.length); return [...ROADS[r], (n + rnd(i, 2) * 0.6) / each, horse ? ((n % 3) - 1) * 4.4 : ((n % 5) - 2) * 2.7 + rnd(i, 9)] })), 4))
    geometry.setAttribute('body', new THREE.InstancedBufferAttribute(new Float32Array(line.flatMap((i) => [horse ? 6.6 + rnd(i) * 1.2 : 4 + rnd(i) * 0.9, rnd(i, 3)])), 2))
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: war.clock, poses: { value: poses } }, toneMapped: false, side: THREE.DoubleSide,
      defines: { FRAMES: `${frames}.`, SIDE: `${side}.`, PACE: horse ? '.105' : '.07', BEAT: horse ? '2.1' : '1.7' },
      vertexShader: ROAD + /* glsl */ `attribute vec3 paint; attribute vec4 post; attribute vec2 body; uniform sampler2D poses; uniform float clock; varying vec3 vC, vW; varying float vT, vUp;
        void main(){
          float t = fract(post.z + clock * PACE), beat = clock * BEAT + body.y * 9., f = fract(beat) * FRAMES, a = floor(f), u = position.x; int n = int(u + .5);
          vec3 p = mix(texelFetch(poses, ivec2(n, int(a)), 0).xyz, texelFetch(poses, ivec2(n, int(mod(a + 1., FRAMES))), 0).xyz, f - a);
          // Bent into the charge, with a lift in every stride.
          p.z += p.y * p.y * .34; p.y += abs(sin(beat * 6.28318)) * .06; p *= body.x;
          vec3 at = road(post.xy, SIDE, t), on = road(post.xy, SIDE, t + .01), ahead = normalize(on - at), right = normalize(cross(vec3(0., 1., 0.), ahead));
          vec3 w = at + right * (p.x + post.w) + vec3(0., 1., 0.) * (p.y + .15) + normalize(vec3(ahead.x, 0., ahead.z)) * p.z;
          vC = paint; vW = w; vT = t; vUp = p.y / body.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: HAZE + /* glsl */ `varying vec3 vC, vW; varying float vT, vUp;
        void main(){
          // They step out of the gate as light, and are spent as light where the hosts meet.
          float whole = min(smoothstep(.0, .06, vT), smoothstep(1., .955, vT));
          if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > whole) discard;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), eye = normalize(cameraPosition - vW); if (dot(n, eye) < 0.) n = -n;
          float l = dot(n, normalize(vec3(.3, .85, SIDE * .4))), rim = pow(1. - max(0., dot(n, eye)), 2.), hot = 1. - whole;
          vec3 fire = SIDE > 0. ? vec3(1., .70, .26) : vec3(.70, .26, 1.);
          vec3 c = vC * mix(SIDE > 0. ? vec3(1.02, .88, .90) : vec3(.72, .56, .96), SIDE > 0. ? vec3(1.30, 1.24, 1.14) : vec3(1.15, 1.08, 1.12), smoothstep(-.15, .6, l));
          c += fire * (rim * .75 + smoothstep(.75, 1.05, vUp) * .30 + hot * 1.2);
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

/** The roads themselves, the gates they start from, and the fire where the hosts meet. */
function ways() {
  const group = new THREE.Group(), both = ROADS.flatMap(([x, y]) => [[x, y, 1], [x, y, -1]])
  const road = new THREE.Mesh(quads(both.length, { way: [3, (i) => both[i]] }, 2, 30), glowing({}, ROAD + `attribute vec3 way; varying vec2 at; varying float side; varying vec3 vW; void main(){
      side = way.z; at = vec2(position.x * 2., position.y + .5); vec3 c = road(way.xy, way.z, at.y); c.x += position.x * 19.; c.y -= (1. - abs(at.x)) * .0; vW = c; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
    FIRE + HAZE + `varying vec2 at; varying float side; varying vec3 vW; uniform float clock, rage; void main(){
      float s = step(0., side), e = abs(at.x), run = at.y * 26. - clock * 1.6, worn = fire(vec2(at.x * 4., at.y * 34.));
      float edge = smoothstep(.10, .0, abs(e - .90)) + .5 * smoothstep(.05, .0, abs(e - .76)), arrow = smoothstep(.16, .0, abs(fract(run + e * 1.1) - .5) - .06) * smoothstep(.72, .5, e);
      float body = smoothstep(1., .86, e) * (.42 + .4 * worn), a = clamp(body + edge + arrow * .55, 0., 1.) * smoothstep(0., .08, at.y) * (.75 + .25 * rage);
      vec3 stone = mix(vec3(.17, .07, .30), vec3(.98, .84, .60), s), c = mix(stone * (.75 + .5 * worn), flame(.35 + .5 * edge, s), clamp(edge + arrow * .7, 0., 1.));
      gl_FragColor = vec4(haze(c + flame(.6, s) * smoothstep(.82, 1., at.y) * .8, vW, .45), a); }`))
  const gate = new THREE.Mesh(quads(both.length, { way: [3, (i) => both[i]] }), glowing({}, ROAD + 'attribute vec3 way; varying vec2 at; varying float side; void main(){ side = way.z; at = position.xy * 2.; vec3 c = road(way.xy, way.z, 0.) + vec3(position.x * 34., position.y * 34. + 8., way.z * 1.); gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }',
    FIRE + `varying vec2 at; varying float side; uniform float clock; void main(){
      float r = length(at), a = atan(at.y, at.x), s = step(0., side); if (r > 1.) discard;
      float curl = fire(vec2(a * 1.9099 + r * 5. - clock * .6, r * 5. + clock * .5)) , seam = fire(vec2(-a * 1.9099 + r * 5. - clock * .6, r * 5. + clock * .5)); curl = mix(curl, seam, smoothstep(2.6, 3.14, abs(a)) * .5);
      float rim = exp(-pow((r - .80 - (curl - .5) * .14) / .045, 2.)), glow = exp(-pow((r - .80) / .16, 2.)) * .55, inside = smoothstep(.80, .55, r);
      vec3 deep = mix(vec3(.06, .01, .16), vec3(1., .95, .80), s) + flame(curl, s) * smoothstep(.45, .8, curl) * .8;
      float k = clamp(rim + glow * curl * 1.6, 0., 1.);
      gl_FragColor = vec4(mix(deep, flame(rim * .9, s), clamp(rim + glow, 0., 1.)), max(inside * .88, k)); }`))
  const front = new THREE.Mesh(quads(ROADS.length, { way: [3, (i) => [...ROADS[i], rnd(i, 4)]] }), glowing({}, 'attribute vec3 way; varying vec2 at; varying float seed; void main(){ seed = way.z; at = position.xy * 2.; vec4 c = viewMatrix * vec4(way.x, way.y + 6., 0., 1.); c.xy += position.xy * vec2(46., 40.); c.z += 4.; gl_Position = projectionMatrix * c; }',
    FIRE + `varying vec2 at; varying float seed; uniform float clock, rage; void main(){
      // Which half of the fire is golden turns with the viewer, so it always faces its own side.
      float r = length(at), a = atan(at.y, at.x), t = clock * .55 + seed * 7., turn = clock * .3; float puff = 0., heat = 0.;
      for (int i = 0; i < 3; i++) { float k = fract(t + float(i) * .333), id = floor(t + float(i) * .333) + float(i) * 13.; vec2 c = (vec2(h2(vec2(id, seed + 1.)), h2(vec2(id, seed + 2.))) - .5) * vec2(1.0, .5) - vec2(0., .1);
        float d = length(at - c), n = fire((at - c) * 5. / (k + .35) + id), ball = smoothstep(.12 + .42 * sqrt(k), .0, d + (n - .5) * .34); puff = max(puff, ball * (1. - k) * 1.5); heat = max(heat, ball * (1. - k * 1.3)); }
      float spark = pow(n2(vec2(a * 9., r * 5. - clock * 5.)), 7.) * 2.2 * smoothstep(.95, .2, r), side = smoothstep(-.18, .18, sin(clock * .7 + seed * 9.) * .3 + at.x * .4 + (fire(at * 3. + clock * .4) - .5) * 1.3);
      float all = clamp(puff + spark, 0., 1.) * smoothstep(1., .7, r); gl_FragColor = vec4(flame(clamp(heat * 1.2 + spark * .4, 0., 1.), side), all * (.55 + .45 * rage)); }`))
  road.renderOrder = 1; gate.renderOrder = 1; front.renderOrder = 4
  for (const m of [road, gate, front]) { m.frustumCulled = false; group.add(m) }
  return { group, front }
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

/** Spells, arrows of light and burning stones. Each flies from one place to another, bursts there, rests, and flies again. */
function missiles() {
  const small = isSmall(), mage = FIGURES.map((f, i) => ({ f, i })).filter(({ f }) => f.role !== 'duel' && f.role !== 'leap'), list: number[][] = []
  const add = (a: number[], b: number[], seed: number, rate: number, arc: number, size: number, side: number, kind: number) => list.push([...a, ...b, seed, rate, arc, size, side, kind])
  const over = (a: number[], b: number[]) => {
    // Whatever crosses near the board passes high above it.
    const k = Math.abs(a[2]) / (Math.abs(a[2]) + Math.abs(b[2])), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k
    return Math.max(9, Math.abs(x) < 34 ? 44 - y : 0)
  }
  for (let i = 0; i < 34; i++) {
    const from = mage[i % mage.length].f, foes = mage.filter(({ f }) => f.kind[0] !== from.kind[0]), to = foes[Math.floor(rnd(i, 1) * foes.length)].f, a = [from.at[0], from.at[1] + from.size * 0.8, from.at[2]], b = [to.at[0], to.at[1] + to.size * 0.55, to.at[2]]
    add(a, b, rnd(i, 7), 0.085 + rnd(i, 8) * 0.05, over(a, b), 1.7 + rnd(i, 9) * 1.5, from.kind[0] === 'w' ? 1 : -1, 0)
  }
  for (let i = 0; i < (small ? 40 : 110); i++) {
    const [x, y] = ROADS[i % 3], s = i % 2 ? 1 : -1, wave = Math.floor(i / 22)
    add([x + (rnd(i, 1) - 0.5) * 22, y + 12, s * (44 + rnd(i, 2) * 22)], [x + (rnd(i, 3) - 0.5) * 22, y + 3, -s * (12 + rnd(i, 4) * 26)], wave * 0.21 + rnd(i, 5) * 0.05, 0.16, 20 + rnd(i, 6) * 9, 0.42, s, 1)
  }
  for (let i = 0; i < 16; i++) {
    const s = i % 4 ? -1 : 1, a = rnd(i, 1) * 2.4 - 1.2, d = 120 + rnd(i, 2) * 110, x = Math.sin(a) * d, z = Math.cos(a) * d * s
    add([x + 70, 130 + rnd(i, 3) * 40, z], [x - 30, -95, z - s * 26], rnd(i, 4), 0.05 + rnd(i, 5) * 0.03, 0, 4 + rnd(i, 6) * 4, s, 2)
  }
  list.sort((a, b) => rnd(a[6], 1) - rnd(b[6], 1))
  const m = new THREE.Mesh(quads(list.length, { a: [3, (i) => list[i].slice(0, 3)], b: [3, (i) => list[i].slice(3, 6)], fly: [4, (i) => list[i].slice(6, 10)], kind: [2, (i) => list[i].slice(10)] }), glowing({}, /* glsl */ `attribute vec3 a, b; attribute vec4 fly; attribute vec2 kind; uniform float clock; varying vec2 at; varying vec4 look;
      vec3 path(float t){ return mix(a, b, t) + vec3(0., fly.z * 4. * t * (1. - t), 0.); }
      void main(){
        float k = fract(clock * fly.y + fly.x), t = k / .55, burst = (k - .55) / .13; at = position.xy * 2.; look = vec4(kind.x, burst, kind.y, fly.x);
        if (k > .68 || t < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
        if (burst > 0.) { vec4 c = viewMatrix * vec4(b, 1.); c.xy += position.xy * fly.w * (kind.y > .5 && kind.y < 1.5 ? 5. : 9.) * (.35 + .65 * sqrt(burst)); c.z += 1.; gl_Position = projectionMatrix * c; return; }
        // The quad reaches from the head back along the way it came, and turns its face to the viewer.
        vec3 p = path(t), q = path(max(0., t - (kind.y > .5 && kind.y < 1.5 ? .05 : .11))), dir = p - q; float span = max(length(dir), .01); dir /= span;
        vec3 side = normalize(cross(dir, cameraPosition - p) + vec3(0., 1e-4, 0.)); at = vec2(position.x * 2., position.y + .5);
        vec3 w = mix(q, p + dir * fly.w, at.y) + side * position.x * 2. * fly.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    FIRE + /* glsl */ `varying vec2 at; varying vec4 look; uniform float clock, rage; void main(){
      float s = step(0., look.x), a, k; if (look.z > 1.5) s = mix(s, .55, .8);
      if (look.y > 0.) {
        float r = length(at), ring = exp(-pow((r - .35 - .5 * look.y) / .07, 2.)), n = fire(at * 4. + look.w * 9.); a = (ring * .9 + smoothstep(.75, .1, r + (n - .5) * .5) * .8) * (1. - look.y); k = 1. - look.y * .8 - r * .4;
        s = look.z < .5 ? 1. - s : s; // what flares is the shield it struck
      } else if (look.z > .5 && look.z < 1.5) { a = smoothstep(1., .0, abs(at.x) / (.15 + .5 * smoothstep(.8, .95, at.y) * smoothstep(1., .95, at.y) * 2.)) * at.y; k = .35 + at.y * .6; }
      else {
        float y = at.y, n = fire(vec2(at.x * 2.4, y * 5. - clock * 7. + look.w * 20.)), wide = mix(.08, .62, y * y) , lick = fire(vec2(at.x * 5. + look.w * 31., y * 9. - clock * 9.)), head = length(vec2(at.x * 1.15, (y - .83) * 5.)) + (lick - .5) * .5;
        float tail = smoothstep(1., .25, abs(at.x) / wide + (n - .5) * 1.3 * (1.3 - y)) * smoothstep(0., .5, y) * smoothstep(.93, .80, y), ball = smoothstep(.85, .30, head), glow = smoothstep(1., .0, length(vec2(at.x, (y - .83) * 3.4))); a = max(max(tail * .9, ball), glow * glow * .5); k = max(smoothstep(.70, .12, head) * 1.15, tail * (.15 + y * .5));
      }
      a *= rage * rage; if (a < .01) discard; gl_FragColor = vec4(flame(clamp(k, 0., 1.), s), clamp(a, 0., 1.)); }`))
  m.frustumCulled = false
  m.renderOrder = 4
  m.userData.count = list.length
  return m
}

const SLOTS = 6, STRANDS = 4, POINTS = 15
/** Lightning thrown from one side at the other. Each bolt is thin and brief, and only a few strike in any second. */
function storm() {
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
  const strand = (n: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, gold: number, eye: THREE.Vector3) => {
    const P = g.attributes.position.array as Float32Array, L = g.attributes.look.array as Float32Array, long = from.distanceTo(to)
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1), loose = Math.sin(t * Math.PI) ** 0.5 * long * 0.075
      chain[i].lerpVectors(from, to, t).add(q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(loose * 2))
    }
    for (let i = 0; i < POINTS; i++) {
      const o = ((slot * STRANDS + n) * POINTS + i) * 2, t = i / (POINTS - 1), w = wide * (n ? 1 - t * 0.9 : 1)
      way.subVectors(chain[Math.min(POINTS - 1, i + 1)], chain[Math.max(0, i - 1)]); side.crossVectors(way, p.subVectors(eye, chain[i])).normalize().multiplyScalar(w)
      P.set([chain[i].x - side.x, chain[i].y - side.y, chain[i].z - side.z, chain[i].x + side.x, chain[i].y + side.y, chain[i].z + side.z], o * 3)
      L.set([-1, n ? t : 0, war.clock.value, gold, 1, n ? t : 0, war.clock.value, gold], o * 4)
    }
  }
  const strike = (eye: THREE.Vector3) => {
    const gold = Math.random() < 0.42 ? 1 : 0, sort = Math.random(), able = FIGURES.map((f, i) => i).filter((i) => FIGURES[i].role !== 'duel' && (FIGURES[i].kind[0] === 'w') === !!gold)
    const [x, y] = ROADS[Math.floor(Math.random() * ROADS.length)]
    if (sort < 0.45) { const i = able[Math.floor(Math.random() * able.length)]; a.copy(war.spots[i]); a.y += FIGURES[i].size * 0.85; b.set(x + (Math.random() - 0.5) * 16, y + 3, (Math.random() - 0.5) * 24) }
    else if (sort < 0.75) { b.set(x + (Math.random() - 0.5) * 20, y + 1, (gold ? -1 : 1) * (6 + Math.random() * 40)); a.set(b.x + (Math.random() - 0.5) * 40, b.y + 70, b.z + (gold ? 1 : -1) * 24) }
    else { const at = (gold ? 1 : -1) * (0.3 + Math.random() * 1.4), d = 105 + Math.random() * 70; a.set(Math.sin(at) * d, 70, Math.cos(at) * d * (gold ? 1 : -1)); b.set(a.x + (Math.random() - 0.5) * 50, -45, a.z + (Math.random() - 0.5) * 30) }
    // Nothing strikes across the board itself.
    const across = p.lerpVectors(a, b, THREE.MathUtils.clamp(a.z / (a.z - b.z || 1), 0, 1)).setZ(0).length() < 30
    if (across) return
    const wide = Math.min(0.8 + a.distanceTo(b) * 0.007, 0.35 + Math.min(eye.distanceTo(a), eye.distanceTo(b), eye.distanceTo(p.lerpVectors(a, b, 0.5))) * 0.011)
    strand(0, a, b, wide, gold, eye)
    const joints = chain.map((c) => c.clone())
    for (let n = 1; n < STRANDS; n++) { const from = joints[2 + n * 3], out = b.clone().sub(a).multiplyScalar(0.22 + Math.random() * 0.12); out.add(q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(out.length() * 1.5)); strand(n, from, out.add(from), wide * 0.6, gold, eye) }
    g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true
    slot = (slot + 1) % SLOTS
  }
  return { mesh: m, strike }
}

export function War() {
  const [units, setUnits] = useState<Awaited<ReturnType<typeof loadHost>>>()
  // The game never waits for the hosts; without them the rest of the war still shows.
  useEffect(() => { loadHost().then(setUnits, (e) => console.warn('Could not load the hosts.', e)) }, [])
  const things = useMemo(() => ({ ways: ways(), auras: auras(), missiles: missiles(), storm: storm() }), [])
  const army = useMemo(() => units && host(units), [units]), wait = useRef(1)
  useFrame(({ camera }, delta) => {
    advance(delta)
    const { ways, auras, missiles, storm } = things, level = live.level, quiet = calm(), share = [1, 0.6, 0.4, 0.25][level] * (war.rage.value < 0.4 ? 0.5 : 1)
    army?.children.forEach((m) => { ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(m.userData.count * share) })
    ways.front.visible = !quiet
    missiles.visible = !quiet && war.rage.value > 0.34
    missiles.geometry.instanceCount = Math.ceil(missiles.userData.count * share)
    // Auras follow their owners, and burn lower while the player thinks.
    const spot = auras.geometry.attributes.spot as THREE.InstancedBufferAttribute, kind = auras.geometry.attributes.kind as THREE.InstancedBufferAttribute
    let n = 0
    FIGURES.forEach((f, i) => {
      if (f.extra && level) return
      const p = war.spots[i]
      spot.setXYZW(n, p.x, p.y, p.z, f.size); kind.setXYZ(n++, f.kind[0] === 'w' ? 1 : -1, (f.role === 'drill' || f.role === 'duel' ? 0.7 : 0.95) * (0.35 + 0.65 * war.rage.value), rnd(i, 12))
    })
    if (level < 2) for (const { at, tall, side, power } of war.gods) { if (n >= MOST) break; spot.setXYZW(n, at.x, at.y, at.z, tall); kind.setXYZ(n, side, power, rnd(n, 12)); n++ }
    auras.geometry.instanceCount = n
    spot.needsUpdate = kind.needsUpdate = true
    storm.mesh.visible = !quiet
    wait.current -= delta
    if (quiet || wait.current > 0) return
    // At most about two thin bolts a second, and far fewer while playing.
    wait.current = (0.5 + Math.random() * 0.7) / war.rage.value ** 1.5
    storm.strike(camera.position)
  })
  return <>{army && <primitive object={army} />}<primitive object={things.ways.group} /><primitive object={things.auras} /><primitive object={things.missiles} /><primitive object={things.storm.mesh} /></>
}
