import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { calm } from '../settings'
import type { Models } from './Cast'
import type { Kind, Model } from './court'
import { live } from './stage'
import { aim, flesh, skinned, still, streamer, tube, uvFlat, wing } from './Titans'
import { FIRE, glowing, quads, war } from './rage'

type V = [number, number, number]
interface God { kind: Kind; at: V; tall: number; /** Which way it looks. */ towards: [x: number, z: number]; tint: V; dress: 'sun' | 'storm' | 'wall' | 'moon' }
/** Where the two beams meet, across the arena from the crossed blades. */
const LOCK = new THREE.Vector3(128, 34, 0)
/**
 * Four more gods, so that there is one whichever way you look: the goddess of flame and the
 * empress of storms with their powers locked, a mountain with a face behind White, and
 * the lord of the red moon behind Black. They wear the bodies of the pieces they rule.
 */
const GODS: God[] = [
  { kind: 'wqueen', at: [136, -28, 66], tall: 70, towards: [96, 0], tint: [0.42, 0.17, 0.02], dress: 'sun' },
  { kind: 'bqueen', at: [136, -28, -66], tall: 70, towards: [96, 0], tint: [0.16, 0.10, 0.50], dress: 'storm' },
  { kind: 'wrook', at: [66, -34, 156], tall: 84, towards: [0, 0], tint: [0.34, 0.17, 0.03], dress: 'wall' },
  { kind: 'bbishop', at: [-66, -34, -156], tall: 88, towards: [0, 0], tint: [0.46, 0.03, 0.10], dress: 'moon' },
]
/** Seconds from one locking of the beams to the next, and how long they hold. */
const ROUND = 15, HOLD = 9
const { smoothstep } = THREE.MathUtils

