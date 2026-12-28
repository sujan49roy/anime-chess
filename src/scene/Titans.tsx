import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { lighter } from './far'
import { skinned } from './giant'
import { settle } from './bitmaps'
import { afterBoard, loadFile } from './gltf'
import { pulse } from './materials'
import { FIRE, quads, rnd, war } from './rage'
import { heavens } from './Sky'
import { live } from './stage'

/**
 * The two who fight beyond the clouds: the Celestial Titan and the Abyssal Titan, as large as
 * weather. They tower over the stadium, high in the sky and past every cloud, at one place
 * in the world that no flight or zoom ever reaches. Both hold their greatswords in two hands, and
 * where the blades are locked the sky burns. They are modelled in this stance, the light one at the
 * left. Nothing here runs while they are out of view.
 */
/** Their own space starts where the blades meet, `war.duel`, and is carried out there this much larger. */
const GREAT = 29
/** One step of the models in that space: it makes them about 60 tall, on which the wings stand half as high again. */
const STEP = 21
/** Where the blade of the light one is struck, in its model. The dark one is its mirror image. */
const EDGE = new THREE.Vector3(1.34, 2.65, 0.42)
/** Seconds between one great blow and the next. */
const ROUND = 13
const { smoothstep } = THREE.MathUtils

/** Plate, feather, hide and steel in the light of dawn or dusk and of the burning blades, with their feet lost in the clouds. */
const body = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
uniform sampler2D map, bumps, make; uniform float dark, heat, fade, great; uniform vec3 away, hit;
vec3 heaven(vec3 d){
  float up = d.y * .5 + .5;
  vec3 dawn = mix(vec3(.34, .24, .20), mix(vec3(.98, .84, .72), vec3(.50, .58, .78), smoothstep(.50, .95, up)), smoothstep(.30, .56, up));
  vec3 dusk = mix(vec3(.10, .06, .16), mix(vec3(.62, .42, .86), vec3(.26, .24, .52), smoothstep(.50, .95, up)), smoothstep(.30, .56, up));
  return mix(dawn, dusk, dark);
}
void main(){
  vec3 own = (vAt - away) / great, n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), eye = normalize(cameraPosition - vAt);
  vec3 paint = texture2D(map, vUv).rgb, kind = texture2D(make, vUv).rgb; float rough = clamp(kind.g, .12, 1.), metal = kind.b;
  // The carved surface of the model, turned with the skin by how the picture lies on it.
  vec3 px = dFdx(vAt), py = dFdy(vAt), cut = texture2D(bumps, vUv).xyz * 2. - 1.; vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, u = a * ux.y + b * uy.y; float s = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-12));
  n = normalize(t * s * cut.x - u * s * cut.y + n * cut.z);
  // A low sun stands behind the viewer's shoulder on the light side, a cold moon on the dark one.
  vec3 lamp = normalize(dark < .5 ? vec3(.62, .62, .55) : vec3(.55, .70, -.45)), sun = dark < .5 ? vec3(2.15, 1.95, 1.70) : vec3(2.3, 2.0, 2.9);
  vec3 to = hit - own; float far = length(to); to /= far;
  vec3 spark = (dark < .5 ? vec3(1., .72, .36) : vec3(.70, .36, 1.)) * heat * 520. / (120. + far * far);
  float view = max(dot(n, eye), .0), fres = pow(1. - view, 5.);
  vec3 f0 = mix(vec3(.04), paint, metal), skin = paint * (1. - metal), sheen = f0 + (max(vec3(1. - rough), f0) - f0) * fres;
  float tight = mix(260., 5., sqrt(rough)), high = (tight + 8.) / 40.;
  vec3 c = skin * (heaven(n) * .62 + sun * max(0., dot(n, lamp)) * .55 + spark * max(0., dot(n, to) * .75 + .25));
  c += sheen * (heaven(reflect(-eye, n)) * mix(1.15, .55, rough) + sun * pow(max(0., dot(n, normalize(lamp + eye))), tight) * high * .42 + spark * pow(max(0., dot(n, normalize(to + eye))), tight) * high * .6);
  // The open sky catches every edge.
  c += (dark < .5 ? vec3(1., .80, .52) : vec3(.56, .30, 1.)) * pow(1. - view, 3.) * smoothstep(-.6, .5, n.y) * mix(.22, .42, dark);
  c += paint * kind.r * (2.0 + heat * .8);
  float lost = smoothstep(-54., -35., own.y + sin(own.z * .21) * 3. + sin(own.z * .53 + 1.) * 1.5);
  // Air lies between, thicker towards the feet.
  c = mix(c, dark < .5 ? vec3(.93, .76, .66) : vec3(.050, .018, .105), (1. - lost) * .8 + .07);
  c = c * (1. + c * .12) / (1. + c * .42);
  gl_FragColor = vec4(pow(c, vec3(.4545)), lost * fade);
}`

/** The aura that clings to the body: tongues of golden or violet fire that run up it, brightest along its edges. */
const mantle = FIRE + /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv; uniform float power, clock, dark, fade, great; uniform vec3 away;
void main(){
  vec3 own = (vAt - away) / great, eye = normalize(cameraPosition - vAt); float edge = 1. - abs(dot(normalize(vN), eye)), s = 1. - dark;
  vec2 q = vec2(own.z * .16 + own.x * .11, own.y * .085 - clock * .34); float n = fire(q + fire(q * 2.1 + 5.) * .9), lick = smoothstep(.42, .80, n + edge * .30);
  float a = (pow(edge, 2.8) * (.35 + .9 * lick) + lick * .05) * smoothstep(-50., -30., own.y) * power * fade;
  gl_FragColor = vec4(flame(clamp(edge * .55 + lick * .35, 0., dark > .5 ? .5 : .8), s) * a * (dark > .5 ? .62 : .62), 1.);
}`
const nimbusAt = 'uniform float tall; varying vec2 at; void main(){ at = position.xy * 2.; vec4 c = modelMatrix * vec4(0., 0., 0., 1.); vec3 look = normalize(c.xyz - cameraPosition), right = normalize(cross(look, vec3(0., 1., 0.))), up = cross(right, look); float big = tall * 2.5 * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * viewMatrix * vec4(c.xyz + look * big * .12 + (right * position.x + up * position.y) * big, 1.); }'
/** The aura in the sky behind it: rays and rising gold for the god, a great dark smoke with violet fire at its rim for the demon. */
const nimbus = FIRE + /* glsl */ `
varying vec2 at; uniform float power, clock, dark, fade;
void main(){
  float r = length(at * vec2(1.12, 1.)), a = atan(at.y, at.x); if (r > 1.) discard;
  // Read round the circle without a seam.
  vec2 round = vec2(cos(a), sin(a)); float flow = fire(round * 2.6 + vec2(0., r * 2.4 - clock * .16) + 9.), fine = fire(round * 6. + vec2(r * 5. - clock * .30, r * 3.));
  float reach = r + (flow - .5) * .52 + (fine - .5) * .16, body = smoothstep(.96, .22, reach), rise = fire(vec2(at.x * 5. + sin(at.y * 3. + clock * .2) * .3, at.y * 2.1 - clock * .22));
  if (dark < .5) {
    float rays = pow(.5 + .5 * sin(a * 11. + fire(round * 3.) * 5. + clock * .05), 3.) * .6 + pow(.5 + .5 * sin(a * 23. - clock * .08), 6.) * .4, ring = exp(-pow((r - .52 - .03 * sin(clock * .4)) / .018, 2.));
    float heart = exp(-r * r * 5.), tongue = smoothstep(.44, .74, rise), k = clamp(heart * .9 + body * (.34 + .55 * rays * smoothstep(1., .3, r)) + body * tongue * .45 + ring * .6, 0., 1.) * power;
    gl_FragColor = vec4(mix(mix(vec3(.98, .50, .12), vec3(1., .78, .30), clamp(body + tongue * .4, 0., 1.)), vec3(1., .97, .80), clamp(heart * 1.3 + ring * .6 + rays * body * .35, 0., 1.)), k * smoothstep(1., .72, r) * fade);
  } else {
    float edge = smoothstep(.20, .50, reach) * smoothstep(.98, .60, reach), vein = smoothstep(.10, .0, abs(flow - .5)) * edge, lick = smoothstep(.46, .78, rise) * edge;
    vec3 c = mix(vec3(.030, .008, .065), vec3(.36, .10, .74), clamp(edge * .25 + lick * .95, 0., 1.)) + vec3(.80, .42, 1.) * (vein * .8 + lick * lick * .35);
    gl_FragColor = vec4(c, clamp(body * .88 + lick * .3, 0., .92) * power * smoothstep(1., .72, r) * fade);
  }
}`


