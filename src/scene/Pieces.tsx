import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { PieceSymbol } from '../game/rules'
import { useStore } from '../store'
import { Animator } from './animator'
import { GOLD, type Models } from './models'
import { Particles } from './particles'
import { live, reducedMotion, squareToWorld } from './stage'

export function Pieces({ models }: { models: Models }) {
  const particles = useMemo(() => new Particles(), [])
  const animator = useMemo(() => new Animator(particles), [particles])
  const pieces = useStore((s) => s.pieces)
  // A promoting pawn keeps its look until it arrives.
  const [types, setTypes] = useState<Record<string, PieceSymbol>>({})
  const ids = pieces.map((p) => p.id).join()

  useLayoutEffect(() => {
    animator.onPromoted = (id, type) => setTypes((t) => ({ ...t, [id]: type }))
    const place = () => {
      const { pieces } = useStore.getState()
      setTypes(Object.fromEntries(pieces.map((p) => [p.id, p.type])))
      animator.place(pieces)
    }
    place()
    if (import.meta.env.DEV) Object.assign(window, {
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
      if (reducedMotion() || (!check && !result)) return
      clearTimeout(ending)
      ending = setTimeout(() => {
        if (result?.by === 'checkmate') particles.checkmate()
        else if (check) { const v = squareToWorld(check); particles.check(v.x, v.z) }
      }, dropped ? 250 : 1000)
    })
    return () => { stop(); clearTimeout(ending) }
  }, [animator, particles, ids])

  useEffect(() => { live.shadowsDirty = true }, [models, types])
  const drag = useRef<string | null>(null)
  useFrame(({ camera, size, gl }, delta) => {
    animator.update(Math.min(delta, 0.25))
    // The carried piece follows the pointer; when let go without a move it returns home.
    if (live.dragging) {
      if (drag.current !== live.dragging) { animator.finish(); drag.current = live.dragging }
      const o = animator.actors.get(live.dragging)?.object
      if (o) { o.position.lerp(live.dragPoint, 1 - Math.exp(-delta * 28)); live.shadowsDirty = true }
    } else if (drag.current) {
      const id = drag.current
      drag.current = null
      const s = useStore.getState()
      const p = s.pieces.find((x) => x.id === id)
      const waiting = s.promoting && p?.square === s.promoting.from
      if (!animator.busy && !waiting) animator.place(s.pieces)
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
      <primitive object={particles.points} />
      <primitive object={particles.shards} />
    </>
  )
}
