import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { loadFile } from './gltf'
import { useStore } from '../store'
import { block, FLOOR, instances, merge } from './Arena'
import { crystal, pulse, weather } from './materials'
import { setFar } from './far'
import { live } from './stage'

/**
 * Three things from the story, each a part of its own so a scene can place or hide it:
 * `astralCrown()`, `crystalPrison()` and the two `children()` it holds.
 */

const TAU = Math.PI * 2
const glow = (inner: string, outer: string) => {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, inner); r.addColorStop(0.3, outer); r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })
}

/** The forbidden crown: eight points, and sixty-four gems that mirror the squares of the board. */
export function astralCrown() {
  const group = new THREE.Group(), gold = weather(new THREE.MeshStandardMaterial({ color: '#f6d594', emissive: '#a8651c', emissiveIntensity: 0.32, roughness: 0.22, metalness: 1, envMapIntensity: 1.9 }), { carving: 'gold', scale: 0.5, haze: 0.2 })
  const R = 3.2, wall = new THREE.CylinderGeometry(R * 1.1, R, 1, 96, 6, true), p = wall.attributes.position
  // The rim rises into eight points with smaller ones between them.
  const rise = (a: number) => { const k = Math.abs(((a / TAU) * 8) % 1 - 0.5) * 2, m = Math.abs(((a / TAU) * 16) % 1 - 0.5) * 2; return 1.25 + 2.3 * Math.pow(k, 3.2) + 0.75 * Math.pow(1 - m, 4) * (1 - k) }
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)) + TAU, t = p.getY(i) + 0.5, h = rise(a), w = 1 + 0.045 * t * h * t; p.setXYZ(i, p.getX(i) * w, t * h, p.getZ(i) * w) }
  wall.computeVertexNormals()
  const inner = wall.clone().scale(0.965, 1, 0.965), n = inner.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  const idx = inner.index!.array; for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
  const tips = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU, r = R * 1.1 * 1.17; return new THREE.SphereGeometry(0.17, 10, 8).translate(Math.cos(a) * r, 3.72, Math.sin(a) * r) })
  const shell = new THREE.Mesh(merge([wall, inner, new THREE.TorusGeometry(R * 1.01, 0.13, 8, 72).rotateX(Math.PI / 2).translate(0, 0.06, 0), new THREE.TorusGeometry(R * 1.055, 0.09, 8, 72).rotateX(Math.PI / 2).translate(0, 1.12, 0), ...tips]), gold)
  group.add(shell)
  // Four rows of sixteen: the board's files wrap round the crown twice.
  const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.155).scale(1, 1.35, 0.6), new THREE.MeshBasicMaterial({ toneMapped: false }), 64), o = new THREE.Object3D()
  for (let i = 0; i < 64; i++) { const row = i >> 4, a = ((i % 16) / 16) * TAU + (row % 2) * (TAU / 32), y = [0.36, 0.62, 0.87, 1.4][row], r = R * (1.02 + y * 0.055) + 0.1; o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.rotation.set(0, -a + Math.PI / 2, 0); o.scale.setScalar(row === 3 ? 1.35 : 0.8); o.updateMatrix(); gems.setMatrixAt(i, o.matrix); gems.setColorAt(i, new THREE.Color('#fff')) }
  group.add(gems)
  const aura = new THREE.Sprite(glow('rgba(255,238,196,.62)', 'rgba(255,196,110,.20)'))
  aura.scale.setScalar(17); aura.position.y = 1.4
  group.add(aura)
  // A faint fall of light from the crown to the board it rules.
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, 5.6, 1, 40, 1, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({
    uniforms: { clock: pulse }, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying float f; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * vec3(normal.x, 0., normal.z)); vec4 at = modelViewMatrix * vec4(position, 1.); f = abs(dot(n, normalize(at.xyz))); gl_Position = projectionMatrix * at; }',
    fragmentShader: 'uniform float clock; varying vec2 vUv; varying float f; void main(){ float s = .55 + .45 * sin(vUv.x * 75. + sin(clock * .4 + vUv.x * 12.) * 2.); gl_FragColor = vec4(vec3(1., .84, .52) * pow(vUv.y, 1.6) * f * f * s * .15, 1.); }',
  }))
  beam.renderOrder = 4
  group.add(beam)
  const tint = { w: new THREE.Color(1, 0.82, 0.4), b: new THREE.Color(0.62, 0.22, 1), none: new THREE.Color(0.3, 0.42, 0.78) }
  return {
    group, beam, aura,
    /** Lights each gem by who holds its square: gold for White, violet for Black, a quiet blue for nobody. */
    hold(pieces: { square: string | null | undefined; color: 'w' | 'b' }[]) {
      for (let i = 0; i < 64; i++) gems.setColorAt(i, tint.none)
      for (const q of pieces) if (q.square) gems.setColorAt((q.square.charCodeAt(0) - 97) + (+q.square[1] - 1) * 8, tint[q.color])
      gems.instanceColor!.needsUpdate = true
    },
  }
}

