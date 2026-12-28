import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Color, Piece, PieceSymbol } from '../game/rules'
import { calm } from '../settings'
import { useStore } from '../store'
import { FIGURES } from '../characters'
import { block, FLOOR, instances, merge } from './Arena'
import { TINT } from './living'
import { GOLD, type Models } from './models'
import { war } from './rage'
import { live, squareToWorld } from './stage'

/**
 * The seats of the fallen. A captured piece turns into a few light particles that fly swiftly to the stands on its own side
 * of the arena, take its shape again over a seat, and sink down onto it. Pawns sit in the lowest row, bishops,
 * knights and rooks above them, king and queen on the highest. The same light brings them back for a new match.
 */

/** Seconds from the first particle leaving until the shape is whole again, and until the figure sits. */
const FLIGHT = 1.5, SIT = 0.9
interface Seated { id: string; type: PieceSymbol; color: Color }

/** Three rows, from the lowest: which step of the stands, where along it, how large the seat and who sits there. */
const ROWS = [
  { step: 0, along: [0.5, 0.582, 0.664, 0.746], size: 1.18, seat: 0.92, tall: 0.62 },
  { step: 2, along: [0.6, 0.5, 0.7], size: 1.36, seat: 1.12, tall: 0.95 },
  { step: 4, along: [0.6, 0.71, 0.49], size: 1.52, seat: 1.34, tall: 1.9 },
]
const rowOf = (type: PieceSymbol) => (type === 'p' ? 0 : type === 'q' || type === 'k' ? 2 : 1)
/** Height of the cushion over its step. */
const CUSHION = 0.26
/** The nth place of a row, taking turns between the two stands. Whoever comes after the last shares the step behind. */
function seat(color: Color, row: number, n: number, out = new THREE.Vector3()) {
  const { step, along } = ROWS[row], i = Math.floor(n / 2), a = along[i % along.length], over = Math.floor(i / along.length), r = 11.72 + (step + over) * 0.8
  return out.set((n % 2 ? -1 : 1) * Math.cos(a) * r, FLOOR + 0.5 + (step + over) * 0.42 + CUSHION, (color === 'w' ? 1 : -1) * Math.sin(a) * r)
}
/** Where one of these sits. */
function placeOf(s: Seated, list: Seated[]) { const row = rowOf(s.type); return seat(s.color, row, list.filter((x) => x.color === s.color && rowOf(x.type) === row).findIndex((x) => x.id === s.id)) }

/** The empty seats that wait for them: ivory for White, midnight for Black, all edged with gold. */
function Seats() {
  const group = useMemo(() => {
    const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.32, metalness: 1 }), one = new THREE.Object3D()
    const stone = { w: new THREE.MeshPhysicalMaterial({ color: '#efe3d3', roughness: 0.4, clearcoat: 0.4 }), b: new THREE.MeshPhysicalMaterial({ color: '#3a2c5c', roughness: 0.4, clearcoat: 0.5 }) }
    const cloth = { w: new THREE.MeshStandardMaterial({ color: '#c98a2b', roughness: 0.85 }), b: new THREE.MeshStandardMaterial({ color: '#5b46a8', roughness: 0.85 }) }
    ROWS.forEach(({ along, seat: wide, tall }, row) => {
      const body = merge([block(wide, 0.2, 0.86).translate(0, 0.1 - CUSHION, 0), block(wide, tall, 0.13).translate(0, tall / 2 - CUSHION, -0.46)])
      const trim = merge([block(wide + 0.05, 0.05, 0.17, 0.02).translate(0, tall - CUSHION, -0.46), block(wide + 0.05, 0.045, 0.04, 0.01).translate(0, 0.19 - CUSHION, 0.43), ...(row === 2 ? [new THREE.OctahedronGeometry(0.17).translate(0, tall + 0.18 - CUSHION, -0.46)] : [])])
      const pad = block(wide - 0.12, 0.07, 0.74, 0.03).translate(0, 0.225 - CUSHION, 0)
      for (const color of ['w', 'b'] as const) {
        const spots = Array.from({ length: along.length * 2 }, (_, n) => { seat(color, row, n, one.position); one.rotation.y = Math.atan2(-one.position.x, -one.position.z); one.updateMatrix(); return one.matrix.clone() })
        g.add(instances(body, stone[color], spots), instances(trim, gold, spots, false), instances(pad, cloth[color], spots, false))
      }
    })
    return g
  }, [])
  return <primitive object={group} />
}

