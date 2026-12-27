import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { CHARACTERS, FIGURES } from '../characters'
import { calm } from '../settings'
import { useStore } from '../store'
import { loadCharacter, perform, type Kind, type Model } from './court'
import { HAZE, pulse } from './materials'
import { heavens } from './Sky'
import { bob, isSmall, live } from './stage'
import { Gods } from './Gods'
import { Titans } from './Titans'
import { war } from './rage'

const TAU = Math.PI * 2
const { smoothstep, lerp } = THREE.MathUtils
const PIECE = { k: 'king', q: 'queen', b: 'bishop', n: 'knight', r: 'rook', p: 'pawn' } as const
const SPARKS = 60
/** Seconds from one blow to the next, for each kind of work. */
const EVERY = { reign: 26, cast: 9, bless: 11, guard: 17, drill: 7, leap: 15, duel: 3.4 }

export type Models = Partial<Record<Kind, Model>>

/** The two courts and the giants above them, once their figures have arrived. The game never waits for them. */
export function Cast() {
  const [models, setModels] = useState<Models>()
  useEffect(() => {
    const found: Models = {}
    Promise.all(CHARACTERS.map(({ id }) => loadCharacter(id).then((m) => { found[id] = m }, (e) => console.warn(`Could not load ${id}.`, e)))).then(() => setModels(found))
  }, [])
  return models ? <><Court models={models} />{models.wking && models.bking && <Titans light={models.wking} dark={models.bking} />}<Gods models={models} /></> : null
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
    const size = f.role === 'cast' ? 30 : 40
    // Laid on the squares of the board, so each path runs the way the piece would move.
    o.position.set(f.at[0], f.at[1] + 0.12, f.at[2]); o.scale.set(size, 1, size); o.updateMatrix(); m.setMatrixAt(i, o.matrix)
    power.array[i * 2 + 1] = f.role === 'cast' ? 0 : 1
  })
  m.frustumCulled = false
  m.renderOrder = 3
  return { mesh: m, power, slot: discs.map((f) => FIGURES.indexOf(f)) }
}

function fights() {
  const g = new THREE.BufferGeometry(), seed = new Float32Array(SPARKS * 4), c = document.createElement('canvas'); c.width = c.height = 64
  for (let i = 0; i < SPARKS; i++) { const a = Math.random() * TAU, u = Math.random() * 2 - 1, k = Math.sqrt(1 - u * u); seed.set([Math.cos(a) * k, u, Math.sin(a) * k, 0.4 + Math.random() * 0.6], i * 4) }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
  const x = c.getContext('2d')!, r = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, '#fff'); r.addColorStop(0.2, 'rgba(255,244,205,.75)'); r.addColorStop(1, 'rgba(255,190,90,0)')
  x.fillStyle = r; x.fillRect(0, 0, 64, 64)
  const flash = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })
  return [35, -35].map((z) => {
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { age: { value: 1 } },
      vertexShader: 'attribute vec4 seed; uniform float age; varying float v; void main(){ v = seed.w; vec3 p = seed.xyz * seed.w * 6. * (1. - pow(1. - age, 2.5)); p.y -= age * age * 4.; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(420. * (1. - age) * seed.w / -m.z, 1., 9.); }',
      fragmentShader: 'varying float v; uniform float age; void main(){ float a = (1. - age) * smoothstep(.5, .2, length(gl_PointCoord - .5)); if (a < .02) discard; gl_FragColor = vec4(mix(vec3(1., .42, .3), vec3(1., .93, .6), step(.7, v)), a); }',
    })), glow = new THREE.Sprite(flash.clone())
    points.position.set(-81, 26, z); points.frustumCulled = false
    glow.position.copy(points.position); glow.scale.setScalar(6)
    return { points, glow }
  })
}

