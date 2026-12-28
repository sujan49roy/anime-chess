import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CHARACTERS, FIGURES, type Figure } from '../characters'
import { calm } from '../settings'
import { useStore } from '../store'
import { loadCharacter, perform, type Kind, type Model } from './court'
import { afterBoard } from './gltf'
import { HAZE, pulse } from './materials'
import { heavens } from './Sky'
import { carry, drift, under } from './drift'
import { breathe } from '../pace'
import { settle } from './bitmaps'
import { lighter, setFar } from './far'
import { live } from './stage'
import { Gods } from './Gods'
import { Titans } from './Titans'
import { war } from './rage'

const { smoothstep, lerp } = THREE.MathUtils
const PIECE = { k: 'king', q: 'queen', b: 'bishop', n: 'knight', r: 'rook', p: 'pawn' } as const
/** Seconds from one blow to the next, for each kind of work. */
const EVERY = { reign: 13, cast: 7.5, bless: 8.5, guard: 11, drill: 6, leap: 14 }
const everyOf = (f: Figure) => EVERY[f.role] * (f.pace ?? 1)

/** Which islet carries each figure, and which one a horse leaps to. */
const ON = FIGURES.map((f) => under(...f.at)), TO = FIGURES.map((f) => (f.to ? under(...f.to) : 0))
const here = new THREE.Vector3(), there = new THREE.Vector3(), disc = new THREE.Object3D()

/** The open side of the war, where the road runs: a place in the world, not the camera. */
const OPEN = { x: 185, z: 13 }

export type Models = Partial<Record<Kind, Model>>

/** The two courts and the giants above them, once their figures have arrived. The game never waits for them. */
export function Cast() {
  const [models, setModels] = useState<Models>()
  useEffect(() => {
    const found: Models = {}
    void afterBoard.then(() => Promise.all(CHARACTERS.map(({ id }) => loadCharacter(id).then((m) => { found[id] = m }, (e) => console.warn(`Could not load ${id}.`, e))))).then(() => setModels(found))
  }, [])
  return <><Titans />{models && <><Court models={models} /><Gods models={models} /></>}</>
}

