import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Color, MoveEvent, PieceSymbol, Square } from '../game/rules'
import { now } from '../clock'
import { calm, useSettings } from '../settings'
import { useStore } from '../store'
import { setFar } from './far'
import { Animator, EVEN } from './animator'
import { AFRAID } from './drama'
import { loadCharacter } from './court'
import { afterBoard } from './gltf'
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
  const spirit = useSpirit(models), chase = useRef<{ film: NonNullable<typeof live.film>; a: THREE.Vector3; b: THREE.Vector3; goes: number; lands: number } | null>(null)
  const { gl, scene, camera } = useThree()
  // Both kings get the faces they are afraid with, made ready before anyone needs them.
  useEffect(() => {
    const kings = living.k as Record<Color, Walker[]> | undefined
    if (!kings) return
    void afterBoard.then(() => Promise.all((['w', 'b'] as const).map((c) => loadCharacter(`${c}king`).then((model) => {
      for (const king of kings[c]) gl.compileAsync(king.know(model), camera, scene).catch(() => {})
    }).catch((e) => console.warn('A king has to do without his true face.', e)))))
  }, [living, gl, scene, camera])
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
    /** The check that everyone on the board has seen by now. */
    let danger = false
    /** The king who is checkmated is still afraid, and those around him with him. */
    let dying = false
    const feel = () => {
      const { check, checkers, selected, targets, pieces, result: ended, replay } = useStore.getState(), result = replay ? null : ended, on = (s: Square) => pieces.find((p) => p.square === s), at = (s: Square) => squareToWorld(s)
      const marked = new Set(selected ? targets.flatMap((t) => on(t)?.id ?? []) : []), king = check && danger && (!result || dying) ? on(check) : null, winner = result?.by === 'checkmate' && danger && !dying ? result.winner : null
      animator.mood = calm() || (!king && !marked.size && !winner) ? EVEN : { king: king ? { id: king.id, at: at(check!) } : null, threats: king ? checkers.map((s) => ({ id: on(s)!.id, at: at(s) })) : [], marked, by: selected && at(selected), winner }
    }
    /** The camera goes along beside a move that is shown again. A capture has a view of its own. */
    const shoot = (e: MoveEvent) => {
      chase.current = null
      if (e.captured && animator.wakes(e)) return
      const a = squareToWorld(e.from), b = squareToWorld(e.to), way = b.clone().sub(a).normalize(), t = live.clock, goes = t + (live.alive?.goes ?? 0), lands = t + live.lands
      const others = [...animator.actors].flatMap(([id, { object: o }]) => (id !== e.id && o.visible ? [o.position.clone()] : []))
      live.film = { at: a.clone(), way, others, from: t + 0.05, until: lands + 1.6, blow: lands, reach: 1.3 }
      chase.current = { film: live.film, a, b, goes, lands }
    }
    const stop = useStore.subscribe((s) => s.move, ({ event, dropped, seq }) => {
      danger = dying = false
      if (!event) return place()
      animator.play(event, dropped)
      feel()
      const { check, checkers, result: ended, pieces, replay } = useStore.getState(), result = replay ? null : ended
      const still = () => useStore.getState().move.seq === seq
      if (replay) {
        shoot(event)
        const acts = (live.settled - now()) / 1000
        live.settled = now() + (acts / live.pace + (replay === 'last' ? Animator.QUIET : 0)) * 1000
        // The last picture is the face of the king who has nowhere left to go.
        if (replay === 'last' && check) animator.after(acts, () => {
          if (!still()) return
          const v = squareToWorld(check), king = pieces.find((p) => p.square === check)!, threat = squareToWorld(checkers[0])
          live.pace = 1
          animator.quietly(king.id, threat); animator.portrait(king.id, v, facing(king.color), threat)
        })
      }
      if (!check && !result) return
      if (result?.by === 'checkmate') {
        const king = (c: Color) => pieces.find((p) => p.type === 'k' && p.color === c)!.id, loser = king(result.winner === 'w' ? 'b' : 'w'), threat = squareToWorld(checkers[0])
        if (calm()) {
          live.settled += Animator.QUIET * 1000
          return animator.after(live.lands + 0.2, () => { if (still()) animator.quietly(loser, threat) })
        }
        live.settled += Animator.LAST * 1000
        animator.after(live.lands, () => { if (still()) { danger = dying = true; feel(); animator.finale(king(result.winner!), loser, threat) } })
        animator.after(live.lands + AFRAID, () => { if (still()) { danger = false; feel() } })
        animator.after(live.lands + Animator.LAST, () => { if (still()) { danger = true; dying = false; feel(); particles.checkmate() } })
      } else if (check && !calm() && replay !== 'last') animator.after(live.lands + 0.25, () => {
        if (!still()) return
        const v = squareToWorld(check), king = pieces.find((p) => p.square === check)!
        danger = true; feel()
        particles.check(v.x, v.z); live.hear('afraid', v)
        animator.fear(king.id, squareToWorld(checkers[0]))
      })
    })
    const chosen = useStore.subscribe((s) => s.selected, feel), eased = useSettings.subscribe((s, was) => { if (s.calm !== was.calm) { danger = false; place() } })
    return () => { stop(); chosen(); eased() }
  }, [animator, particles, ids])

  useEffect(() => { live.shadowsDirty = true }, [models, types])
  const drag = useRef<string | null>(null)
  useFrame(({ camera, size, gl }, passed) => {
    // Tests can slow time down to look at one moment.
    const { __pace } = window as unknown as { __pace?: (delta: number) => number }, delta = (import.meta.env.DEV && __pace ? __pace(passed) : passed) * live.pace
    if (useStore.getState().paused) return // a picture may still be drawn, when the window changes its size
    animator.update(Math.min(delta, 0.25))
    const along = chase.current
    if (along && along.film === live.film) along.film.at.lerpVectors(along.a, along.b, THREE.MathUtils.smoothstep(live.clock, along.goes, along.lands))
    // From out in the sky the pieces are a few dots high, and a fraction of their faces is enough.
    const small = camera.position.length() > 62
    for (const { object } of animator.actors.values()) for (const m of object.children) setFar(m as THREE.Mesh, small, 40)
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
    particles.power.update(Math.min(delta, 0.1), camera.position)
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
      <primitive object={particles.power.group} />
    </>
  )
}
