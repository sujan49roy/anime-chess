import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { calm } from '../settings'
import type { Model } from './court'
import { pulse } from './materials'
import { heavens } from './Sky'
import { live } from './stage'

/**
 * The two who fight beyond the clouds: a god of dawn and a demon of dusk, as large as
 * weather. They wear the bodies of the two kings, carved from cloud, with their own
 * crowns, wings and blades. Nothing here runs while they are out of view.
 */
const TALL = 74
/** Where the blades meet. */
const MEET = new THREE.Vector3(-118, 46, 0)
/** Seconds between one great blow and the next. */
const ROUND = 13
const { smoothstep } = THREE.MathUtils

export const skinned = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
void main(){
  vUv = uv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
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
/** Cloud given a shape: broad light, a burning rim, and everything below the waist lost in the bank. */
export const flesh = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
uniform sampler2D map; uniform float dark, clash, detail, fade; uniform vec3 meet, tint;
void main(){
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), eye = normalize(cameraPosition - vAt), to = meet - vAt;
  float tone = mix(.62, dot(texture2D(map, vUv).rgb, vec3(.35, .5, .15)), detail);
  float l = dot(n, normalize(vec3(.45, .80, dark > .5 ? .25 : .10))), rim = pow(1. - abs(dot(n, eye)), 2.2), close = exp(-length(to) / 34.) * max(0., dot(n, normalize(to)) * .7 + .3);
  vec3 c;
  if (dark < .5) c = mix(vec3(.62, .46, .60), vec3(1., .93, .82), smoothstep(-.40, .60, l)) * (.66 + .42 * tone) + vec3(1., .82, .48) * rim * .55 + vec3(1., .74, .36) * close * (.25 + clash * 1.1);
  else c = mix(vec3(.050, .024, .095), vec3(.27, .15, .42), smoothstep(-.1, .8, l)) * (.75 + 1.3 * tone) + vec3(.62, .22, .95) * rim * .75 + vec3(.72, .34, 1.) * close * (.30 + clash * 1.2);
  // A god of fire or storm burns with its own colour from below.
  c += tint * (rim * .9 + smoothstep(34., -8., vAt.y) * .35);
  float lost = smoothstep(-12., 15., vAt.y + sin(vAt.z * .21) * 3. + sin(vAt.z * .53 + 1.) * 1.5);
  c = mix(c, dark < .5 ? vec3(.97, .88, .84) : vec3(.13, .055, .19), (1. - lost) * .85 + (dark < .5 ? .16 : .10));
  gl_FragColor = vec4(c, lost * .97 * fade);
}`

type V = [number, number, number]
export const tube = (pts: V[], r0: number, r1: number, seg = 18, sides = 6) => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, sides), p = g.attributes.position, c = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / (sides + 1)) / seg, w = r0 + (r1 - r0) * t; curve.getPointAt(t, c); p.setXYZ(i, c.x + (p.getX(i) - c.x) * w, c.y + (p.getY(i) - c.y) * w, c.z + (p.getZ(i) - c.z) * w) }
  g.computeVertexNormals()
  return g
}
export const uvFlat = (g: THREE.BufferGeometry, reach = 0) => { const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, reach ? uv.getX(i) * reach : 0, 0); return g.index ? g.toNonIndexed() : g }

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
/** A long blade of a feather with a raised spine, bending back towards its tip. */
function feather(long: number, wide: number) {
  const g = new THREE.PlaneGeometry(1, 1, 7, 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = p.getY(i) * 2; p.setXYZ(i, t * long, v * wide * Math.sqrt(Math.sin(Math.PI * Math.min(0.97, 0.1 + t * 0.9))) - t * t * long * 0.12, (1 - Math.abs(v)) * 0.55 - t * t * 1.5) }
  return g
}
/** One wing: a raised arm with fingers of bone or rows of long feathers. */
export function wing(side: number, dark: boolean) {
  const parts: THREE.BufferGeometry[] = []
  if (dark) {
    const tips: [number, number][] = [[35, 27], [41, 8], [37, -9], [27, -20], [15, -23]], joint: [number, number] = [18, 21], shape = new THREE.Shape()
    shape.moveTo(1, 3).quadraticCurveTo(8, 15, ...joint).lineTo(...tips[0])
    for (let i = 1; i < 5; i++) { const [a, b] = [tips[i - 1], tips[i]]; shape.quadraticCurveTo((a[0] + b[0]) / 2 - 6, (a[1] + b[1]) / 2 + 1, b[0], b[1]) }
    shape.quadraticCurveTo(8, -12, 2, -7).closePath()
    parts.push(new THREE.ShapeGeometry(shape, 8).toNonIndexed())
    for (const t of tips) parts.push(tube([[...joint, 0.3], [(joint[0] + t[0]) / 2 + 1.5, (joint[1] + t[1]) / 2 + 1.5, 0.8], [...t, 0]], 0.75, 0.12, 8, 5).toNonIndexed())
    parts.push(tube([[0, 2, 0], [9, 14, 1], [...joint, 0.4]], 1.7, 0.9, 8, 6).toNonIndexed())
  } else for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) {
    const t = i / 13, a = 1.2 - 2.2 * (1 - t), long = [38, 25, 14][row] * (0.6 + 0.4 * Math.sin(Math.PI * (0.2 + t * 0.55))), arm = [15, 12, 9][row] * Math.sin(t * Math.PI * 0.5)
    parts.push(feather(long, 1.75 - row * 0.15)
      .translate(0, 0, row * 1.1 + (i % 2) * 0.35).rotateZ(a).translate(arm * 0.8, arm * 0.7, 0).toNonIndexed())
  }
  const g = mergeGeometries(parts.map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }))!, p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); uv.setXY(i, Math.min(1.4, x / 34), 0); p.setXYZ(i, x * side, p.getY(i), p.getZ(i) - (x * x) / 90) }
  // The mirrored wing is drawn from both faces, so its winding does not matter.
  g.computeVertexNormals()
  return g
}
/** A blade as long as a street, burning along its edge. */
function blade(length: number) {
  const s = new THREE.Shape([[0, -1.25], [length * 0.86, -0.85], [length, 0], [length * 0.86, 0.85], [0, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)))
  const steel = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelThickness: 0.45, bevelSize: 0.4, bevelSegments: 1 }).translate(4, 0, -0.1)
  const hilt = mergeGeometries([tube([[3.6, -5.6, 0], [2.6, -2.6, 0], [3.4, 0, 0], [2.6, 2.6, 0], [3.6, 5.6, 0]], 0.75, 0.75, 14, 6), new THREE.CylinderGeometry(0.62, 0.62, 6.5, 8).rotateZ(Math.PI / 2), new THREE.SphereGeometry(1.15, 10, 8).translate(-3.6, 0, 0)].map((g) => uvFlat(g)))!
  return { steel, hilt }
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

function colossus({ scene, idle, height }: Model, dark: boolean) {
  const s = dark ? -1 : 1, root = new THREE.Group(), body = clone(scene), k = TALL / height
  root.position.set(-122, -26, s * 62)
  // Each faces the other, with the chest opened towards the arena.
  root.rotation.y = dark ? 0.62 : Math.PI - 0.62
  body.scale.setScalar(k)
  root.add(body)
  const uniforms = { map: { value: null as THREE.Texture | null }, dark: { value: dark ? 1 : 0 }, clash: { value: 0 }, detail: { value: 1 }, fade: { value: 1 }, meet: { value: MEET }, tint: { value: new THREE.Vector3() }, clock: pulse, sway: { value: 0 } }
  const skins: THREE.SkinnedMesh[] = [], bones: Record<string, THREE.Object3D> = {}
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o); bones[o.name] = o })
  for (const skin of skins) {
    uniforms.map.value = (skin.material as THREE.MeshStandardMaterial).map
    skin.material = new THREE.ShaderMaterial({ uniforms, vertexShader: skinned, fragmentShader: flesh, transparent: true, toneMapped: false, side: THREE.DoubleSide })
    skin.frustumCulled = false
  }
  const solid = (g: THREE.BufferGeometry, sway: number, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, detail: { value: 0 }, sway: { value: sway } }, vertexShader: still, fragmentShader: flesh, transparent: true, toneMapped: false, side: THREE.DoubleSide }))
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  const light = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  // Its own head-dress, wings and cloth, in world units around the head and the back.
  const crown = new THREE.Group(), back = new THREE.Group()
  root.add(crown, back)
  back.position.set(0, TALL * 0.70, -3.5)
  const wings = [-1, 1].map((side) => solid(wing(side, dark), dark ? 2.2 : 1.6, back))
  solid(mergeGeometries([streamer([4, 2, -1], [44, -14, -26], 15, 7), streamer([-4, 1, -1], [-42, -22, -22], 14, 5), streamer([0, -4, -3], [16, -32, -40], 17, 3)])!, 3.4, back)
  if (dark) {
    solid(mergeGeometries([-1, 1].flatMap((h) => [tube([[h * 2.6, 2, 0], [h * 7.5, 4.5, -1], [h * 9, 10, 0], [h * 6.5, 15.5, 2.5]], 1.5, 0.1, 16, 7), tube([[h * 2, 3.4, -1], [h * 4, 8, -3.5], [h * 3.4, 13, -5]], 1, 0.08, 12, 6), tube([[h * 1, 4, 1.6], [h * 1.4, 7, 2.2], [h * 1.1, 10, 1.6]], 0.6, 0.06, 8, 5)]).map((g) => uvFlat(g)))!, 0, crown)
    const eyes = new THREE.Mesh(mergeGeometries([-1, 1].map((h) => new THREE.SphereGeometry(0.42, 8, 6).scale(1.5, 0.6, 0.7).rotateZ(h * 0.35).translate(h * 1.25, 0.2, 3.5))), new THREE.MeshBasicMaterial({ color: '#e9a6ff', toneMapped: false }))
    crown.add(eyes)
  } else {
    const rays = Array.from({ length: 24 }, (_, i) => new THREE.ConeGeometry(0.34, i % 2 ? 4.5 : 8.5, 4).translate(0, 15.2 + (i % 2 ? 2.2 : 4.2), 0).rotateZ((i / 24) * Math.PI * 2))
    const halo = new THREE.Mesh(mergeGeometries([new THREE.TorusGeometry(13.2, 0.42, 6, 72), new THREE.TorusGeometry(10.6, 0.18, 5, 64), ...rays]), light('#ffd891', 0.85))
    halo.position.set(0, 2, -3.5)
    crown.add(halo)
  }
  // The blade is held apart from the hand's own bone, so it always points where the blow is going.
  const sword = new THREE.Group(), { steel, hilt } = blade(37)
  sword.add(new THREE.Mesh(steel, new THREE.MeshBasicMaterial({ color: dark ? '#c48bff' : '#fff0c4', toneMapped: false })))
  const aura = new THREE.Mesh(steel.clone().scale(1.02, 2.3, 2.4), light(dark ? '#7a2cff' : '#ff9a3a', 0.4))
  sword.add(aura)
  solid(uvFlat(hilt), 0, sword)
  root.add(sword)
  const mixer = new THREE.AnimationMixer(body), rest = mixer.clipAction(idle)
  rest.play()
  // The arm nearer to the arena carries the blade, so it is never hidden by the body.
  const near = dark ? 'L' : 'R', off = dark ? 'R' : 'L', want = new THREE.Vector3(), hand = new THREE.Vector3(), tip = new THREE.Vector3(), x = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion()
  bones.weapon?.scale.setScalar(0.0001)
  return {
    root, crown, wings, uniforms, aura,
    /** `swing` runs from 0, drawn back, to 1, blades locked. */
    pose(time: number, swing: number, shake: number) {
      rest.time = time % idle.duration
      mixer.update(0)
      bones.weapon?.scale.setScalar(0.0001)
      root.updateMatrixWorld(true)
      const lean = 0.10 + swing * 0.20
      bones.spine.rotateX(lean); bones.head.rotateX(-lean * 0.6)
      bones.spine.updateMatrixWorld(true)
      // Drawn back the hand is high; in the blow it drives in towards the meeting point.
      want.set(MEET.x + 6, MEET.y - 7 + (1 - swing) * 15 + shake, s * (31 + (1 - swing) * 17))
      const upper = bones[`upperArm${near}`], fore = bones[`foreArm${near}`], fist = bones[`hand${near}`]
      upper.getWorldPosition(hand)
      const elbow = hand.clone().lerp(want, 0.5).add(tip.set(5, -7 + (1 - swing) * 5, s * 3))
      aim(upper, fore, elbow); aim(fore, fist, want)
      // The other hand is thrown back for balance.
      tip.set(-112, 22 + swing * 7, s * 88)
      aim(bones[`upperArm${off}`], bones[`foreArm${off}`], tip); tip.set(-104, 33 + swing * 5, s * 96); aim(bones[`foreArm${off}`], bones[`hand${off}`], tip)
      fist.getWorldPosition(hand)
      // From overhead the point sweeps down until both edges cross just past the middle.
      tip.set(MEET.x, MEET.y + (1 - swing) * 34 + shake * 0.6, -s * 2 + s * (1 - swing) * 18).sub(hand).normalize()
      q.setFromUnitVectors(x, tip)
      sword.position.copy(root.worldToLocal(hand))
      sword.quaternion.copy(root.quaternion).invert().multiply(q)
      bones.head.getWorldPosition(hand)
      crown.position.copy(root.worldToLocal(hand)).add(tip.set(0, TALL * 0.075, 0))
      const beat = Math.sin(time * 0.8 + (dark ? 1 : 0)) * 0.10 + swing * 0.16
      wings[0].rotation.set(0.1, 0.35 + beat, 0.06); wings[1].rotation.set(0.1, -0.35 - beat, -0.06)
    },
  }
}

const BRANCHES = 7, BENDS = 10
/** Forks of lightning thrown out from the crossed blades, all in one ribbon mesh. */
function forks() {
  const g = new THREE.BufferGeometry(), index: number[] = []
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BRANCHES * (BENDS + 1) * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BRANCHES * (BENDS + 1) * 6), 3))
  for (let b = 0; b < BRANCHES; b++) for (let i = 0; i < BENDS; i++) { const o = (b * (BENDS + 1) + i) * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  g.setIndex(index)
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }))
  m.frustumCulled = false
  m.renderOrder = 4
  const strike = () => {
    const p = g.attributes.position.array as Float32Array, c = g.attributes.color.array as Float32Array
    for (let b = 0; b < BRANCHES; b++) {
      const a = (b / BRANCHES) * Math.PI * 2 + Math.random() * 0.7, long = 26 + Math.random() * 34, dz = Math.cos(a) * long, dy = Math.sin(a) * long * 0.72 + 6, k = dz > 0 ? [1, 0.78, 0.4] : [0.72, 0.42, 1]
      let y = 0, z = 0
      for (let i = 0; i <= BENDS; i++) {
        const t = i / BENDS, w = 0.75 * (1 - t) + 0.05, o = (b * (BENDS + 1) + i) * 6
        if (i) { y = dy * t + (Math.random() - 0.5) * 7; z = dz * t + (Math.random() - 0.5) * 7 }
        p.set([MEET.x, MEET.y + y - Math.cos(a) * w, MEET.z + z + Math.sin(a) * w, MEET.x, MEET.y + y + Math.cos(a) * w, MEET.z + z - Math.sin(a) * w], o)
        for (let v = 0; v < 6; v++) c[o + v] = k[v % 3] * (1 - t * 0.6)
      }
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true
  }
  return { mesh: m, strike }
}

export function Titans({ light, dark }: { light: Model; dark: Model }) {
  const things = useMemo(() => {
    const group = new THREE.Group(), god = colossus(light, false), demon = colossus(dark, true), bolts = forks()
    // The spark where the blades cross, and the ring of force that leaves it.
    const burst = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { power: { value: 0 }, ring: { value: 0 }, clock: pulse }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 at; void main(){ at = position.xy * 2.; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * 150.; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 at; uniform float power, ring, clock; void main(){
        float r = length(at), a = atan(at.y, at.x); if (r > 1.) discard;
        float core = exp(-r * 30.) * 1.6 + exp(-r * 9.) * .5, star = (exp(-abs(at.y) * 90.) + exp(-abs(at.x) * 90.) * .7) * exp(-r * 5.5) + pow(abs(sin(a * 4. + .6)), 60.) * exp(-r * 13.) * .7;
        float d = r - ring * .92, wave = (exp(-d * d * 900.) + .35 * smoothstep(-.22, 0., d) * step(d, 0.)) * (1. - ring) * step(.001, ring);
        vec3 hue = mix(vec3(1., .78, .42), vec3(.68, .38, 1.), smoothstep(-.02, .02, at.x));
        gl_FragColor = vec4(mix(hue, vec3(1.), exp(-r * 22.)) * (core + star) * power + hue * wave * .42, 1.); }`,
    }))
    burst.position.copy(MEET); burst.frustumCulled = false; burst.renderOrder = 4
    group.add(god.root, demon.root, bolts.mesh, burst)
    return { group, god, demon, bolts, burst }
  }, [light, dark])
  const tools = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere(MEET.clone().setY(20), 92) }), [])
  const last = useRef(-1), frame = useRef(0), shown = useRef(1), ahead = useRef(0)
  useFrame(({ clock, camera }, delta) => {
    // Asked to strike, they skip to just before the next blow.
    if (heavens.blow) { heavens.blow = false; ahead.current += (((0.42 - ((clock.elapsedTime + ahead.current) % ROUND) / ROUND) + 1) % 1) * ROUND }
    const { group, god, demon, bolts, burst } = things, quiet = calm(), t = quiet ? ROUND * 0.6 : clock.elapsedTime + ahead.current
    heavens.clash *= Math.exp(-Math.min(delta, 0.1) * 2.2)
    shown.current = THREE.MathUtils.damp(shown.current, live.titans ? 1 : 0, 2.5, Math.min(delta, 0.1))
    const k = (t % ROUND) / ROUND, round = Math.floor(t / ROUND)
    // One slow draw back, one fall, and a long struggle with the blades locked.
    const swing = 1 - smoothstep(k, 0.08, 0.34) * (1 - smoothstep(k, 0.40, 0.46)), since = (k - 0.455) * ROUND
    tools.frustum.setFromProjectionMatrix(tools.matrix.multiplyMatrices(camera.projectionMatrix, tools.matrix.copy(camera.matrixWorld).invert()))
    group.visible = shown.current > 0.02 && tools.frustum.intersectsSphere(tools.sphere)
    if (!quiet && live.titans && since > 0 && since < 1 && last.current !== round) {
      last.current = round
      heavens.clash = 1
      bolts.strike()
    }
    if (!group.visible) return
    const held = since > 0 ? Math.exp(-since * 0.9) : 0, shake = quiet ? 0 : Math.sin(t * 23) * held * 0.7
    for (const g of [god, demon]) { g.uniforms.clash.value = heavens.clash; g.uniforms.fade.value = shown.current; g.aura.material.opacity = (0.32 + 0.4 * heavens.clash) * shown.current }
    // They move slowly enough that each needs a new pose only every other frame, except in the blow itself.
    frame.current++
    const quick = k > 0.38 && k < 0.6
    if (quick || frame.current % 2 === 0 || frame.current < 4) god.pose(t, swing, shake)
    if (quick || frame.current % 2 === 1 || frame.current < 4) demon.pose(t + 1.9, swing, -shake)
    bolts.mesh.visible = !quiet && since > 0 && since < 1.1
    bolts.mesh.material.opacity = Math.max(0, 1 - since / 1.1) ** 1.6 * shown.current
    burst.material.uniforms.power.value = (swing > 0.97 ? 0.5 + 0.12 * Math.sin(t * 9) : 0.02) * shown.current + heavens.clash * 1.3
    burst.material.uniforms.ring.value = !quiet && since > 0 && since < 3.2 ? since / 3.2 : 0
  })
  return <primitive object={things.group} />
}