/** How the loose parts ride the wind of the blow: how far, how fast, and how late each follows the one before. */
const LOOSE: Record<string, [far: number, fast: number]> = { hair: [0.10, 1.7], cape: [0.055, 0.9], capeB: [0.075, 1.15], skirtA: [0.055, 1.05], skirtB: [0.035, 0.8], skirtC: [0.07, 1.25], tabard: [0.045, 1.2] }
const UP = new THREE.Vector3(0, 0, 1)

function titan(scene: THREE.Object3D, dark: boolean) {
  // Mirrored in the model, so everything that turns, turns the other way.
  const s = dark ? -1 : 1, root = new THREE.Group(), size = STEP * (dark ? 1.06 : 1)
  root.scale.setScalar(size)
  // The struck edges lie a blade's thickness apart.
  root.position.set(-s * EDGE.x * size, -EDGE.y * size, -EDGE.z * size + (dark ? -0.9 : 0.9))
  root.add(scene)
  const skins: THREE.SkinnedMesh[] = [], bones: Record<string, THREE.Object3D> = {}
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o); bones[o.name] = o })
  const uniforms = { map: { value: null as THREE.Texture | null }, bumps: { value: null as THREE.Texture | null }, make: { value: null as THREE.Texture | null }, dark: { value: dark ? 1 : 0 }, heat: { value: 0 }, fade: { value: 1 }, great: { value: GREAT }, away: { value: war.duel }, hit: { value: new THREE.Vector3() }, clock: pulse, power: { value: 0 } }
  const shells = skins.map((skin) => {
    const own = skin.material as THREE.MeshStandardMaterial
    uniforms.map.value = own.map; uniforms.bumps.value = own.normalMap; uniforms.make.value = own.roughnessMap
    for (const t of [own.map, own.normalMap, own.roughnessMap]) if (t) t.anisotropy = 4
    skin.material = new THREE.ShaderMaterial({ uniforms, vertexShader: skinned, fragmentShader: body, transparent: true, toneMapped: false, side: THREE.DoubleSide })
    skin.frustumCulled = false; skin.renderOrder = -4
    // The stored corners are in units of their own; the aura stands off by a share of the body's height in them.
    skin.geometry.computeBoundingBox()
    const reach = skin.geometry.boundingBox!.getSize(new THREE.Vector3())
    const m = new THREE.SkinnedMesh(lighter(skin.geometry, 56), new THREE.ShaderMaterial({ uniforms: { ...uniforms, swell: { value: Math.max(reach.x, reach.y, reach.z) * 0.010 } }, vertexShader: skinned.replace('varying vec3 vAt;', 'uniform float swell; varying vec3 vAt;').replace('#include <skinning_vertex>', 'transformed += normal * swell;\n  #include <skinning_vertex>'), fragmentShader: mantle, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }))
    m.bind(skin.skeleton, skin.bindMatrix); m.frustumCulled = false; m.renderOrder = -3.5; m.position.copy(skin.position); m.quaternion.copy(skin.quaternion); m.scale.copy(skin.scale)
    skin.parent!.add(m)
    return m
  })
  const nimbusMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { ...uniforms, tall: { value: 3.1 } }, vertexShader: nimbusAt, fragmentShader: nimbus, transparent: true, depthWrite: false, toneMapped: false }))
  nimbusMesh.position.set(-s * 0.35, 2.35, -0.6); nimbusMesh.frustumCulled = false; nimbusMesh.renderOrder = -5
  root.add(nimbusMesh)

  // How they were modelled: every bone unturned, so a place in the model is a sum of steps.
  const rest = Object.fromEntries(Object.entries(bones).map(([name, b]) => [name, b.position.clone()]))
  const { hips, chest, weapon } = bones, trunk = new THREE.Matrix4(), back = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), turn = new THREE.Quaternion(), held = new THREE.Matrix4()
  const grip = rest.hips.clone().add(rest.root ?? at).add(rest.chest).add(rest.weapon)
  const arms = ['R', 'L'].map((side) => {
    const upper = bones[`arm${side}`], fore = bones[`fore${side}`], a = rest[`fore${side}`].clone()
    // The hand sits this far along the grip from where the sword is held.
    const hand = hands[side as 'R' | 'L'].clone().multiply(new THREE.Vector3(s, 1, 1)).sub(rest.weapon).sub(rest.chest).sub(rest.hips).sub(rest.root ?? new THREE.Vector3())
    const b = hand.clone().add(rest.weapon).sub(rest[`arm${side}`]).sub(a)
    return { upper, fore, a, hand, la: a.length(), lb: b.length(), da: a.clone().normalize(), db: b.clone().normalize() }
  })
  const goal = new THREE.Vector3(), elbow = new THREE.Vector3(), way = new THREE.Vector3(), pole = new THREE.Vector3(), q = new THREE.Quaternion()
  const spin = (name: string, z: number, y = 0, x = 0) => bones[name]?.rotation.set(x, y * s, z * s)
  return {
    root, uniforms, shells,
    /** The mouth: 0 is shut, 1 is a battle cry. */
    cry(open: number) { for (const skin of skins) if (skin.morphTargetInfluences) skin.morphTargetInfluences[0] = open },
    /** `locked` is 1 while the blades are pressed together and 0 when drawn back; `push` is where they are pressed to; `gust` is the wind of the blow. */
    pose(t: number, locked: number, push: number, shake: number, gust: number) {
      const drawn = 1 - locked, breath = Math.sin(t * 1.1), gain = push * s
      hips.position.copy(rest.hips).add(at.set(s * (gain * 0.05 - drawn * 0.10), breath * 0.008 - drawn * 0.02, 0))
      spin('hips', -gain * 0.05 + drawn * 0.05); spin('chest', -gain * 0.06 + drawn * 0.16 + breath * 0.008, drawn * 0.22)
      spin('head', gain * 0.05 - drawn * 0.10 + shake * 0.02, Math.sin(t * 0.37) * 0.05 - drawn * 0.18, breath * 0.012)
      hips.updateMatrix(); chest.updateMatrix(); trunk.multiplyMatrices(hips.matrix, chest.matrix); back.copy(trunk).invert()
      // The sword goes where the fight wants it, and the arms follow.
      at.copy(grip).sub(rest.root ?? goal.set(0, 0, 0)).add(goal.set(push * 0.10 - s * drawn * 0.30, drawn * 0.34 + shake * 0.012, drawn * 0.10))
      turn.setFromAxisAngle(UP, s * (drawn * 0.62 + shake * 0.012))
      held.compose(at, turn, one).premultiply(back).decompose(weapon.position, weapon.quaternion, weapon.scale)
      for (const { upper, fore, a, hand, la, lb, da, db } of arms) {
        goal.copy(hand).applyQuaternion(weapon.quaternion).add(weapon.position).sub(upper.position)
        const far = Math.min(goal.length(), (la + lb) * 0.999), along = (la * la - lb * lb + far * far) / (2 * far), off = Math.sqrt(Math.max(0, la * la - along * along))
        way.copy(goal).normalize(); pole.copy(a).addScaledVector(way, -a.dot(way)).normalize()
        elbow.copy(way).multiplyScalar(along).addScaledVector(pole, off)
        upper.quaternion.setFromUnitVectors(da, way.copy(elbow).normalize())
        fore.quaternion.copy(q.copy(upper.quaternion).invert()).multiply(turn.setFromUnitVectors(db, way.copy(goal).sub(elbow).normalize()))
      }
      const beat = Math.sin(t * 0.75 + (dark ? 1.4 : 0)), late = Math.sin(t * 0.75 - 0.9 + (dark ? 1.4 : 0))
      spin('wingA0', beat * 0.07 - gust * 0.10 + drawn * 0.06, beat * 0.10); spin('wingA1', late * 0.07 - gust * 0.06, late * 0.12)
      spin('wingB0', beat * 0.055 - gust * 0.08 + drawn * 0.05, beat * 0.10); spin('wingB1', late * 0.06 - gust * 0.05, late * 0.12)
      for (const [name, [much, fast]] of Object.entries(LOOSE)) for (let i = 0; i < 3; i++) {
        const w = t * fast - i * 1.05 + much * 60, k = much * (1 + gust * 1.6) * (1 + i * 0.35)
        spin(`${name}${i}`, Math.sin(w) * k + Math.sin(w * 2.3 + 1) * k * 0.35 + gust * much * 0.8, Math.cos(w * 0.8) * k * 0.8)
      }
    },
  }
}
/** Where the two hands close round the grip, in the light one's model. */
const hands = { R: new THREE.Vector3(0.2802, 1.6138, 0.4200), L: new THREE.Vector3(0.4375, 1.7676, 0.4200) }