/** Eight rays turning on the ground under each queen, and the paths a bishop's light takes along the diagonals. */
function spells() {
  const discs = FIGURES.filter((f) => f.role === 'cast' || f.role === 'bless'), o = new THREE.Object3D()
  const power = new THREE.InstancedBufferAttribute(new Float32Array(discs.length * 2), 2)
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  g.setAttribute('power', power)
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    uniforms: { clock: pulse }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 power; varying vec2 at; varying vec2 p; varying float side; void main(){ at = position.xz * 2.; p = power; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); side = step(0., w.z); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float clock; varying vec2 at; varying vec2 p; varying float side;
      float line(float d, float w){ return smoothstep(w, 0., abs(d)); }
      void main(){
        float r = length(at), a = atan(at.y, at.x), glow = 0.; if (r > 1.) discard;
        if (p.y < .5) {
          // A queen moves eight ways.
          float k = abs(fract(a / 6.28318 * 8. + .5) - .5) / 8. * 6.28318 * r, wave = fract(clock * .5 - r * .9);
          glow = smoothstep(.030, .0, k) * (.35 + .8 * smoothstep(.55, 1., wave)) * smoothstep(1., .45, r) + line(r - .46, .012) + line(r - .52, .007) + line(r - .24, .008) + .8 * line(abs(at.x) + abs(at.y) - .46, .012) + .8 * line(max(abs(at.x), abs(at.y)) - .325, .009);
        } else {
          // A bishop only ever the four slanting ones.
          float k = min(abs(at.x - at.y), abs(at.x + at.y)) * .7071, wave = fract(clock * .42 - r * 1.1);
          glow = smoothstep(.045, .0, k) * (.25 + smoothstep(.5, 1., wave)) * smoothstep(1., .3, r) + line(r - .3, .010) + line(r - .35, .006);
        }
        gl_FragColor = vec4(mix(vec3(.55, .28, 1.), vec3(1., .74, .34), side) * glow * p.x, 1.);
      }`,
  }), discs.length)
  discs.forEach((f, i) => {
    const size = f.size * (f.role === 'cast' ? 1.9 : 2.7)
    // Laid on the squares of the board, so each path runs the way the piece would move.
    o.scale.set(size, 1, size); o.updateMatrix(); m.setMatrixAt(i, o.matrix)
    power.array[i * 2 + 1] = f.role === 'cast' ? 0 : 1
  })
  m.frustumCulled = false
  m.renderOrder = 3
  return { mesh: m, power, slot: discs.map((f) => FIGURES.indexOf(f)) }
}

function Court({ models }: { models: Models }) {
  const things = useMemo(() => {
    const group = new THREE.Group()
    const actors = FIGURES.map(({ kind, size }) => models[kind] && perform(models[kind], HAZE, size))
    FIGURES.forEach(({ broad = 1 }, i) => actors[i]?.root.scale.set(broad, 1, broad))
    return { group, actors, spells: spells() }
  }, [models])
  // Everything they need is prepared before they appear, so their arrival never stops the picture.
  const { gl, scene, camera } = useThree(), ready = useRef(false)
  useEffect(() => {
    const all = new THREE.Group()
    for (const a of things.actors) if (a) all.add(a.root)
    const pictures: THREE.Texture[] = []
    all.traverse((o) => { for (const t of Object.values((o as THREE.Mesh).material ?? {})) if (t instanceof THREE.Texture) pictures.push(t) })
    const shapes = async () => { for (const a of things.actors) for (const s of a?.skins ?? []) { await breathe(); lighter(s.geometry, 48) } }
    settle(gl, pictures).then(shapes).then(() => gl.compileAsync(all, camera, scene)).catch(() => {}).then(() => { all.clear(); ready.current = true })
  }, [things, gl, scene, camera])
  /** When each figure was last stirred by a move on the board, by the clock below. */
  const stirred = useRef<number[]>(FIGURES.map(() => -99)), before = useRef<number[]>(FIGURES.map(() => 0)), frame = useRef(0), now = useRef(0)
  const view = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere() }), [])

  // The court follows the match: whoever moves on the board, its giant likeness acts, and a king answers every capture.
  useEffect(() => useStore.subscribe((s) => s.move, ({ event }) => {
    if (!event || calm()) return
    const piece = useStore.getState().pieces.find((p) => p.square === event.to)
    if (!piece) return
    FIGURES.forEach((f, i) => {
      if (f.kind[0] !== piece.color) return
      if (f.kind.slice(1) === PIECE[piece.type] || (f.role === 'reign' && event.captured)) stirred.current[i] = now.current + (i % 3) * 0.12
    })
  }), [])

  useFrame(({ clock, camera }, delta) => {
    const still = calm(), t = still ? 0 : clock.elapsedTime, { group, actors, spells } = things
    if (!ready.current) return
    frame.current++
    now.current += Math.min(delta, 0.1)
    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, view.matrix.copy(camera.matrixWorld).invert()))
    FIGURES.forEach((f, i) => {
      const actor = actors[i]
      if (!actor) return
      const light = f.at[2] > 0, own = f.kind[0] === 'w' ? 1 : -1, model = models[f.kind]!
      carry(ON[i], here.set(...f.at))
      let { x, y, z } = here, turn = Math.atan2(-x, -z), stroll = 0
      const every = everyOf(f), k = ((t / every + i * 0.37) % 1) * every
      // Its own work comes round on a slow clock; a move on the board brings it forward.
      let hit: number | undefined = still ? undefined : k - 2 - model.strike
      if (now.current - stirred.current[i] < 4) hit = now.current - stirred.current[i] - model.strike
      if (f.role === 'leap' && f.to) {
        // Out along the edge, a leap across, a turn, and the same way home.
        const round = still ? 0.12 : (t / every + (light ? 0 : 0.7)) % 2, home = round < 1, u = round % 1; carry(TO[i], there.set(...f.to))
        const [a, b] = (home ? [here, there] : [there, here]).map((p) => p.toArray())
        const way = Math.atan2(b[0] - a[0], b[2] - a[2]), gap = Math.hypot(b[0] - a[0], b[2] - a[2]), r = 4, run = smoothstep(u, 0.5, 0.62), over = THREE.MathUtils.clamp((u - 0.62) / 0.1, 0, 1), land = smoothstep(u, 0.72, 0.78)
        const along = run * r + over * (gap - r * 2) + land * r
        x = a[0] + Math.sin(way) * along; z = a[2] + Math.cos(way) * along
        y = lerp(a[1], b[1], over) + Math.sin(over * Math.PI) * (light ? 7 : 5)
        stroll = Math.max(smoothstep(u, 0.49, 0.52) * (1 - smoothstep(u, 0.76, 0.8)), 0)
        // At rest it watches the board; then it turns to the jump.
        const rest = Math.atan2(-x, -z) + 0.8 * own, face = Math.atan2(Math.sin(way - rest), Math.cos(way - rest))
        turn = rest + face * smoothstep(u, 0.4, 0.5) * (1 - smoothstep(u, 0.82, 0.95))
        hit = u > 0.1 && u < 0.4 && now.current - stirred.current[i] < 4 ? hit : undefined
        actor.root.rotation.x = 0
      } else {
        // Watching the board, half turned to the open side. Nobody ever turns after the viewer.
        const seen = Math.atan2(OPEN.x - x, OPEN.z - z)
        turn += Math.atan2(Math.sin(seen - turn), Math.cos(seen - turn)) * (f.role === 'guard' || f.role === 'drill' ? 0.35 : 0.6) + Math.sin(t * 0.21 + i) * 0.05
        // The winning side stands a little prouder on its ground.
        y += Math.max(0, heavens.push * own) * 0.15
      }
      war.spots[i].set(x, y, z)
      // The power leaves the hand as the blow lands.
      if (hit !== undefined && !still && before.current[i] < 0 && hit >= 0 && hit < 0.4) war.cast(i)
      before.current[i] = hit ?? 0
      view.sphere.center.set(x, y + f.size / 2, z); view.sphere.radius = f.size
      // Figures out of view leave the scene, so their bones cost nothing.
      if (!view.frustum.intersectsSphere(view.sphere)) { actor.root.removeFromParent(); return }
      const arrived = !actor.root.parent, far = view.sphere.center.distanceTo(camera.position), acting = hit !== undefined && hit > -model.strike && hit < 1.4
      if (arrived) group.add(actor.root)
      actor.root.position.set(x, y, z)
      // Struck by a power from the other side, it reels, and stands again.
      const hurt = war.clock.value - war.struck[i], reel = !still && hurt > 0 && hurt < 2.2 ? Math.exp(-hurt * 2.6) * Math.sin(Math.min(1, hurt * 7) * Math.PI * 0.5) : 0
      actor.root.rotation.set(-0.30 * reel, turn + 0.25 * reel * own, 0)
      actor.root.position.y -= reel * f.size * 0.03
      // Small on the screen, it needs far fewer faces.
      const small = far > f.size * 5.5 || live.level > 1
      for (const s of actor.skins) setFar(s, small, 48)
      // Anyone at rest moves slowly enough to be posed every third frame.
      if (arrived || acting || stroll > 0 || (frame.current + i) % 3 === 0) actor.pose(t + i * 1.7, hit, stroll)
    })
    spells.mesh.visible = live.level < 3
    spells.slot.forEach((slot, i) => {
      const at = war.spots[slot], size = FIGURES[slot].size * (FIGURES[slot].role === 'cast' ? 1.9 : 2.7)
      disc.position.set(at.x, at.y + 0.15, at.z); disc.rotation.y = drift[ON[slot]].w; disc.scale.set(size, 1, size); disc.updateMatrix(); spells.mesh.setMatrixAt(i, disc.matrix)
      const f = FIGURES[slot], every = everyOf(f), k = ((t / every + slot * 0.37) % 1) * every, s = models[f.kind]?.strike ?? 1
      const own = k - 2 - s, asked = now.current - stirred.current[slot] - s, burst = (h: number) => (h > 0 ? Math.exp(-h * 0.8) : smoothstep(h, -0.7, 0))
      spells.power.array[i * 2] = still ? 0.35 : 0.3 + 0.95 * Math.max(burst(own), asked < 4 ? burst(asked) : 0)
    })
    spells.power.needsUpdate = spells.mesh.instanceMatrix.needsUpdate = true
  })
  return <><primitive object={things.group} /><primitive object={things.spells.mesh} /></>
}