function Court({ models }: { models: Models }) {
  const things = useMemo(() => {
    const group = new THREE.Group(), small = isSmall()
    const actors = FIGURES.map(({ kind, size, extra }) => (small && extra ? undefined : models[kind] && perform(models[kind], HAZE, size)))
    return { group, actors, spells: spells(), fights: fights() }
  }, [models])
  /** When each figure was last stirred by a move on the board, by the clock below. */
  const stirred = useRef<number[]>(FIGURES.map(() => -99)), frame = useRef(0), now = useRef(0)
  const view = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere() }), [])

  // The court follows the match: whoever moves on the board, its giant likeness acts, and a king answers every capture.
  useEffect(() => useStore.subscribe((s) => s.move, ({ event }) => {
    if (!event || calm()) return
    const piece = useStore.getState().pieces.find((p) => p.square === event.to)
    if (!piece) return
    FIGURES.forEach((f, i) => {
      if (f.role === 'duel' || f.kind[0] !== piece.color) return
      if (f.kind.slice(1) === PIECE[piece.type] || (f.role === 'reign' && event.captured)) stirred.current[i] = now.current + (i % 3) * 0.12
    })
  }), [])

  useFrame(({ clock, camera }, delta) => {
    const still = calm(), t = still ? 0 : clock.elapsedTime, { group, actors, spells, fights } = things
    frame.current++
    now.current += Math.min(delta, 0.1)
    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, view.matrix.copy(camera.matrixWorld).invert()))
    FIGURES.forEach((f, i) => {
      const actor = actors[i]
      if (!actor) return
      const light = f.at[2] > 0, own = f.kind[0] === 'w' ? 1 : -1, up = bob(t, light ? 1 : -1), model = models[f.kind]!
      let [x, y, z] = f.at, turn = Math.atan2(-x, -z), stroll = 0
      const every = EVERY[f.role], k = ((t / every + i * 0.37) % 1) * every
      // Its own work comes round on a slow clock; a move on the board brings it forward.
      let hit: number | undefined = still ? undefined : k - 2 - model.strike
      if (now.current - stirred.current[i] < 4) hit = now.current - stirred.current[i] - model.strike
      if (f.role === 'leap' && f.to) {
        // Out along the edge, a leap across, a turn, and the same way home.
        const round = still ? 0.12 : (t / every + (light ? 0 : 0.5)) % 2, home = round < 1, u = round % 1, [a, b] = home ? [f.at, f.to] : [f.to, f.at]
        const way = Math.atan2(b[0] - a[0], b[2] - a[2]), gap = Math.hypot(b[0] - a[0], b[2] - a[2]), r = 4, run = smoothstep(u, 0.5, 0.62), over = THREE.MathUtils.clamp((u - 0.62) / 0.1, 0, 1), land = smoothstep(u, 0.72, 0.78)
        const along = run * r + over * (gap - r * 2) + land * r
        x = a[0] + Math.sin(way) * along; z = a[2] + Math.cos(way) * along
        y = lerp(a[1], b[1], over) + Math.sin(over * Math.PI) * 7
        stroll = Math.max(smoothstep(u, 0.49, 0.52) * (1 - smoothstep(u, 0.76, 0.8)), 0)
        // At rest it watches the board; then it turns to the jump.
        const rest = Math.atan2(-x, -z) + 0.8 * own, face = Math.atan2(Math.sin(way - rest), Math.cos(way - rest))
        turn = rest + face * smoothstep(u, 0.4, 0.5) * (1 - smoothstep(u, 0.82, 0.95))
        hit = u > 0.1 && u < 0.4 && now.current - stirred.current[i] < 4 ? hit : undefined
        actor.root.rotation.x = 0
      } else if (f.role === 'duel') {
        const foe = f.kind[0] === 'w' ? Math.PI : 0, beat = still ? 0.2 : ((t / every + (light ? 0 : 0.45)) % 1) * every
        turn = foe
        const near = smoothstep(beat, 0.5, 1.5) * (1 - smoothstep(beat, 2.2, 3.2))
        z += (f.kind[0] === 'w' ? -1 : 1) * near * 0.9
        // They strike in turn, one blow each round.
        hit = beat - 1.5 - (f.kind[0] === 'w' ? 0 : 0.35)
      } else {
        // Watching the board, with half an eye on the viewer.
        const seen = Math.atan2(camera.position.x - x, camera.position.z - z)
        turn += Math.atan2(Math.sin(seen - turn), Math.cos(seen - turn)) * (f.role === 'guard' || f.role === 'drill' ? 0.35 : 0.6) + Math.sin(t * 0.21 + i) * 0.05
        // The winning side stands a little prouder on its ground.
        y += Math.max(0, heavens.push * own) * 0.15
      }
      war.spots[i].set(x, y + up, z)
      view.sphere.center.set(x, y + f.size / 2, z); view.sphere.radius = f.size
      // Figures out of view leave the scene, so their bones cost nothing.
      if ((f.extra && live.level > 1) || !view.frustum.intersectsSphere(view.sphere)) { actor.root.removeFromParent(); return }
      const arrived = !actor.root.parent, far = view.sphere.center.distanceTo(camera.position), acting = hit !== undefined && hit > -model.strike && hit < 1.4
      if (arrived) group.add(actor.root)
      actor.root.position.set(x, y + up, z)
      actor.root.rotation.y = turn
      actor.outline(live.level < 2 && far < (f.extra ? 62 : 120))
      // Anyone at rest moves slowly enough to be posed every third frame.
      if (arrived || acting || stroll > 0 || (frame.current + i) % 3 === 0) actor.pose(t + i * 1.7, hit, stroll)
    })
    spells.mesh.visible = live.level < 3
    spells.slot.forEach((slot, i) => {
      const f = FIGURES[slot], every = EVERY[f.role], k = ((t / every + slot * 0.37) % 1) * every, s = models[f.kind]?.strike ?? 1
      const own = k - 2 - s, asked = now.current - stirred.current[slot] - s, burst = (h: number) => (h > 0 ? Math.exp(-h * 0.8) : smoothstep(h, -0.7, 0))
      spells.power.array[i * 2] = still ? 0.35 : 0.3 + 0.95 * Math.max(burst(own), asked < 4 ? burst(asked) : 0)
    })
    spells.power.needsUpdate = true
    fights.forEach(({ points, glow }, i) => {
      const beat = ((t / EVERY.duel + (i ? 0.45 : 0)) % 1) * EVERY.duel, age = (beat - 1.5) / 0.9, on = !still && live.level < 2
      points.visible = on && age > 0 && age < 1
      points.material.uniforms.age.value = THREE.MathUtils.clamp(age, 0, 1)
      glow.material.opacity = Math.max(0, 1 - Math.abs(beat - 1.55) / 0.16) * 0.8
      glow.visible = on && glow.material.opacity > 0.01
    })
  })
  return (
    <>
      <primitive object={things.group} /><primitive object={things.spells.mesh} />
      {things.fights.map((f, i) => <group key={i}><primitive object={f.glow} /><primitive object={f.points} /></group>)}
    </>
  )
}