const FORKS = 18, BENDS = 12
/** Chance of its own, so the lightning never changes what anyone else in the sky is about to do. */
let turn = 0
const chance = () => rnd(turn = (turn + 1) % 9973, 5.3)
/** Lightning thrown out from the locked blades: gold towards the light one, violet towards the dark one. Each fork lives a moment and is born again elsewhere. */
function lightning() {
  const g = new THREE.BufferGeometry(), index: number[] = [], many = FORKS * (BENDS + 1) * 2
  const at = new THREE.BufferAttribute(new Float32Array(many * 3), 3), look = new THREE.BufferAttribute(new Float32Array(many * 3), 3)
  g.setAttribute('position', at); g.setAttribute('look', look)
  for (let b = 0; b < FORKS; b++) for (let i = 0; i < BENDS; i++) { const o = (b * (BENDS + 1) + i) * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  g.setIndex(index)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { fade: { value: 1 } }, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 look; varying vec3 v; void main(){ v = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float fade; varying vec3 v; void main(){
      float d = abs(v.x), core = smoothstep(.20, .04, d), glow = pow(max(0., 1. - d), 2.6);
      gl_FragColor = vec4((mix(vec3(.58, .20, 1.), vec3(1., .60, .18), v.z) * glow * .85 + vec3(1., .96, .98) * core) * v.y * fade, 1.); }`,
  }))
  m.frustumCulled = false; m.renderOrder = -3
  const life = Array.from({ length: FORKS }, () => ({ left: 0, long: 1, power: 0 })), path = Array.from({ length: BENDS + 1 }, () => [0, 0])
  const write = (b: number, reach: number) => {
    const gold = b % 2, child = b >= 12, p = at.array as Float32Array
    // Gold falls away to the left and low, violet climbs to the right.
    const a = (gold ? Math.PI * 1.08 : 0.12) + (chance() - 0.5) * 2.7, long = (child ? 0.45 : 1) * reach * (0.55 + chance() * 0.75)
    let y = 0, z = 0
    if (child) { const o = ((b - 12) * (BENDS + 1) + 3 + Math.floor(chance() * 5)) * 6; y = (p[o + 1] + p[o + 4]) / 2; z = (p[o + 2] + p[o + 5]) / 2 }
    let bend = a
    path.forEach((q, i) => { if (i) { bend += (chance() - 0.5) * 1.5 + (a - bend) * 0.45; z -= Math.cos(bend) * long / BENDS; y += Math.sin(bend) * long / BENDS } q[0] = y; q[1] = z })
    path.forEach(([py, pz], i) => {
      const [ny, nz] = path[Math.min(i + 1, BENDS)], [ly, lz] = path[Math.max(i - 1, 0)], d = Math.hypot(ny - ly, nz - lz) || 1, w = (child ? 0.9 : 1.5) * (1 - 0.75 * i / BENDS), sy = -(nz - lz) / d * w, sz = (ny - ly) / d * w, o = (b * (BENDS + 1) + i) * 2
      at.setXYZ(o, 2.5, py + sy, pz + sz); at.setXYZ(o + 1, 2.5, py - sy, pz - sz)
      life[b].power = child ? 0.7 : 1
      look.setXYZ(o, -1, 0, gold); look.setXYZ(o + 1, 1, 0, gold)
    })
  }
  return {
    mesh: m,
    /** `power` runs from 0, blades apart, through about .5 while they grind, to 1 and more at the blow. */
    step(delta: number, power: number, every: number) {
      life.forEach((l, b) => {
        l.left -= delta
        if (l.left <= 0) { l.long = l.left = 0.07 + chance() * 0.22; if (power > 0.05 && b % every === 0 && chance() < 0.35 + power * 0.6) write(b, 17 + power * 26); else l.power = 0 }
        const shine = l.power * Math.min(1.3, 0.35 + power) * (0.45 + 0.55 * Math.max(0, l.left / l.long)) * (0.75 + chance() * 0.25) * Math.min(1, power * 4)
        for (let i = 0; i <= BENDS; i++) { const o = (b * (BENDS + 1) + i) * 2, k = shine * (1 - 0.7 * (i / BENDS) ** 1.5); look.setY(o, k); look.setY(o + 1, k) }
      })
      at.needsUpdate = look.needsUpdate = true
    },
  }
}

/** Embers struck from the steel: they burst out, slow in the air and fall. */
function embers() {
  const many = 220, uniforms = { clock: { value: 0 }, power: { value: 0 }, since: { value: 9 }, fade: { value: 1 } }
  const g = quads(many, { seed: [4, (i) => [rnd(i, 1), rnd(i, 2), rnd(i, 3), i / many]] })
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 seed; uniform float clock, power, since; varying vec2 at; varying vec4 tint;
      vec2 fly(float t, float a, float v){ float slow = (1. - exp(-t * 1.5)) / 1.5; return vec2(cos(a), sin(a) * .9 + .25) * v * slow - vec2(0., 5.5 * t * t); }
      void main(){
        // The first two thirds are struck all the time, the rest only by the great blow.
        float great = step(.66, seed.w), span = mix(1.1, 2.6, seed.y), t = mix(mod(clock + seed.x * 9., span), since * mix(.8, 1.2, seed.x), great), k = t / span;
        float turn = floor((clock + seed.x * 9.) / span), a = 6.28318 * fract(seed.z + turn * .381 * (1. - great)), v = mix(16., 46., fract(seed.y * 7.3 + turn * .27)) * mix(1., 1.9, great);
        vec2 p = fly(t, a, v), q = fly(t + .035, a, v); vec2 d = q - p; float l = length(d); d = l > .001 ? d / l : vec2(1., 0.);
        float wide = mix(.22, .55, seed.x) * (1. - k * .5), alive = step(k, 1.) * mix(power, 1., great) * smoothstep(0., .04, k);
        vec2 c = p + (d * position.x * (l * 1.6 + wide * 2.) + vec2(-d.y, d.x) * position.y * wide * 2.) * alive;
        at = position.xy * 2.; tint = vec4(cos(a) < .12 ? vec3(1., .62, .20) : vec3(.74, .40, 1.), alive * (1. - k * k) * (.6 + .4 * sin(clock * 21. + seed.z * 40.)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(3. + (seed.x - .5) * 14. * k, c.y, -c.x, 1.);
      }`,
    fragmentShader: 'uniform float fade; varying vec2 at; varying vec4 tint; void main(){ float d = max(0., 1. - length(at)); gl_FragColor = vec4((tint.rgb * d * 1.5 + vec3(1., .95, .9) * d * d * d) * tint.a * fade, 1.); }',
  }))
  m.frustumCulled = false; m.renderOrder = -3
  return { mesh: m, uniforms }
}