/** The palette colours that a face is drawn with, and how many there are. */
const LIPS = 29, BROWS = 14, PALETTE = 44
/** Draws the corners of a smile down and draws its brows up in the middle, as in someone who begs. */
function sadden(skin: THREE.SkinnedMesh) {
  const { position, uv } = skin.geometry.attributes, inward = skin.skeleton.boneInverses[skin.skeleton.bones.findIndex((b) => b.name === 'head')], outward = inward.clone().invert()
  const at = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3), p = new THREE.Vector3(), lips: [number, THREE.Vector3][] = [], brows: [number, THREE.Vector3][] = []
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i); at.setXYZ(i, p.x, p.y, p.z)
    const slot = Math.floor(uv.getX(i) * PALETTE)
    if (slot !== LIPS && slot !== BROWS) continue
    p.applyMatrix4(inward)
    if (slot === LIPS) lips.push([i, p.clone()])
    else if (p.z > 0.05 && Math.abs(p.x) > 0.013 && Math.abs(p.x) < 0.073 && p.y > 0.106 && p.y < 0.138) brows.push([i, p.clone()])
  }
  const put = (i: number, q: THREE.Vector3) => { q.applyMatrix4(outward); at.setXYZ(i, q.x, q.y, q.z) }
  for (const [i, q] of lips) { q.y += 0.003 - 0.014 * (q.x / 0.022) ** 2; q.z += 0.002; put(i, q) }
  for (const [i, q] of brows) { const out = THREE.MathUtils.clamp((Math.abs(q.x) - 0.016) / 0.05, 0, 1); q.y += 0.011 - 0.019 * out; q.z += 0.0015; put(i, q) }
  skin.geometry = skin.geometry.clone().setAttribute('position', at)
}

