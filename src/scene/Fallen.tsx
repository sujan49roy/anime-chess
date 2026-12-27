import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Color, Piece, PieceSymbol } from '../game/rules'
import { calm } from '../settings'
import { useStore } from '../store'
import { FLOOR } from './Arena'
import { TINT } from './living'
import { GOLD, type Models } from './models'
import { live, squareToWorld } from './stage'

/**
 * The seats of the fallen. A captured piece crosses to the stands on its own side of the arena as rays of
 * light and watches from there. The same light brings it back when a pawn calls it, or a new match begins.
 */

/** A little larger than on the board, so they can be told apart from the other side of it. */
const SIZE = 1.4
/** Seconds the light takes. */
const FLIGHT = 0.95
interface Seated { id: string; type: PieceSymbol; color: Color }

/** The place of the nth fallen of one side: front rows first, taking turns between the two stands. */
function seat(color: Color, n: number, out = new THREE.Vector3()) {
  const row = Math.floor(n / 6), a = 0.54 + 0.1 * (Math.floor(n / 2) % 3), r = 11.76 + row * 0.8
  return out.set((n % 2 ? -1 : 1) * Math.cos(a) * r, FLOOR + 0.5 + row * 0.42, (color === 'w' ? 1 : -1) * Math.sin(a) * r)
}

/**
 * Who sits there now, in the order they fell. A pawn that became something greater has called back a fallen
 * piece of that kind, if there was one, and its own old shape has taken that seat.
 */
export function seated(pieces: Piece[], order: string[]): Seated[] {
  const place = (id: string) => { const i = order.indexOf(id); return i < 0 ? 99 : i }
  const all = pieces.filter((p) => !p.square).sort((a, b) => place(a.id) - place(b.id)).map(({ id, type, color }) => ({ id, type, color })), called = new Set<string>()
  for (const p of pieces) {
    if (!p.square || p.type === 'p' || !/[27]$/.test(p.id)) continue
    const back = all.find((s) => s.color === p.color && s.type === p.type && !called.has(s.id))
    if (back) { called.add(back.id); back.type = 'p' }
  }
  return all
}