/**
 * Who sits there now, in the order they fell. A pawn that became something greater has called back a fallen
 * piece of that kind, if there was one, and its own old shape has taken that seat.
 */
export function seated(pieces: Piece[], order: string[]): Seated[] {
  const place = (id: string) => { const i = order.indexOf(id); return i < 0 ? 99 : i }
  const all = pieces.filter((p) => !p.square || (p.type === 'k' && order.includes(p.id))).sort((a, b) => place(a.id) - place(b.id)).map(({ id, type, color }) => ({ id, type, color })), called = new Set<string>()
  for (const p of pieces) {
    if (!p.square || p.type === 'p' || !/[27]$/.test(p.id)) continue
    const back = all.find((s) => s.color === p.color && s.type === p.type && !called.has(s.id))
    if (back) { called.add(back.id); back.type = 'p' }
  }
  return all
}

const SLOTS = 36, GRAINS = 30
/** Bright particles in swift flight. Each finds its own place in the new shape; one larger light, the soul, goes with them. */
function drift(models: Models) {
  const n = SLOTS * GRAINS, g = new THREE.BufferGeometry()
  const put = (name: string, size: number) => { const a = new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
  const from = put('position', 3), to = put('goal', 3), look = put('look', 4), hue = put('hue', 3)
  look.array.fill(-99)
  const clock = { value: 0 }, scale = { value: 600 }
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { clock, scale }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 goal, hue; attribute vec4 look; uniform float clock, scale; varying vec3 tint; varying float power, soul;
      void main(){
        // look: when it all begins, a number of its own, how long the way takes, whether it is the soul
        float all = clock - look.x, late = look.w > .5 ? .12 : look.y * .34, k = clamp((all / look.z - late) / (.66), 0., 1.), e = k * k * k * (k * (k * 6. - 15.) + 10.);
        float rest = all - look.z, gone = smoothstep(.1, ${SIT.toFixed(2)}, rest);
        if (all < 0. || gone >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 d = goal - position, side = normalize(vec3(d.z, 0., -d.x) + vec3(1e-4, 0., 0.)); float a = look.y * 6.2832 + clock * (1.1 + look.y), wide = sin(e * 3.14159) * (look.w > .5 ? .25 : .12 + .4 * fract(look.y * 7.3));
        vec3 p = mix(position, goal, e) + vec3(0., (.8 + length(d) * .09) * 4. * e * (1. - e), 0.) + (side * cos(a) + vec3(0., 1., 0.) * sin(a)) * wide;
        // Before it leaves it floats up from where the body was.
        p.y += .5 * smoothstep(0., .4, all) * (1. - e) + .05 * sin(clock * 2. + look.y * 30.); p.y -= .45 * smoothstep(0., ${(SIT * 0.8).toFixed(2)}, rest);
        vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        soul = look.w; tint = hue; float twinkle = .75 + .25 * sin(clock * (5. + look.y * 6.) + look.y * 40.);
        power = smoothstep(0., .2, all) * (1. - gone) * mix(twinkle, .8 + .5 * smoothstep(-.7, 0., rest), look.w);
        gl_PointSize = clamp((look.w > .5 ? 1. + .7 * smoothstep(-.4, .1, rest) : .07 + .06 * fract(look.y * 13.7)) * scale / -m.z, 1.5, 220.);
      }`,
    fragmentShader: 'varying vec3 tint; varying float power, soul; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float core = smoothstep(.45, .0, r), glow = pow(1. - r, 2.2), a = soul > .5 ? glow * .55 + core * .25 : glow * .6 + core * .9; gl_FragColor = vec4(mix(tint, vec3(1.), core * .75) * a * power, 1.); }',
  }))
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false
  let slot = 0, until = 0
  const p = new THREE.Vector3()
  return {
    mesh, scale,
    /** `size` is how large the shape stands where they arrive. */
    send(a: THREE.Vector3, b: THREE.Vector3, type: PieceSymbol, color: Color, { wait = 0, long = FLIGHT, size = 1, slots = 1 } = {}) {
      const shape = models[type].parts.map((q) => q.geometry.attributes.position), c = TINT[color], pale = new THREE.Color('#fff4d8')
      for (let i = 0; i < GRAINS * slots; i++) {
        const k = slot * GRAINS + (i % GRAINS), soul = i === 0 ? 1 : 0, points = shape[Math.random() < 0.8 ? 0 : shape.length - 1], turn = Math.random() * 6.283, far = Math.sqrt(Math.random()) * 0.42
        from.setXYZ(k, a.x + (soul ? 0 : Math.cos(turn) * far), a.y + (soul ? 0 : (Math.random() - 0.5) * 1.1), a.z + (soul ? 0 : Math.sin(turn) * far))
        p.fromBufferAttribute(points, Math.floor(Math.random() * points.count)).multiplyScalar(size)
        if (soul) p.set(0, 0.6 * size, 0)
        to.setXYZ(k, b.x + p.x, b.y + p.y + 0.45, b.z + p.z)
        look.setXYZW(k, clock.value + wait, Math.random(), long, soul)
        const m = i % 4 ? c : pale
        hue.setXYZ(k, m.r, m.g, m.b)
        if (i % GRAINS === GRAINS - 1) slot = (slot + 1) % SLOTS
      }
      for (const x of [from, to, look, hue]) x.needsUpdate = true
      until = Math.max(until, clock.value + wait + long + SIT)
    },
    tick(delta: number) { clock.value += delta; mesh.visible = clock.value < until },
  }
}

export function Fallen({ models }: { models: Models }) {
  const [shown, setShown] = useState<Seated[]>([]), light = useMemo(() => drift(models), [models])
  /** In which order they fell, and what is still on its way. */
  const order = useRef<string[]>([]), due = useRef<{ at: number; id: string }[]>([]), clock = useRef(0), bodies = useRef(new Map<string, { group: THREE.Group; age: number; type: PieceSymbol; y: number }>())
  const now = useRef<Seated[]>([])

  useLayoutEffect(() => {
    const read = () => seated(useStore.getState().pieces, order.current)
    const put = (list: Seated[]) => { now.current = list; setShown(list); live.shadowsDirty = true }
    const where = (s: Seated, list = now.current) => placeOf(s, list), HIGH = new THREE.Vector3(0, 0.7, 0), BACK = 1.9
    const place = () => {
      const { pieces } = useStore.getState(), before = now.current
      order.current = order.current.filter((id) => pieces.some((p) => p.id === id && !p.square)) // a king who lost comes back with every new board
      for (const p of pieces) if (!p.square && !order.current.includes(p.id)) order.current.push(p.id)
      due.current = []
      const after = read()
      // Whoever is back on the board comes down from the stands as light.
      if (!calm()) before.filter((s) => !after.some((x) => x.id === s.id)).forEach((s, i) => {
        const p = pieces.find((x) => x.id === s.id)
        if (!p?.square) return
        light.send(where(s, before).add(HIGH), squareToWorld(p.square).setY(-0.4), s.type, s.color, { wait: i * 0.05, long: BACK })
        live.returns(p.id, i * 0.05 + BACK * 0.97)
      })
      put(after)
    }
    live.felled = (id, at) => {
      if (order.current.includes(id)) return
      order.current.push(id)
      const s = read().find((x) => x.id === id)
      if (!s) return
      if (calm()) return put(read())
      live.hear('soul', at)
      const list = [...now.current, s]
      light.send(at, where(s, list), s.type, s.color, { size: ROWS[rowOf(s.type)].size, slots: 2 })
      due.current.push({ at: clock.current + FLIGHT, id })
      now.current = list
    }
    live.muster = (wait, over) => {
      if (calm()) return
      const all = useStore.getState().pieces.filter((p) => p.square), from = new THREE.Vector3(), long = Math.min(2.6, wait)
      all.forEach((p, i) => {
        // From the giant likeness of its kind; the back rows first and the kings last.
        const f = FIGURES.findIndex((f) => f.kind === p.color + { k: 'king', q: 'queen', b: 'bishop', n: 'knight', r: 'rook', p: 'pawn' }[p.type])
        const order = { r: 0, n: 0.12, b: 0.24, p: 0.34, q: 0.86, k: 1 }[p.type] + (p.type === 'p' ? (p.square!.charCodeAt(0) - 97) * 0.055 : 0), at = wait + over * order
        light.send(from.copy(war.spots[f]).setY(war.spots[f].y + FIGURES[f].size * 0.55), squareToWorld(p.square!).setY(-0.4), p.type, p.color, { wait: at - long + (i % 3) * 0.01, long })
        live.returns(p.id, at)
      })
    }
    live.risen = (_id, type, at) => {
      live.hear('birth', at, 1, calm() ? 0 : 1.75)
      const color = at.z < 0 ? 'w' : 'b', before = now.current, after = read(), back = before.find((s) => s.color === color && s.type === type && after.find((x) => x.id === s.id)?.type === 'p')
      if (!calm()) {
        const high = at.clone().setY(0.7)
        // Called from the stands if one of its kind sits there, and otherwise from the crown above the board.
        if (back) { light.send(where(back).add(HIGH), at.clone().setY(-0.4), type, color, { long: BACK, slots: 2 }); light.send(high, where({ ...back, type: 'p' }, after), 'p', color, { size: ROWS[0].size, slots: 2 }) }
        else light.send(new THREE.Vector3(0, 14, 0), at.clone().setY(-0.4), type, color, { long: BACK, slots: 2 })
      }
      if (back) put(after.filter((s) => !due.current.some((d) => d.id === s.id)))
    }
    place()
    return useStore.subscribe((s) => s.move, ({ event }) => { if (!event) place() })
  }, [light])

  useFrame(({ camera, size, gl }, passed) => {
    light.scale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
    const delta = Math.min(passed, 0.1)
    clock.current += delta
    light.tick(delta)
    const landed = due.current.filter((d) => d.at <= clock.current)
    if (landed.length) {
      for (const d of landed) { const s = now.current.find((x) => x.id === d.id); if (s) live.hear('seat', placeOf(s, now.current), 1, SIT * 0.7) }
      due.current = due.current.filter((d) => !landed.includes(d))
      setShown(now.current.filter((s) => !due.current.some((d) => d.id === s.id)))
    }
    // Each forms out of the light over its seat, and sinks down onto it.
    for (const b of bodies.current.values()) {
      if (b.age >= 1) continue
      b.age = calm() ? 1 : Math.min(1, b.age + delta / SIT)
      const { size } = ROWS[rowOf(b.type)], k = 1 - (1 - Math.min(1, b.age * 3)) ** 3, down = THREE.MathUtils.smoothstep(b.age, 0.12, 0.85), touch = Math.sin(Math.PI * THREE.MathUtils.clamp((b.age - 0.78) / 0.22, 0, 1))
      b.group.scale.set(size * (0.55 + 0.45 * k + 0.04 * touch), size * (0.55 + 0.45 * k - 0.05 * touch), size * (0.55 + 0.45 * k + 0.04 * touch))
      b.group.position.y = b.y + 0.45 * (1 - down)
      live.shadowsDirty = true
    }
  })

  return (
    <>
      {shown.map((s) => {
        const p = placeOf(s, now.current)
        return (
          <group key={s.id + s.type} position={p} rotation-y={Math.atan2(-p.x, -p.z)} ref={(group) => { if (group) { if (!bodies.current.has(s.id + s.type)) { group.scale.setScalar(0.001); bodies.current.set(s.id + s.type, { group, age: 0, type: s.type, y: p.y }) } else bodies.current.get(s.id + s.type)!.group = group } else bodies.current.delete(s.id + s.type) }}>
            {models[s.type].parts.map((part, i) => <mesh key={i} geometry={part.geometry} material={part[s.color]} castShadow={part.w !== GOLD} receiveShadow />)}
          </group>
        )
      })}
      <Seats />
      <primitive object={light.mesh} />
    </>
  )
}
