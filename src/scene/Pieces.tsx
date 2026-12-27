import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Color, PieceSymbol } from '../game/rules'
import { calm } from '../settings'
import { useStore } from '../store'
import { Animator } from './animator'
import { GOLD, type Models } from './models'
import { Particles } from './particles'
import { facing, live, squareToWorld } from './stage'
import { TINT, type Form, type Forms, type Living } from './living'
import { Steed } from './steed'
import { Walker } from './walker'


/** What the pointer carries while a living piece waits on its square: that piece as thin light. */
function useSpirit(models: Models) {
  return useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color() } }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n, e; void main(){ vec4 at = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -at.xyz; gl_Position = projectionMatrix * at; }',
      fragmentShader: 'uniform vec3 tint; varying vec3 n, e; void main(){ float r = 1. - abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(tint * (.10 + .95 * pow(r, 2.)), 1.); }',
    })
    const group = new THREE.Group()
    const kinds = Object.entries(models).map(([type, model]) => {
      const one = new THREE.Group()
      for (const part of model.parts) one.add(new THREE.Mesh(part.geometry, material))
      group.add(one)
      return [type, one] as const
    })
    group.visible = false
    return { group, material, show(type: PieceSymbol) { for (const [t, one] of kinds) one.visible = t === type } }
  }, [models])
}

export function Pieces({ models, forms }: { models: Models; forms: Forms }) {
  const particles = useMemo(() => new Particles(), [])
  const animator = useMemo(() => new Animator(particles), [particles])
  // Two bodies of each kind for each side, so two pieces can be alive at once.
  const made = useRef(new Map<Form, Record<Color, Living[]>>())
  const living = useMemo(() => Object.fromEntries(Object.entries(forms).map(([type, form]) => {
    const Body = type === 'n' ? Steed : Walker, kind = type as PieceSymbol, pair = (c: Color) => [0, 1].map(() => new Body(form, models[kind], c, particles, kind))
    if (!made.current.has(form)) made.current.set(form, { w: pair('w'), b: pair('b') })
    return [type, made.current.get(form)!]
  })), [forms, models, particles])
  const spirit = useSpirit(models)
  animator.living = living
  const pieces = useStore((s) => s.pieces)
  // A promoting pawn keeps its look until it arrives.
  const [types, setTypes] = useState<Record<string, PieceSymbol>>({})
  const ids = pieces.map((p) => p.id).join()

  useLayoutEffect(() => {
    animator.typeOf = (id) => useStore.getState().pieces.find((p) => p.id === id)?.type ?? 'p'
    animator.onPromoted = (id, type) => setTypes((t) => ({ ...t, [id]: type }))
    const place = () => {
      const { pieces } = useStore.getState()
      setTypes(Object.fromEntries(pieces.map((p) => [p.id, p.type])))
      animator.place(pieces)
    }
    place()
    if (import.meta.env.DEV) Object.assign(window, {
      __animator: animator,
      __placed: () => useStore.getState().pieces.every((p) => {
        const o = animator.actors.get(p.id)!.object
        return p.square ? o.visible && o.position.distanceTo(squareToWorld(p.square)) < 1e-6 : !o.visible
      }),
    })
    let ending: ReturnType<typeof setTimeout>
    const stop = useStore.subscribe((s) => s.move, ({ event, dropped }) => {
      if (!event) return place()
      animator.play(event, dropped)
      const { check, result } = useStore.getState()
      if (calm() || (!check && !result)) return
      clearTimeout(ending)
      ending = setTimeout(() => {
        if (result?.by === 'checkmate') particles.checkmate()
        else if (check) { const v = squareToWorld(check); particles.check(v.x, v.z) }
      }, live.lands * 1000 + 200)
    })
    return () => { stop(); clearTimeout(ending) }
  }, [animator, particles, ids])

  useEffect(() => { live.shadowsDirty = true }, [models, types])
  const drag = useRef<string | null>(null)
  useFrame(({ camera, size, gl }, passed) => {
    // Tests can slow time down to look at one moment.
    const { __pace } = window as unknown as { __pace?: (delta: number) => number }, delta = import.meta.env.DEV && __pace ? __pace(passed) : passed
    animator.update(Math.min(delta, 0.25))
    // The carried piece follows the pointer; when let go without a move it returns home.
    if (live.dragging && !animator.waiting(live.dragging)) {
      const s = useStore.getState(), p = s.pieces.find((x) => x.id === live.dragging), alive = !!p?.square && animator.rides(p.id, p.type), o = animator.actors.get(live.dragging)?.object
      if (drag.current !== live.dragging) {
        if (!alive) animator.finish([live.dragging])
        drag.current = live.dragging
        if (alive) { squareToWorld(p.square!, spirit.group.position); spirit.group.rotation.y = facing(p.color); spirit.show(p.type); spirit.material.uniforms.tint.value.copy(TINT[p.color]) }
      }
      if (alive) animator.hold(p, delta)
      spirit.group.visible = alive
      const carried = alive ? spirit.group : o
      if (carried) { carried.position.lerp(live.dragPoint, 1 - Math.exp(-delta * 28)); live.shadowsDirty = true }
    } else if (!live.dragging && drag.current) {
      const id = drag.current
      drag.current = null
      spirit.group.visible = false
      const s = useStore.getState()
      const p = s.pieces.find((x) => x.id === id)
      const waiting = s.promoting && p?.square === s.promoting.from
      if (p && !animator.moving(id) && !waiting) animator.home(p)
    }
    const fov = (camera as THREE.PerspectiveCamera).fov
    particles.update(delta, (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360)))
  })

  return (
    <>
      {pieces.map((p) => {
        const type = types[p.id] ?? p.type
        const m = models[type]
        return (
          <group key={p.id} ref={(object) => { if (object) animator.actors.set(p.id, { object, color: p.color }); else animator.actors.delete(p.id) }}>
            {m.parts.map((part, i) => <mesh key={type + i} geometry={part.geometry} material={part[p.color]} castShadow={part.w !== GOLD} receiveShadow />)}
          </group>
        )
      })}
      {Object.values(living).flatMap((l) => [...l.w, ...l.b]).map((l) => <primitive key={l.group.uuid} object={l.group} />)}
      <primitive object={spirit.group} />
      <primitive object={particles.points} />
      <primitive object={particles.shards} />
    </>
  )
}