/** Seconds that they hold one pose of despair before they turn to the other. */
const PLEADS = 5.5
/** William and Alice, small and frightened: they sob, bow their heads and stretch out their hands for help. Feet at y = 0, William about 1.4 tall. They join the group once loaded. */
export function children() {
  interface Child { mixer: THREE.AnimationMixer; poses: THREE.AnimationAction[]; now: number; head: THREE.Object3D; chest: THREE.Object3D; rest: THREE.Quaternion[]; drops: THREE.Mesh[]; own: number }
  const group = new THREE.Group(), all: Child[] = []
  const drop = new THREE.SphereGeometry(0.0036, 8, 6).scale(1, 1.8, 0.7), wet = new THREE.MeshBasicMaterial({ color: '#cfe9ff', toneMapped: false })
  let time = 0
  const child = async (name: string, motions: string[], x: number, z: number, turn: number) => {
    const { scene, animations } = await loadFile(`story/${name}.glb`), mixer = new THREE.AnimationMixer(scene)
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      // Pale and without joy, but lit from within the cage, so that their faces show through the crystal.
      const m = o.material as THREE.MeshStandardMaterial
      m.color.set('#b4b6d6'); m.emissive = new THREE.Color('#aab0e0'); m.emissiveMap = m.map; m.emissiveIntensity = 0.38; m.needsUpdate = true
      if (o instanceof THREE.SkinnedMesh) sadden(o)
    })
    scene.position.set(x, 0, z); scene.rotation.y = turn
    const poses = motions.map((motion) => { const a = mixer.clipAction(THREE.AnimationClip.findByName(animations, motion)!).setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; return a })
    const head = scene.getObjectByName('head')!, chest = scene.getObjectByName('chest')!
    const drops = Array.from({ length: 4 }, () => { const d = new THREE.Mesh(drop, wet); head.add(d); return d })
    poses[0].play()
    all.push({ mixer, poses, now: 0, head, chest, rest: [head.quaternion.clone(), chest.quaternion.clone()], drops, own: all.length * 1.9 })
    group.add(scene)
  }
  Promise.all([child('william', ['reach', 'shield'], -0.22, 0.14, 0.12), child('alice', ['cower', 'reach'], 0.24, -0.06, -0.25)]).catch((e) => console.warn('Could not load the children.', e))
  /** Moves them on by so many seconds. */
  const move = (delta: number) => {
    time += delta
    for (const c of all) {
      const t = time + c.own, now = Math.floor(t / PLEADS) % c.poses.length
      if (now !== c.now) { c.poses[now].reset().play(); c.poses[c.now].crossFadeTo(c.poses[now], 0.9, false); c.now = now }
      // The mixer writes only what has changed, so the sobs of the last frame are taken back first.
      c.head.quaternion.copy(c.rest[0]); c.chest.quaternion.copy(c.rest[1])
      c.mixer.update(delta)
      c.rest[0].copy(c.head.quaternion); c.rest[1].copy(c.chest.quaternion)
      const sob = Math.abs(Math.sin(t * 6.4)) * (0.5 + 0.5 * Math.sin(t * 1.3)), sway = Math.sin(t * 0.9)
      c.head.rotateX(0.1 + 0.06 * sob - 0.12 * Math.max(0, sway)); c.head.rotateZ(0.07 * sway); c.chest.rotateX(0.05 + 0.035 * sob)
      for (const [i, d] of c.drops.entries()) { const u = (t * 0.45 + i * 0.27) % 1; d.position.set((i % 2 ? 1 : -1) * (0.04 + 0.008 * u), 0.086 - 0.055 * u * u, 0.079 - 0.006 * u); d.scale.setScalar(Math.min(1, u * 6) * Math.min(1, (1 - u) * 8) + 1e-3) }
    }
  }
  let posed = 0
  return { group, move, /** Holds them still in their first pose of despair. */ still: () => { if (posed < all.length) { posed = all.length; move(0); for (const c of all) c.poses[c.now].time = c.poses[c.now].getClip().duration; move(0) } } }
}