/** The white star where the blades are locked, its glow on the air, and the ring of force that leaves a blow. */
function star() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 }, ring: { value: 0 }, clock: pulse }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 at; void main(){ at = position.xy * 2.; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * ${(118 * GREAT).toFixed(1)}; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying vec2 at; uniform float power, ring, clock; void main(){
      float r = length(at), a = atan(at.y, at.x); if (r > 1.) discard;
      float beams = pow(abs(sin(a * 5. + sin(clock * .7) * .5)), 26.) * .7 + pow(abs(sin(a * 8. - clock * .9 + 1.)), 40.) * .6;
      float core = exp(-r * 34.) * 2.4 + exp(-r * 11.) * .55 + exp(-r * 4.5) * .16, rays = beams * exp(-r * 10.) + (exp(-abs(at.y) * 110.) + exp(-abs(at.x) * 110.) * .8) * exp(-r * 6.);
      float d = r - ring * .92, wave = (exp(-d * d * 900.) + .35 * smoothstep(-.22, 0., d) * step(d, 0.)) * (1. - ring) * step(.001, ring);
      vec3 hue = mix(vec3(1., .70, .32), vec3(.64, .32, 1.), smoothstep(-.10, .10, at.x));
      gl_FragColor = vec4((mix(hue, vec3(1.), exp(-r * 20.)) * (core + rays) * power + hue * wave * .42) * smoothstep(1., .7, r), 1.); }`,
  }))
  m.frustumCulled = false; m.renderOrder = -2.9
  return m
}

/** The two titans arrive after the board, like everything that only adorns the sky. */
export function Titans() {
  const [pair, setPair] = useState<THREE.Object3D[]>()
  useEffect(() => { void afterBoard.then(() => Promise.all(['titan-light', 'titan-dark'].map((name) => loadFile(`characters/${name}.glb`)))).then((all) => setPair(all.map((g) => g.scene)), (e) => console.warn('Could not load the titans.', e)) }, [])
  return pair ? <Duel pair={pair} /> : null
}

function Duel({ pair }: { pair: THREE.Object3D[] }) {
  const things = useMemo(() => {
    const group = new THREE.Group(), stage = new THREE.Group(), pairs = pair.map((scene, i) => titan(scene, i === 1)), bolts = lightning(), fire = embers(), burst = star()
    // They were modelled for a viewer in the stadium: the light one at the left, both turned a little towards us.
    stage.rotation.y = Math.PI / 2
    stage.add(...pairs.map((p) => p.root))
    group.add(stage, bolts.mesh, fire.mesh, burst)
    group.position.copy(war.duel); group.scale.setScalar(GREAT)
    group.visible = false
    return { group, pairs, bolts, fire, burst }
  }, [pair])
  // Everything they need is prepared before they appear, so their arrival never stops the picture.
  const { gl, scene, camera } = useThree(), ready = useRef(false)
  useEffect(() => {
    const pictures = things.pairs.flatMap(({ uniforms }) => [uniforms.map, uniforms.bumps, uniforms.make].flatMap((u) => (u.value ? [u.value as THREE.Texture] : [])))
    settle(gl, pictures).then(() => gl.compileAsync(things.group, camera, scene)).catch(() => {}).then(() => { ready.current = true })
  }, [things, gl, scene, camera])
  const tools = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere(new THREE.Vector3(), 104 * GREAT) }), [])
  const last = useRef(-1), drawn = useRef(-1), frame = useRef(0), shown = useRef(0), ahead = useRef(0)
  useFrame(({ clock, camera }, delta) => {
    if (!ready.current) return
    // Asked to strike, they skip to just before the next blow.
    if (heavens.blow) { heavens.blow = false; ahead.current += (((0.37 - ((clock.elapsedTime + ahead.current) % ROUND) / ROUND) + 1) % 1) * ROUND }
    const { group, pairs, bolts, fire, burst } = things, quiet = calm(), step = Math.min(delta, 0.1), t = quiet ? ROUND * 0.7 : clock.elapsedTime + ahead.current
    heavens.clash *= Math.exp(-step * 2.2)
    shown.current = THREE.MathUtils.damp(shown.current, live.titans ? 1 : 0, 2.5, step)
    const k = (t % ROUND) / ROUND, round = Math.floor(t / ROUND)
    // Blade on blade nearly all the time; once in a round they tear free, draw back and fall on each other again.
    const locked = 1 - smoothstep(k, 0.24, 0.37) * (1 - smoothstep(k, 0.41, 0.455)), since = (k - 0.452) * ROUND
    tools.sphere.center.copy(war.duel).y -= 10 * GREAT
    tools.frustum.setFromProjectionMatrix(tools.matrix.multiplyMatrices(camera.projectionMatrix, tools.matrix.copy(camera.matrixWorld).invert()))
    group.visible = shown.current > 0.02 && tools.frustum.intersectsSphere(tools.sphere)
    // The air that the blades draw in before they fall.
    if (!quiet && live.titans && k > 0.3 && k < 0.36 && drawn.current !== round) { drawn.current = round; live.sky('titan-draw', war.duel, 0.8) }
    if (!quiet && live.titans && since > 0 && since < 1 && last.current !== round) { last.current = round; heavens.clash = 1; live.sky('titan-blow', war.duel) }
    if (!group.visible) return
    frame.current++
    const held = since > 0 ? Math.exp(-since * 0.9) : 0, shake = quiet ? 0 : (Math.sin(t * 23) * held + Math.sin(t * 31) * 0.10) * locked, gust = since > 0 ? Math.exp(-since * 0.8) * Math.min(1, since * 6) : 0
    // First one gives ground, then the other.
    const push = quiet ? 0 : (Math.sin(t * 0.83) * 0.7 + Math.sin(t * 0.37 + 2) * 0.3) * locked
    // The steel grinds unevenly, so the light of it never burns still.
    const flicker = quiet ? 0.6 : 0.62 + 0.20 * Math.sin(t * 13.7) * Math.sin(t * 5.1) + 0.18 * Math.sin(t * 29 + 1), press = smoothstep(locked, 0.96, 1), heat = press * (0.55 * flicker + 0.25) + heavens.clash * 1.5
    const shout = quiet ? 0.15 : Math.max(smoothstep(k, 0.37, 0.43) * (1 - smoothstep(k, 0.54, 0.68)), 0.14 + 0.22 * Math.max(0, Math.sin(t * 0.83)) * locked)
    pairs.forEach((p, i) => {
      p.uniforms.heat.value = heat; p.uniforms.fade.value = shown.current; p.uniforms.hit.value.set(0, 0, -push * 0.10 * STEP)
      p.uniforms.power.value = (i ? 0.42 : 0.44) + 0.08 * Math.sin(t * 0.6 + i * 2) + 0.35 * heavens.clash
      for (const shell of p.shells) shell.visible = live.level < 2
      p.cry(i ? Math.max(shout, 0.10 + 0.25 * Math.max(0, -Math.sin(t * 0.83)) * locked) : shout)
      // They move slowly enough that each needs a new pose only every other frame, except in the blow itself.
      if ((k > 0.38 && k < 0.6) || frame.current % 2 === i || frame.current < 4) p.pose(t + i * 1.9, locked, push, shake * (i ? -1 : 1), gust)
    })
    const z = -push * 0.10 * STEP
    bolts.mesh.position.z = fire.mesh.position.z = burst.position.z = z
    burst.position.x = 2
    const bright = quiet ? 0.42 : press * (0.38 + 0.22 * flicker) + heavens.clash * 0.9
    if (!quiet || frame.current < 3) bolts.step(quiet ? 1 : step, bright, live.level > 1 || quiet ? 2 : 1)
    ;(bolts.mesh.material as THREE.ShaderMaterial).uniforms.fade.value = shown.current
    fire.mesh.visible = !quiet && live.level < 3
    fire.uniforms.clock.value = t; fire.uniforms.power.value = press; fire.uniforms.since.value = since > 0 ? since : 9; fire.uniforms.fade.value = shown.current
    burst.material.uniforms.power.value = (press * (0.35 + 0.30 * flicker) + heavens.clash * 1.1) * shown.current
    burst.material.uniforms.ring.value = !quiet && since > 0 && since < 3.2 ? since / 3.2 : 0
  })
  return <primitive object={things.group} />
}
