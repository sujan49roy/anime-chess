import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Models } from './Cast'
import type { Kind, Model } from './court'
import { live } from './stage'
import { settle } from './bitmaps'
import { aim, flesh, runes, skinned, still, streamer } from './giant'
import { loadFile } from './gltf'
import { moonLord } from './moonlord'
import { war } from './rage'

type V = [number, number, number]
interface God { side: 1 | -1; at: V; tall: number; /** Which way it looks. */ towards: [x: number, z: number]; tint: V; /** The piece whose body it wears, if it has none of its own. */ kind?: Kind }
/**
 * Two more gods, so that each player sees one of his own beyond the board: a mountain with a face
 * behind White, which wears the body of the rook, and the lord of the moon behind Black, who has his own.
 */
const GODS: God[] = [
  { side: 1, kind: 'wrook', at: [66, -34, 156], tall: 84, towards: [0, 0], tint: [0.34, 0.17, 0.03] },
  { side: -1, at: [-52, -44, -182], tall: 116, towards: [0, 0], tint: [0.20, 0.07, 0.42] },
]

function build({ scene, idle, height }: Model, god: God) {
  const { side } = god, dark = side < 0, root = new THREE.Group(), body = clone(scene), bones: Record<string, THREE.Object3D> = {}
  root.position.set(...god.at)
  root.rotation.y = Math.atan2(god.towards[0] - god.at[0], god.towards[1] - god.at[2])
  body.scale.setScalar(god.tall / height)
  root.add(body)
  const uniforms = { map: { value: null as THREE.Texture | null }, bumps: { value: null as THREE.Texture | null }, dark: { value: dark ? 1 : 0 }, clash: { value: 0 }, detail: { value: 1 }, fade: { value: 1 }, meet: { value: new THREE.Vector3(0, 34, 0) }, tint: { value: new THREE.Vector3(...god.tint) }, away: { value: new THREE.Vector3() }, great: { value: 1 }, clock: war.clock, sway: { value: 0 } }
  const look = (detail: number, sway: number, vertexShader: string) => new THREE.ShaderMaterial({ uniforms: { ...uniforms, detail: { value: detail }, sway: { value: sway } }, vertexShader, fragmentShader: flesh, transparent: true, toneMapped: false, side: THREE.DoubleSide })
  const skins: THREE.SkinnedMesh[] = []
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o); bones[o.name] = o })
  for (const skin of skins) { uniforms.map.value = (skin.material as THREE.MeshStandardMaterial).map; uniforms.bumps.value = (skin.material as THREE.MeshStandardMaterial).normalMap; skin.material = look(1, 0, skinned); skin.frustumCulled = false }
  const back = new THREE.Group(), add = (g: THREE.BufferGeometry, sway: number) => { const m = new THREE.Mesh(g, look(0, sway, still)); m.frustumCulled = false; back.add(m); return m }
  back.position.set(0, god.tall * 0.68, -god.tall * 0.05)
  back.scale.setScalar(god.tall / 74)
  root.add(back)
  add(mergeGeometries([streamer([4, 0, -1], [40, -18, -24], 13, 7), streamer([-4, 0, -1], [-40, -16, -24], 13, 6)])!, 3.2)
  const wheel = runes(4, dark ? 0 : 1, god.tint)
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
        to.set((arm === 'L' ? 1 : -1) * god.tall * 0.42, god.tall * (0.62 + k * 0.5), god.tall * 0.22); root.localToWorld(to)
        elbow.lerpVectors(at, to, 0.5).add(hand.set(0, -god.tall * 0.05, 0))
        aim(upper, fore, elbow); aim(fore, fist, to)
      }
      bones[`hand${inner}`]?.getWorldPosition(hand)
    },
  }
}

export function Gods({ models }: { models: Models }) {
  const things = useMemo(() => {
    const group = new THREE.Group(), all: (ReturnType<typeof build> | ReturnType<typeof moonLord> | undefined)[] = GODS.map((g) => { const model = g.kind && models[g.kind]; return model ? build(model, g) : undefined })
    group.add(...all.flatMap((g) => (g ? [g.root] : [])))
    war.gods = GODS.map((g) => ({ at: new THREE.Vector3(...g.at).setY(g.at[1] + 8), tall: g.tall * 1.12, side: g.side, power: 0 }))
    return { group, all }
  }, [models])
  // The lord of the moon comes after the board. He is made ready out of sight, so his arrival never stops the picture.
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let alive = true
    loadFile('characters/moon-lord.glb').then(async (file) => {
      if (!alive) return
      const lord = moonLord(file.scene, GODS[1])
      await settle(gl, lord.pictures)
      await gl.compileAsync(lord.root, camera, scene).catch(() => {})
      if (alive) { lord.root.visible = false; things.group.add(lord.root); things.all[1] = lord }
    }).catch((e) => console.warn('Could not load the lord of the moon.', e))
    return () => { alive = false }
  }, [things, gl, scene, camera])
  const tools = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4() }), []), frame = useRef(0), shown = useRef(1)
  useFrame(({ camera }, delta) => {
    const { all, group } = things, t = war.clock.value
    frame.current++
    shown.current = THREE.MathUtils.damp(shown.current, live.titans ? 1 : 0, 2.5, Math.min(delta, 0.1))
    group.visible = shown.current > 0.02
    if (!group.visible) return
    tools.frustum.setFromProjectionMatrix(tools.matrix.multiplyMatrices(camera.projectionMatrix, tools.matrix.copy(camera.matrixWorld).invert()))
    all.forEach((g, i) => {
      if (!g) return
      const arrived = !g.root.visible
      g.root.visible = tools.frustum.intersectsSphere(g.sphere)
      g.uniforms.fade.value = shown.current
      war.gods[i].power = g.root.visible ? 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.5 + i)) : 0
      // So large and slow that each needs a new pose only every third frame.
      if (g.root.visible && (arrived || (frame.current + i) % 3 === 0 || frame.current < 4)) g.pose(t + i * 2.3, 0.5 + 0.5 * Math.sin(t * 0.35 + i))
    })
  })
  return <primitive object={things.group} />
}