/** The protected cage: a shell of clear glass in a bed of violet crystal. The crystals stay low, but for a few behind (-Z), so whoever is inside can be seen. */
export function crystalPrison() {
  const group = new THREE.Group(), spike = (h: number, r: number) => merge([new THREE.CylinderGeometry(r * 0.8, r, h * 0.7, 6).translate(0, h * 0.35, 0), new THREE.ConeGeometry(r * 0.8, h * 0.3, 6).translate(0, h * 0.85, 0)])
  const ring: THREE.BufferGeometry[] = []
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, back = Math.max(0, -Math.sin(a) - 0.55) / 0.45, h = 0.75 + ((i * 7) % 5) * 0.09 + back * 2; ring.push(spike(h, 0.26 + back * 0.08).rotateX(0.5).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 1.85, -0.5, Math.sin(a) * 1.85)) }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3, h = 1.6 + ((i * 5) % 4) * 0.65; ring.push(spike(h, 0.42).rotateX(Math.PI * 0.86).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 0.95, -0.35, Math.sin(a) * 0.95)) }
  group.add(new THREE.Mesh(merge([...ring, new THREE.CylinderGeometry(1.75, 1.1, 0.55, 9).translate(0, -0.3, 0)]), crystal('#9a5cff', '#7a1fe0')))
  const gold = new THREE.MeshStandardMaterial({ color: '#e6bd76', roughness: 0.28, metalness: 1, envMapIntensity: 1.4 })
  const bars = Array.from({ length: 4 }, (_, i) => new THREE.TorusGeometry(2.02, 0.045, 5, 40, Math.PI).rotateY((i / 4) * Math.PI).scale(1, 1.42, 1))
  group.add(new THREE.Mesh(merge([...bars, new THREE.TorusGeometry(2.02, 0.09, 6, 44).rotateX(Math.PI / 2), new THREE.OctahedronGeometry(0.3).scale(1, 1.6, 1).translate(0, 3.15, 0)]), gold))
  const shell = new THREE.ShaderMaterial({
    uniforms: { clock: pulse, alarm: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 n, e, p; void main(){ p = position; vec4 at = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -at.xyz; gl_Position = projectionMatrix * at; }',
    fragmentShader: `uniform float clock, alarm; varying vec3 n, e, p; void main(){ float r = 1. - abs(dot(normalize(n), normalize(e))); float sheen = smoothstep(.93, 1., sin(p.y * 1.6 + p.x * 1.1 - clock * .5));
      float beat = alarm * (.5 + .5 * sin(clock * 5.)); gl_FragColor = vec4(mix(mix(vec3(.66, .52, 1.), vec3(1.), r * r), vec3(1., .35, .55), beat * .6), .10 + .60 * pow(r, 2.) + sheen * .16 + beat * .18); }`,
  })
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.95, 32, 20, 0, TAU, 0, Math.PI / 2).scale(1, 1.42, 1), shell)
  glass.renderOrder = 3
  group.add(glass)
  const aura = new THREE.Sprite(glow('rgba(214,180,255,.55)', 'rgba(140,80,255,.20)'))
  aura.scale.setScalar(9); aura.position.y = 1
  group.add(aura)
  return { group, aura, alarm: shell.uniforms.alarm as { value: number } }
}

/** The far left corner of the arena as each player sees it, between the end of the seats and the open side. */
const CORNER = { w: new THREE.Vector3(-6.6, FLOOR, -10.4), b: new THREE.Vector3(6.6, FLOOR, 10.4) }
const PLINTH = 0.36
/** How large the cage is, how high it stands over its plinth in its own measure, and how wide the plinth is. */
const STANDS = 0.8, FOOT = 0.57, BROAD = 0.88

/** Six golden claws that hold the cage down on its plinth. */
function claws() {
  const from = new THREE.Vector3(2.02, 0.02, 0), to = new THREE.Vector3(2.44, -FOOT, 0), arm = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, new THREE.Vector3(2.62, 0.08, 0), to), 12, 0.075, 6)
  const one = [arm, block(0.42, 0.1, 0.34, 0.03).translate(to.x, -FOOT + 0.05, 0), new THREE.SphereGeometry(0.13, 10, 8).translate(from.x, from.y, 0)]
  return new THREE.Mesh(merge(Array.from({ length: 6 }, (_, i) => one.map((g) => g.clone().rotateY(((i + 0.5) / 6) * TAU))).flat()), new THREE.MeshStandardMaterial({ color: '#e6bd76', roughness: 0.28, metalness: 1, envMapIntensity: 1.4 }))
}