function build({ scene, idle, height }: Model, god: God) {
  const dark = god.kind[0] === 'b', side = dark ? -1 : 1, root = new THREE.Group(), body = clone(scene), bones: Record<string, THREE.Object3D> = {}
  root.position.set(...god.at)
  root.rotation.y = Math.atan2(god.towards[0] - god.at[0], god.towards[1] - god.at[2])
  body.scale.setScalar(god.tall / height)
  root.add(body)
  const uniforms = { map: { value: null as THREE.Texture | null }, dark: { value: dark ? 1 : 0 }, clash: { value: 0 }, detail: { value: 1 }, fade: { value: 1 }, meet: { value: LOCK }, tint: { value: new THREE.Vector3(...god.tint) }, clock: war.clock, sway: { value: 0 } }
  const look = (detail: number, sway: number, vertexShader: string) => new THREE.ShaderMaterial({ uniforms: { ...uniforms, detail: { value: detail }, sway: { value: sway } }, vertexShader, fragmentShader: flesh, transparent: true, toneMapped: false, side: THREE.DoubleSide })
  const skins: THREE.SkinnedMesh[] = []
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o); bones[o.name] = o })
  for (const skin of skins) { uniforms.map.value = (skin.material as THREE.MeshStandardMaterial).map; skin.material = look(1, 0, skinned); skin.frustumCulled = false }
  const back = new THREE.Group(), add = (g: THREE.BufferGeometry, sway: number) => { const m = new THREE.Mesh(g, look(0, sway, still)); m.frustumCulled = false; back.add(m); return m }
  back.position.set(0, god.tall * 0.68, -god.tall * 0.05)
  back.scale.setScalar(god.tall / 74)
  root.add(back)
  const wings = god.dress === 'wall' ? [] : [-1, 1].map((s) => add(wing(s, dark), dark ? 2.2 : 1.7))
  add(mergeGeometries([streamer([4, 0, -1], [40, -18, -24], 13, 7), streamer([-4, 0, -1], [-40, -16, -24], 13, 6)])!, 3.2)
  if (god.dress === 'moon') add(mergeGeometries([-1, 1].map((h) => uvFlat(tube([[h * 3, 14, 0], [h * 11, 17, -1], [h * 13, 27, 0], [h * 7, 35, 2]], 1.7, 0.1, 16, 7))))!, 0)
  // A great wheel of runes turns behind the shoulders; its spokes tell whose it is.
  const spokes = { sun: 16, storm: 7, wall: 4, moon: 1 }[god.dress], wheel = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), glowing({ spokes: { value: spokes }, side: { value: dark ? 0 : 1 }, tint: { value: new THREE.Vector3(...god.tint) } }, 'varying vec2 at; void main(){ at = position.xy / 46.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    FIRE + `varying vec2 at; uniform float clock, spokes, side; uniform vec3 tint; float line(float d, float w){ return smoothstep(w, 0., abs(d)); }
    void main(){ float r = length(at), a = atan(at.y, at.x); if (r > 1.) discard;
      float turn = a + clock * .09, back = a - clock * .14, rune = step(.45, h2(vec2(floor(back * 7.0028), 3.))) * smoothstep(.40, .28, abs(fract(back * 7.0028) - .5));
      float glow = line(r - .70, .012) + line(r - .84, .008) + rune * smoothstep(.045, .03, abs(r - .77)) * .9 + smoothstep(.10, .0, abs(fract(turn * spokes / 6.28318) - .5) * 6.28318 / spokes * r) * smoothstep(.98, .72, r) * smoothstep(.36, .7, r) + line(r - .40, .008) * .7;
      float burn = smoothstep(.95, .70, r) * smoothstep(.62, .70, r) * fire(vec2(a * 3.8197, r * 7. - clock * 1.2)) * .7;
      gl_FragColor = vec4(flame(clamp(.35 + glow * .5, 0., 1.), side) + tint * .4, clamp(glow + burn, 0., 1.) * .8); }`))
  wheel.position.set(0, 6, -9)
  back.add(wheel)
  const mixer = new THREE.AnimationMixer(body), rest = mixer.clipAction(idle)
  rest.play()
  const inner = dark === god.at[0] > 0 ? 'L' : 'R', other = inner === 'L' ? 'R' : 'L', to = new THREE.Vector3(), elbow = new THREE.Vector3(), at = new THREE.Vector3(), hand = new THREE.Vector3()
  return {
    root, uniforms, hand, side, sphere: new THREE.Sphere(new THREE.Vector3(god.at[0], god.at[1] + god.tall * 0.55, god.at[2]), god.tall * 0.95),
    pose(time: number, raise: number) {
      rest.time = time % idle.duration
      mixer.update(0)
      bones.weapon?.scale.setScalar(0.0001)
      root.updateMatrixWorld(true)
      // One arm reaches out with the power; the other is thrown wide.
      for (const [arm, k] of [[inner, raise], [other, 0.25 + raise * 0.3]] as const) {
        const upper = bones[`upperArm${arm}`], fore = bones[`foreArm${arm}`], fist = bones[`hand${arm}`]
        if (!upper || !fore || !fist) continue
        upper.getWorldPosition(at)
        if (god.at[0] > 100 && arm === inner) to.copy(LOCK).sub(at).normalize().multiplyScalar(god.tall * 0.5).add(at)
        else { to.set((arm === 'L' ? 1 : -1) * god.tall * 0.42, god.tall * (0.62 + k * 0.5), god.tall * 0.22); root.localToWorld(to) }
        elbow.lerpVectors(at, to, 0.5).add(hand.set(0, -god.tall * 0.05, 0))
        aim(upper, fore, elbow); aim(fore, fist, to)
      }
      bones[`hand${inner}`]?.getWorldPosition(hand)
      const beat = Math.sin(time * 0.7 + god.at[2]) * 0.12 + raise * 0.14
      if (wings.length) { wings[0].rotation.set(0.1, 0.3 + beat, 0.06); wings[1].rotation.set(0.1, -0.3 - beat, -0.06) }
    },
  }
}

/** Two rivers of power pushing against each other, and the star that burns between them. */
function beams() {
  const from = [new THREE.Vector3(), new THREE.Vector3()], meet = { value: LOCK.clone() }, power = { value: 0 }
  const m = new THREE.Mesh(quads(2, { side: [1, (i) => [i ? -1 : 1]] }, 1, 1), glowing({ gold: { value: from[0] }, dusk: { value: from[1] }, meet, power }, `attribute float side; uniform vec3 gold, dusk, meet; uniform float power; varying vec2 at; varying float s, span; void main(){
      vec3 a = side > 0. ? gold : dusk, dir = meet - a, across = normalize(cross(dir, cameraPosition - a)); at = vec2(position.x * 2., position.y + .5); s = step(0., side); span = length(dir);
      gl_Position = projectionMatrix * viewMatrix * vec4(a + dir * at.y + across * position.x * 17. * (.35 + .65 * power), 1.); }`,
    FIRE + `varying vec2 at; varying float s, span; uniform float clock, power; void main(){
      float n = fire(vec2(at.x * 2., at.y * span * .10 - clock * 6.)), d = abs(at.x) + (n - .5) * .5, spiral = smoothstep(.12, .0, abs(at.x - sin(at.y * span * .22 - clock * 9.) * .45)) + smoothstep(.12, .0, abs(at.x + sin(at.y * span * .22 - clock * 9.) * .45));
      float core = smoothstep(.34, .12, d), glow = smoothstep(.95, .2, d); gl_FragColor = vec4(flame(clamp(core + glow * .35 + spiral * .25, 0., 1.), s), clamp(core + glow * .55 + spiral * glow * .6, 0., 1.) * power); }`))
  const star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing({ power }, 'varying vec2 at; void main(){ at = position.xy * 2.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * 88.; c.z += 8.; gl_Position = projectionMatrix * c; }',
    FIRE + `varying vec2 at; uniform float clock, power; void main(){ float r = length(at), a = atan(at.y, at.x); if (r > 1.) discard;
      float n = fire(vec2(a * 3.8197, r * 4. - clock * 3.)), rays = pow(n2(vec2(a * 6.3662, clock * 1.4)), 3.) * smoothstep(1., .1, r) * 1.3, ball = smoothstep(.26, .12, r + (n - .5) * .16), k = fract(clock * .45), ring = exp(-pow((r - k * .95) / .04, 2.)) * (1. - k);
      float side = smoothstep(-.3, .3, sin(a + clock * .4) + (n - .5)); gl_FragColor = vec4(mix(flame(clamp(ball + rays * .5, 0., 1.), side), vec3(1., .98, .95), ball * .8), clamp(ball + rays * .7 + ring * .5 + smoothstep(.5, .1, r) * .35, 0., 1.) * power); }`))
  for (const o of [m, star]) { o.frustumCulled = false; o.renderOrder = 4 }
  return { mesh: m, star, from, meet, power }
}

export function Gods({ models }: { models: Models }) {
  const things = useMemo(() => {
    const group = new THREE.Group(), all = GODS.flatMap((g) => { const model = models[g.kind]; return model ? [build(model, g)] : [] }), lock = beams()
    group.add(...all.map((g) => g.root), lock.mesh, lock.star)
    war.gods = GODS.map((g) => ({ at: new THREE.Vector3(...g.at).setY(g.at[1] + 8), tall: g.tall * 1.12, side: g.kind[0] === 'w' ? 1 : -1, power: 0.8 }))
    return { group, all, lock }
  }, [models])
  const tools = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4() }), []), frame = useRef(0), shown = useRef(1)
  useFrame(({ camera }, delta) => {
    const { all, lock, group } = things, quiet = calm(), t = war.clock.value, k = t % ROUND, held = quiet ? 0 : smoothstep(k, 3, 3.7) * (1 - smoothstep(k, 3 + HOLD, 4 + HOLD))
    frame.current++
    shown.current = THREE.MathUtils.damp(shown.current, live.titans ? 1 : 0, 2.5, Math.min(delta, 0.1))
    group.visible = shown.current > 0.02
    if (!group.visible) return
    tools.frustum.setFromProjectionMatrix(tools.matrix.multiplyMatrices(camera.projectionMatrix, tools.matrix.copy(camera.matrixWorld).invert()))
    all.forEach((g, i) => {
      const arrived = !g.root.visible
      g.root.visible = tools.frustum.intersectsSphere(g.sphere)
      g.uniforms.fade.value = shown.current; g.uniforms.clash.value = i < 2 ? held * 0.8 : 0
      war.gods[i].power = g.root.visible ? 0.55 + 0.35 * (i < 2 ? held : 0.5 + 0.5 * Math.sin(t * 0.5 + i)) : 0
      // So large and slow that each needs a new pose only every third frame.
      // Each takes its pose once even unseen, since its beam starts from its hand.
      if (!g.hand.lengthSq() || g.root.visible && (arrived || (frame.current + i) % 3 === 0 || frame.current < 4)) g.pose(t + i * 2.3, i < 2 ? smoothstep(k, 1, 3) * (1 - smoothstep(k, 3 + HOLD, 5 + HOLD)) : 0.5 + 0.5 * Math.sin(t * 0.35 + i))
      if (i < 2) lock.from[i].copy(g.hand)
    })
    lock.power.value = held * shown.current
    lock.mesh.visible = lock.star.visible = lock.power.value > 0.01
    // Neither side can hold the middle for long.
    lock.meet.value.set(LOCK.x, LOCK.y + Math.sin(t * 1.3) * 1.5, Math.sin(t * 0.9) * 9 + Math.sin(t * 2.3) * 2)
    lock.star.position.copy(lock.meet.value)
  })
  return <primitive object={things.group} />
}
