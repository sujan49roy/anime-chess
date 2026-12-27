import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { loadFile } from './gltf'
import { useStore } from '../store'
import { merge } from './Arena'
import { crystal, pulse, weather } from './materials'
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

/** William shielding Alice, as they are in the story; feet at y = 0, William about 1.4 tall. They join the group once loaded. */
export function children() {
  const group = new THREE.Group(), mixers: THREE.AnimationMixer[] = []
  const child = async (name: string, motion: string, x: number, z: number, turn: number) => {
    const { scene, animations } = await loadFile(`story/${name}.glb`), mixer = new THREE.AnimationMixer(scene), clip = THREE.AnimationClip.findByName(animations, motion) ?? animations[0]
    if (clip) mixer.clipAction(clip).play()
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      // Lit softly from within the cage, so their faces show through the crystal.
      const m = o.material as THREE.MeshStandardMaterial
      m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.45; m.needsUpdate = true
    })
    scene.position.set(x, 0, z); scene.rotation.y = turn
    mixers.push(mixer); group.add(scene)
  }
  Promise.all([child('william', 'shield', -0.2, 0.16, 0.15), child('alice', 'cower', 0.24, -0.12, -0.3)]).catch((e) => console.warn('Could not load the children.', e))
  return { group, move: (delta: number) => { for (const m of mixers) m.update(delta) } }
}

/** The protected cage: a cluster of violet crystal round a shell of clear glass, floating on its own. */
export function crystalPrison() {
  const group = new THREE.Group(), spike = (h: number, r: number) => merge([new THREE.CylinderGeometry(r * 0.8, r, h * 0.7, 6).translate(0, h * 0.35, 0), new THREE.ConeGeometry(r * 0.8, h * 0.3, 6).translate(0, h * 0.85, 0)])
  const ring: THREE.BufferGeometry[] = []
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, h = 1.7 + ((i * 7) % 5) * 0.42; ring.push(spike(h, 0.3).rotateX(0.42).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 1.75, -0.55, Math.sin(a) * 1.75)) }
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
  aura.scale.setScalar(10); aura.position.y = 1
  group.add(aura)
  return { group, alarm: shell.uniforms.alarm as { value: number } }
}

/** Where they hang while a match is played: the crown over the middle, the prison well outside the board. */
export function Relics() {
  const { crown, prison, kids } = useMemo(() => {
    const crown = astralCrown(), prison = crystalPrison(), kids = children()
    crown.group.scale.setScalar(1.3)
    crown.beam.scale.set(1.1, 21, 1.1)
    kids.group.scale.setScalar(1.35)
    prison.group.add(kids.group)
    prison.group.scale.setScalar(1.7)
    return { crown, prison, kids }
  }, [])
  const seen = useRef<unknown>(null)
  useFrame(({ clock, camera }, delta) => {
    if (!calm()) kids.move(Math.min(delta, 0.1))
    const t = calm() ? 0 : clock.elapsedTime, { pieces, check, result } = useStore.getState()
    if (seen.current !== pieces) { seen.current = pieces; crown.hold(pieces) }
    crown.group.visible = live.relics
    prison.group.visible = live.relics
    crown.group.position.set(0, 28 + Math.sin(t * 0.5) * 0.45, 0)
    crown.group.rotation.set(Math.sin(t * 0.3) * 0.05, t * 0.12, Math.cos(t * 0.26) * 0.05)
    // Too close to the board the beam would only veil it.
    crown.beam.visible = live.distance > 30 && live.level < 2
    prison.group.position.set(-23.5, 15.5 + Math.sin(t * 0.42 + 1) * 0.6, 0)
    prison.group.rotation.y = Math.PI / 2 + Math.sin(t * 0.15) * 0.4
    kids.group.rotation.y = Math.atan2(camera.position.x - prison.group.position.x, camera.position.z) - prison.group.rotation.y
    // The cage answers a check, without ever touching the children.
    prison.alarm.value += ((check && !result ? 1 : 0) - prison.alarm.value) * 0.06
  })
  return <><primitive object={crown.group} /><primitive object={prison.group} /></>
}