/** A low round plinth in both corners. The cage stands on the one its viewer can see. */
function plinths() {
  const group = new THREE.Group(), spots = Object.values(CORNER).map((c) => new THREE.Matrix4().makeScale(BROAD, 1, BROAD).setPosition(c))
  const marble = new THREE.MeshPhysicalMaterial({ color: '#4a2f55', roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.1 }), gold = new THREE.MeshStandardMaterial({ color: '#e6bd76', roughness: 0.3, metalness: 1, envMapIntensity: 1.3 })
  group.add(instances(merge([new THREE.CylinderGeometry(2.62, 2.7, 0.18, 40).translate(0, 0.09, 0), new THREE.CylinderGeometry(2.36, 2.42, PLINTH - 0.18, 40).translate(0, 0.09 + PLINTH / 2, 0)]), marble, spots))
  const studs = Array.from({ length: 8 }, (_, i) => block(0.2, 0.09, 0.08, 0.02).translate(0, 0.27, 2.41).rotateY((i / 8) * TAU))
  group.add(instances(merge([new THREE.TorusGeometry(2.63, 0.04, 6, 56).rotateX(Math.PI / 2).translate(0, 0.18, 0), new THREE.TorusGeometry(2.37, 0.045, 6, 56).rotateX(Math.PI / 2).translate(0, PLINTH, 0), ...studs]), gold, spots, false))
  return group
}

/** Where they are while a match is played: the crown over the middle, the prison in a corner of the arena floor. */
export function Relics() {
  const { crown, prison, kids, stands } = useMemo(() => {
    const crown = astralCrown(), prison = crystalPrison(), kids = children()
    crown.group.scale.setScalar(1.3)
    crown.beam.scale.set(1.1, 21, 1.1)
    kids.group.scale.setScalar(1.3)
    kids.group.position.y = -0.03
    prison.group.add(kids.group, claws())
    return { crown, prison, kids, stands: plinths() }
  }, [])
  const seen = useRef<unknown>(null), side = useRef<'w' | 'b'>('w'), here = useRef(1)
  const small = useRef(false)
  useFrame(({ clock, camera }, delta) => {
    // From out in the sky the two are drawn with far fewer faces.
    const far = camera.position.distanceTo(live.prison) > 60
    if (far !== small.current) { small.current = far; kids.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) setFar(o as THREE.Mesh, far, 48) }) }
    if (calm()) kids.still(); else kids.move(Math.min(delta, 0.1))
    const t = calm() ? 0 : clock.elapsedTime, { pieces, check, result, view } = useStore.getState()
    if (seen.current !== pieces) { seen.current = pieces; crown.hold(pieces) }
    crown.group.visible = live.relics
    prison.group.visible = live.relics
    crown.group.position.set(0, 28 + Math.sin(t * 0.5) * 0.45, 0)
    crown.group.rotation.set(Math.sin(t * 0.3) * 0.05, t * 0.12, Math.cos(t * 0.26) * 0.05)
    // Too close to the board the beam would only veil it.
    crown.beam.visible = live.distance > 30 && live.level < 2
    // When the viewer changes sides the cage fades from one corner and forms again in the other.
    here.current = calm() ? 1 : THREE.MathUtils.clamp(here.current + (side.current === view ? 1 : -1) * Math.min(delta, 0.1) * 2, 0, 1)
    if (calm() || !here.current) side.current = view
    const corner = CORNER[side.current], { position, rotation, scale } = prison.group
    // It never leaves its plinth, from wherever it is seen.
    scale.setScalar(Math.max(1e-3, STANDS * here.current))
    position.set(corner.x, corner.y + PLINTH + FOOT * STANDS, corner.z)
    rotation.y = Math.atan2(-corner.x, -corner.z)
    // They look out at their own player's seat, whoever watches from elsewhere.
    kids.group.rotation.y = Math.atan2(-corner.x, -Math.sign(corner.z) * 11 - corner.z) - rotation.y
    const turn = Math.atan2(camera.position.x - position.x, camera.position.z - position.z) - rotation.y
    live.prison.copy(position)
    // The glow stays behind them, so it never veils their faces.
    prison.aura.position.set(-Math.sin(turn) * 2.2, 1.1, -Math.cos(turn) * 2.2)
    // A low view turned all the way round passes through this corner; the cage makes way for it.
    if (camera.position.distanceTo(position) < 3.6 * STANDS) prison.group.visible = false
    // The cage answers a check, without ever touching the children.
    prison.alarm.value += ((check && !result ? 1 : 0) - prison.alarm.value) * 0.06
  })
  return <><primitive object={crown.group} /><primitive object={prison.group} /><primitive object={stands} /></>
}
