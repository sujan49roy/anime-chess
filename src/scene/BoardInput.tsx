import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import type { Square } from '../game/rules'
import { actions, canMove, movable, useStore } from '../store'
import type { Models } from './models'
import { buzz } from '../phone'
import { live, squareToWorld, worldToSquare } from './stage'

/** How high a carried piece hangs. Under a finger it hangs higher, so that it can be seen. */
const LIFT = 0.45, HELD = 1.15

/**
 * Drag a piece, or click it and then click a square. A press on your own piece
 * never reaches the camera controls; a press anywhere else turns the view.
 */
export function BoardInput({ models }: { models: Models }) {
  const { gl, camera } = useThree()
  useEffect(() => {
    const el = gl.domElement.parentElement!
    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), hit = new THREE.Vector3()
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const box = new THREE.Box3()
    let press: { id: number; touch: boolean; x: number; y: number; from: Square | null; goal: Square | null; was: boolean; moved: boolean } | null = null

    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
      ray.setFromCamera(pointer, camera)
    }
    /** The square under the pointer, counting a tall piece as part of its square. */
    const pick = (): Square | null => {
      let best: Square | null = null, near = Infinity
      const mine = movable()
      for (const p of useStore.getState().pieces) {
        if (!p.square) continue
        const c = squareToWorld(p.square), h = models[p.type].height
        // Where pieces overlap on screen, one that can move wins over one that cannot.
        const stuck = p.color === mine && !canMove(p.square) ? 100 : 0
        // A wide foot and a slimmer body, so a piece does not cover the one behind it.
        for (const [r, low, high] of [[0.33, 0, 0.3], [0.2, 0.3, h]]) {
          box.min.set(c.x - r, low, c.z - r); box.max.set(c.x + r, high, c.z + r)
          if (ray.ray.intersectBox(box, hit)) { const d = hit.distanceTo(ray.ray.origin) + stuck; if (d < near) { near = d; best = p.square } }
        }
      }
      if (best) return best
      return ray.ray.intersectPlane(ground, hit) ? worldToSquare(hit.x, hit.z) : null
    }
    const flat = () => (ray.ray.intersectPlane(ground, hit) ? worldToSquare(hit.x, hit.z) : null)
    /** A legal destination aimed at near its centre, which counts even behind the head of another piece. */
    const aimed = (within: number) => {
      const s = flat()
      if (!s || !useStore.getState().targets.includes(s)) return null
      const c = squareToWorld(s)
      return Math.hypot(hit.x - c.x, hit.z - c.z) < within ? s : null
    }
    const colorAt = (s: Square | null) => useStore.getState().pieces.find((p) => p.square === s)?.color

    const drop = (from: Square, to: Square, dropped: boolean) => { if (actions.tryMove(from, to, dropped)) live.movedAt = performance.now() }

    const down = (e: PointerEvent) => {
      if (press || !e.isPrimary || e.button !== 0) return
      const mine = movable()
      aim(e)
      // Pressing the chosen piece again means that piece, even where its head covers a legal square.
      const over = mine ? pick() : null
      const goal = over && over === useStore.getState().selected ? null : mine ? aimed(e.pointerType === 'mouse' ? 0.3 : 0.42) : null
      const s = goal ? null : over
      const own = !!s && colorAt(s) === mine
      press = { id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, from: own ? s : null, goal, was: own && useStore.getState().selected === s, moved: false }
      // Clicking an own piece that is also a legal target cannot happen, so selecting is always right.
      if (own) {
        e.stopPropagation()
        actions.select(s)
        if (press.touch) buzz(8)
        // The drag carries on when the pointer leaves the window.
        try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
      }
    }
    const move = (e: PointerEvent) => {
      if (!press) {
        if (e.pointerType === 'mouse' && movable()) { aim(e); const s = pick(); el.style.cursor = s && (colorAt(s) === movable() || useStore.getState().targets.includes(s)) ? 'grab' : '' }
        return
      }
      if (e.pointerId !== press.id) return
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > (e.pointerType === 'mouse' ? 4 : 9)) press.moved = true
      if (!press.from || !press.moved) return
      aim(e)
      if (!live.dragging) {
        const id = useStore.getState().pieces.find((p) => p.square === press!.from)?.id
        if (!id || useStore.getState().selected !== press.from) return
        live.dragging = id
        el.style.cursor = 'grabbing'
      }
      // The square under the pointer is the one that counts, so follow the board surface.
      if (ray.ray.intersectPlane(ground, hit)) live.dragPoint.set(THREE.MathUtils.clamp(hit.x, -5.5, 5.5), press.touch ? HELD : LIFT, THREE.MathUtils.clamp(hit.z, -5.5, 5.5))
      const over = worldToSquare(live.dragPoint.x, live.dragPoint.z)
      const next = over && useStore.getState().targets.includes(over) ? over : null
      if (next && next !== live.hover) { live.hear('aim', live.dragPoint); if (press.touch) buzz(6) }
      live.hover = next
    }
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return
      const p = press
      press = null
      el.style.cursor = ''
      if (live.dragging) {
        const over = worldToSquare(live.dragPoint.x, live.dragPoint.z)
        const before = useStore.getState().move.seq
        if (e.type !== 'pointercancel' && over && p.from && over !== p.from) drop(p.from, over, true)
        // It goes home by itself when it may not stand there.
        if (p.from && useStore.getState().move.seq === before && !useStore.getState().promoting) live.hear('slide', squareToWorld(p.from))
        live.dragging = null
        live.hover = null
        return
      }
      if (p.moved || e.type === 'pointercancel') return
      const { selected, targets } = useStore.getState()
      if (p.from) { if (p.was) actions.select(null); return }
      if (!selected) return
      aim(e)
      const s = [p.goal, pick(), flat()].find((x) => x && targets.includes(x))
      if (s) drop(selected, s, false)
      else actions.select(null)
    }
    if (import.meta.env.DEV) Object.assign(window, {
      __project: (s: Square, up = 0) => {
        const v = squareToWorld(s).setY(up).project(camera), r = el.getBoundingClientRect()
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
      },
      __cam: () => camera.position.toArray().map((n) => n.toFixed(2)).join(),
    })
    el.addEventListener('pointerdown', down, true)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
      live.dragging = null
    }
  }, [gl, camera, models])
  return null
}