const RAYS = 6, SLOTS = 34, BENDS = 26
/** Rays of light winding around each other from one place to another. */
function rays() {
  const strip = new THREE.PlaneGeometry(1, 1, 1, BENDS), g = new THREE.InstancedBufferGeometry(), n = RAYS * SLOTS
  g.index = strip.index; g.setAttribute('position', strip.attributes.position)
  const put = (name: string, size: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
  const from = put('a', 3), to = put('b', 3), look = put('look', 3), hue = put('hue', 3)
  look.array.fill(-99)
  const clock = { value: 0 }
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { clock }, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 a, b, look, hue; uniform float clock; varying vec2 at; varying vec3 tint; varying float power;
      vec3 way(float t){
        vec3 d = b - a, side = normalize(cross(d, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.)); float turn = look.y * 6.28318 + t * 9., wide = sin(t * 3.14159) * (.28 + .22 * look.y) * step(.01, look.y);
        return mix(a, b, t) + vec3(0., (2.2 + length(d) * .13) * 4. * t * (1. - t), 0.) + side * cos(turn) * wide + vec3(0., 1., 0.) * sin(turn) * wide;
      }
      void main(){
        float k = (clock - look.x) / ${FLIGHT.toFixed(2)}, head = k * 1.0, tail = k - .55, u = position.y + .5, t = clamp(mix(tail, head, u), 0., 1.);
        tint = hue; at = vec2(position.x * 2., u); power = step(0., k) * smoothstep(1.55, 1., k);
        if (k < 0. || k > 1.55) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 p = way(t), along = way(min(1., t + .01)) - way(max(0., t - .01)), across = normalize(cross(along, cameraPosition - p));
        // Never thinner than the eye can follow from far away.
        float w = (look.y < .01 ? .30 : .075) * (1. + .012 * distance(p, cameraPosition)) * (.35 + .65 * u);
        gl_Position = projectionMatrix * viewMatrix * vec4(p + across * position.x * 2. * w, 1.);
      }`,
    fragmentShader: 'varying vec2 at; varying vec3 tint; varying float power; void main(){ float d = abs(at.x), a = (pow(1. - d, 2.5) * .7 + smoothstep(.35, .05, d)) * (.15 + .85 * at.y) * power; gl_FragColor = vec4(mix(tint, vec3(1.), smoothstep(.4, .0, d) * .75) * a, 1.); }',
  }))
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false
  let slot = 0, until = 0
  return {
    mesh,
    send(a: THREE.Vector3, b: THREE.Vector3, color: Color, wait = 0) {
      for (let i = 0; i < RAYS; i++) { const k = slot * RAYS + i; from.setXYZ(k, a.x, a.y, a.z); to.setXYZ(k, b.x, b.y, b.z); look.setXYZ(k, clock.value + wait + i * 0.03, i / RAYS, 0); const c = TINT[color]; hue.setXYZ(k, c.r, c.g, c.b) }
      for (const x of [from, to, look, hue]) x.needsUpdate = true
      slot = (slot + 1) % SLOTS
      until = clock.value + wait + FLIGHT * 2
    },
    tick(delta: number) { clock.value += delta; mesh.visible = clock.value < until },
  }
}

export function Fallen({ models }: { models: Models }) {
  const [shown, setShown] = useState<Seated[]>([]), light = useMemo(rays, [])
  /** In which order they fell, and what is still on its way. */
  const order = useRef<string[]>([]), due = useRef<{ at: number; id: string }[]>([]), clock = useRef(0), bodies = useRef(new Map<string, { group: THREE.Group; age: number }>())
  const now = useRef<Seated[]>([])

  useLayoutEffect(() => {
    const read = () => seated(useStore.getState().pieces, order.current)
    const put = (list: Seated[]) => { now.current = list; setShown(list); live.shadowsDirty = true }
    const where = (s: Seated, list = now.current) => seat(s.color, list.filter((x) => x.color === s.color).findIndex((x) => x.id === s.id)).add(new THREE.Vector3(0, 0.7, 0))
    const place = () => {
      const { pieces } = useStore.getState(), before = now.current
      order.current = order.current.filter((id) => pieces.some((p) => p.id === id && !p.square))
      for (const p of pieces) if (!p.square && !order.current.includes(p.id)) order.current.push(p.id)
      due.current = []
      const after = read()
      // Whoever is back on the board comes down from the stands as light.
      if (!calm()) before.filter((s) => !after.some((x) => x.id === s.id)).forEach((s, i) => {
        const p = pieces.find((x) => x.id === s.id)
        if (!p?.square) return
        light.send(where(s, before), squareToWorld(p.square).setY(0.6), s.color, i * 0.05)
        live.returns(p.id, i * 0.05 + FLIGHT * 0.9)
      })
      put(after)
    }
    live.felled = (id, at) => {
      if (order.current.includes(id)) return
      order.current.push(id)
      const s = read().find((x) => x.id === id)
      if (!s) return
      if (calm()) return put(read())
      const list = [...now.current, s]
      light.send(at, where(s, list), s.color)
      due.current.push({ at: clock.current + FLIGHT, id })
      now.current = list
    }
    live.risen = (_id, type, at) => {
      const color = at.z < 0 ? 'w' : 'b', before = now.current, after = read(), back = before.find((s) => s.color === color && s.type === type && after.find((x) => x.id === s.id)?.type === 'p')
      if (!calm()) {
        const high = at.clone().setY(0.7)
        // Called from the stands if one of its kind sits there, and otherwise from the crown above the board.
        if (back) { light.send(where(back), high, color); light.send(high, where(back), color, 0.25) }
        else light.send(new THREE.Vector3(0, 27, 0), high, color)
      }
      if (back) put(after.filter((s) => !due.current.some((d) => d.id === s.id)))
    }
    place()
    return useStore.subscribe((s) => s.move, ({ event }) => { if (!event) place() })
  }, [light])

  useFrame((_, passed) => {
    const delta = Math.min(passed, 0.1)
    clock.current += delta
    light.tick(delta)
    const landed = due.current.filter((d) => d.at <= clock.current)
    if (landed.length) {
      due.current = due.current.filter((d) => !landed.includes(d))
      setShown(now.current.filter((s) => !due.current.some((d) => d.id === s.id)))
    }
    // Each forms out of the light in its seat.
    for (const b of bodies.current.values()) {
      if (b.age >= 1) continue
      b.age = calm() ? 1 : Math.min(1, b.age + delta * 2.6)
      const k = 1 - (1 - b.age) ** 3
      b.group.scale.set(SIZE * k, SIZE * (k + 0.5 * Math.sin(b.age * Math.PI)), SIZE * k)
      live.shadowsDirty = true
    }
  })

  const at = (s: Seated) => seat(s.color, now.current.filter((x) => x.color === s.color).findIndex((x) => x.id === s.id))
  return (
    <>
      {shown.map((s) => {
        const p = at(s)
        return (
          <group key={s.id + s.type} position={p} rotation-y={Math.atan2(-p.x, -p.z)} ref={(group) => { if (group) { if (!bodies.current.has(s.id + s.type)) { group.scale.setScalar(0.001); bodies.current.set(s.id + s.type, { group, age: 0 }) } else bodies.current.get(s.id + s.type)!.group = group } else bodies.current.delete(s.id + s.type) }}>
            {models[s.type].parts.map((part, i) => <mesh key={i} geometry={part.geometry} material={part[s.color]} castShadow={part.w !== GOLD} receiveShadow />)}
          </group>
        )
      })}
      <primitive object={light.mesh} />
    </>
  )
}
