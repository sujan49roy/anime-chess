import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { FIGURES, ISLETS } from '../characters'
import { calm } from '../settings'
import { actions, useStore } from '../store'
import { useStory } from '../story/progress'
import { heavens } from './Sky'
import { live } from './stage'
import { war } from './rage'

interface Pose { r: number; phi: number; theta: number; x: number; y: number; z: number }
/** Seen from the side, with the light on the left, the dark on the right and the duel between them. */
const FAR = { r: 86, phi: 1.32, theta: 1.5, x: 0, y: 9, z: 0 }
/** Where the camera comes out of the clouds. */
const CLOUDS = { r: 168, phi: 1.32, theta: 0.8, x: 0, y: 8, z: 0 }
const SEAT = { phi: 1.08, x: 0, y: 0.7, z: 0 }
const ENTER_AT = 40
const MIN = 5, MAX = 210
/** The closest look at anything out in the open. */
const NEAR = 12
/** How far from the board the point looked at may be carried, and how far above and below it. */
const ROAM = 190, DEEP = -110, HIGH = 130
/** No flight passes through the arena itself: it is held this far from its middle. */
const KEEP = 31
/** Units a second for a held key, as a share of the distance looked over. */
const STRIDE = 0.45
/** The flight into the war after a story, seen from White's side; Black's is its mirror image. Where the eye is, and what it looks at. */
const PATH: [eye: Spot, aim: Spot][] = [
  [[-74, 41, 9], [-118, 47, 0]], [[-52, 34, 26], [-116, 40, 4]], [[-42, 12, 50], [-72, 2, 16]], [[-34, 3, 40], [-74, -2, -26]],
  [[4, 20, 64], [30, 10, -60]], [[40, 26, 66], [8, 4, -20]], [[14, 22, 46], [0, 3, -4]],
]
const LONG = 10.5
type Spot = [number, number, number]
/** How quickly the view catches up with the hand, per second. Higher is tighter. */
const GLIDE = 9
const UP = new THREE.Vector3(0, 1, 0)
/** Where to film a fight from: beside the two, as near to where the viewer already is as the other pieces allow. */
function viewpoint({ at, way, others }: NonNullable<typeof live.film>, viewer: THREE.Vector3, wide: number, out: THREE.Vector3) {
  const spot = new THREE.Vector3(), own = Math.sign(way.z * (viewer.x - at.x) - way.x * (viewer.z - at.z)) || 1
  let best = Infinity
  for (const side of [own, -own]) for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) for (const high of [0, 1, 2]) {
    const reach = (3.7 - high * 0.25) * wide
    spot.set(way.z, 0, -way.x).multiplyScalar(side * reach).applyAxisAngle(UP, turn)
    let cost = (side === own ? 0 : 0.7) + Math.abs(turn) * 0.7 + high * 0.35
    for (const o of others) {
      const x = o.x - at.x, z = o.z - at.z, k = (x * spot.x + z * spot.z) / reach ** 2
      if (k < -0.02 || k > 1.25) continue
      // The view narrows from the two fighters down to the eye, and passes over heads the higher it is.
      const off = Math.abs(x * spot.z - z * spot.x) / reach, clear = 0.45 + 0.8 * (1 - Math.min(1, k)), over = (1.75 + high * 0.95) * wide * k > 1.75 ? 0.25 : 1
      if (off < clear) cost += (1 - off / clear) * (1 + 1.6 * k) * over
    }
    if (cost < best) { best = cost; out.copy(spot).setY((1.75 + high * 0.95) * wide) }
  }
  return out
}
const { lerp, smoothstep, clamp } = THREE.MathUtils

/**
 * The camera, moved by drag, wheel and pinch. Input only changes `goal`; every
 * frame the real view eases towards it by elapsed time, so it glides to a stop
 * and feels the same at any frame rate. Nothing here crosses the network.
 */
export function CameraRig() {
  const { camera, size, gl } = useThree()
  const aspect = useRef(1)
  aspect.current = size.width / size.height
  const now = useRef<Pose>({ ...FAR }), goal = useRef<Pose>({ ...FAR })
  const tween = useRef<gsap.core.Tween | null>(null)
  /** True while entering the arena, when a hand on the view does not stop the flight. */
  const locked = useRef(false)
  /** Keys held down now, and the way each one carries the view: across, up, ahead. */
  const reel = useRef({ film: null as typeof live.film, weight: 0, eye: new THREE.Vector3() }), eye = useRef(new THREE.Vector3()), aim = useRef(new THREE.Vector3())
  const held = useRef(new Map<string, Spot>())

  useEffect(() => {
    const el = gl.domElement
    const near = () => Math.min(30, Math.max(12.6, 11.4 / Math.min(aspect.current, 1.1)))
    /** Tall screens look from a little higher and further out, so the whole arena fits across. */
    const tall = () => aspect.current < 0.9
    const far = (): Pose => ({ ...FAR, r: tall() ? 112 : FAR.r })
    const seat = (): Pose => ({ ...SEAT, phi: tall() ? 0.88 : SEAT.phi, r: near(), theta: closest(useStore.getState().view === 'w' ? 0 : Math.PI) })
    const closest = (theta: number) => {
      const turn = theta - now.current.theta
      return now.current.theta + Math.atan2(Math.sin(turn), Math.cos(turn))
    }
    /** From anywhere in the sky to the seat or the open view: first up out of the depths, then in. */
    const from = (eye: THREE.Vector3, aim: THREE.Vector3): Pose => {
      const d = eye.clone().sub(aim), b = new THREE.Spherical().setFromVector3(d)
      return { r: b.radius, phi: b.phi, theta: b.theta, x: aim.x, y: aim.y, z: aim.z }
    }
    const fly = (to: Pose, duration: number, done?: () => void, ease = 'power3.inOut', arc = 0) => {
      tween.current?.kill()
      const finish = () => { tween.current = null; locked.current = false; Object.assign(goal.current, now.current); done?.() }
      if (calm()) { Object.assign(now.current, to); return finish() }
      // The way in rises over the wall and comes down into the seat, instead of cutting through the stone.
      const from = { ...now.current }, path = { t: 0 }, over = from.phi > 1.45 ? 0 : arc * Math.min(1, Math.abs(from.r - to.r) / 40), below = from.phi > 1.6 && to.r < ENTER_AT
      tween.current = gsap.to(path, {
        t: 1, duration, ease, onComplete: finish, onUpdate: () => {
          const { t } = path, lift = Math.sin(Math.min(1, t * 1.06) * Math.PI) * over
          for (const key of ['r', 'phi', 'theta', 'x', 'y', 'z'] as const) now.current[key] = lerp(from[key], to[key], t)
          // Coming from underneath, it swings round to the open side before it closes in.
          if (below) { now.current.phi = lerp(from.phi, to.phi, smoothstep(t, 0, 0.55)); now.current.r = lerp(Math.max(from.r, 48), to.r, smoothstep(t, 0.4, 1)); if (t < 0.3) now.current.r = lerp(from.r, Math.max(from.r, 48), smoothstep(t, 0, 0.3)) }
          now.current.phi = Math.max(0.3, now.current.phi - lift)
        },
      })
    }
    /** A hand on the view always wins over a flight, except while entering or leaving the arena. */
    const grab = () => {
      if (locked.current) return false
      tween.current?.kill()
      if (tween.current) Object.assign(goal.current, now.current)
      tween.current = null
      live.idle = false
      live.film = null
      return true
    }

    /** The way in after a story: out of the white of the clash, past the giants and the hosts, down behind the player's own side. */
    const arrive = () => {
      const s = useStore.getState().view === 'w' ? 1 : -1, end = seat(), last = new THREE.Vector3().setFromSphericalCoords(end.r, end.phi, s > 0 ? 0 : Math.PI)
      const eyes = new THREE.CatmullRomCurve3([...PATH.map(([e]) => new THREE.Vector3(e[0], e[1], e[2] * s)), last.clone().add(new THREE.Vector3(end.x, end.y, end.z))], false, 'centripetal')
      const aims = new THREE.CatmullRomCurve3([...PATH.map(([, a]) => new THREE.Vector3(a[0], a[1], a[2] * s)), new THREE.Vector3(end.x, end.y, end.z)], false, 'centripetal')
      const path = { t: 0 }, eye = new THREE.Vector3(), aim = new THREE.Vector3()
      const at = (t: number) => { const p = from(eyes.getPoint(t, eye), aims.getPoint(t, aim)); p.theta = closest(p.theta); Object.assign(now.current, p) }
      const land = () => { tween.current = null; locked.current = false; actions.setPhase('play'); Object.assign(goal.current, now.current) }
      tween.current?.kill()
      locked.current = true
      live.idle = false
      document.body.classList.add('arriving')
      at(0)
      // The gods strike as the view opens.
      heavens.blow = true
      tween.current = gsap.to(path, { t: 1, duration: LONG, ease: 'sine.inOut', onUpdate: () => { at(path.t); if (path.t > 0.9 && useStore.getState().phase !== 'play') { document.body.classList.remove('arriving'); actions.setPhase('play') } }, onComplete: land })
      const skip = () => { if (!tween.current || path.t > 0.86) return; actions.setPhase('play'); fly(seat(), 1.8, undefined, 'power2.inOut', 0.4); locked.current = true }
      const once = (e: Event) => { if (e instanceof KeyboardEvent && e.repeat) return; stopSkip(); skip() }
      const stopSkip = () => { document.body.classList.remove('arriving'); clearTimeout(ready); for (const t of ['pointerdown', 'keydown', 'wheel'] as const) removeEventListener(t, once) }
      // The click that ended the story must not also end this.
      const ready = setTimeout(() => { for (const t of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(t, once, { passive: true }) }, 900)
      stopArrival = stopSkip
      tween.current.then(stopSkip)
    }
    let stopArrival = () => {}, story = false
    // The story ends in white. It lies over the first moment here too, and clears as the war opens.
    let white: HTMLElement | null = null
    const lift = () => { const w = white; white = null; if (w) { w.classList.add('gone'); setTimeout(() => w.remove(), 1700) } }
    live.enterArena = () => {
      if (locked.current) return
      if (story) { story = false; lift(); if (!calm()) return arrive() }
      actions.setPhase('play')
      live.idle = false
      locked.current = true
      // Further away takes longer, so the ground never rushes at anyone.
      const n = now.current
      fly(seat(), Math.min(5, 2.6 + Math.hypot(n.x, n.y, n.z) / 70 + Math.max(0, n.r - 60) / 90), undefined, 'power2.inOut', 0.55)
    }
    live.resetView = () => { live.idle = false; fly(useStore.getState().phase === 'play' ? seat() : { ...far(), theta: closest(FAR.theta) }, 1.1) }
    if (import.meta.env.DEV) Object.assign(window, { __view: (r: number, phi: number, theta: number, x: number, y: number, z: number) => { tween.current?.kill(); tween.current = { kill() {} } as gsap.core.Tween; Object.assign(now.current, { r, phi, theta, x, y, z }) } })
    const stopView = useStore.subscribe((s) => s.view, () => { if (useStore.getState().phase === 'play') fly(seat(), 1.3) })
    const stopPhase = useStore.subscribe((s) => s.phase, (phase, before) => {
      if (before !== 'landing' || phase !== 'universe') return
      // Behind a story still on the screen, the view waits where the war will open.
      story = useStory.getState().open === 'story'
      if (story) { white = document.createElement('div'); white.className = 'dawn'; document.body.append(white); setTimeout(lift, 4000) }
      Object.assign(now.current, CLOUDS)
      const invited = actions.invitedTo()
      fly(far(), 4.2, () => { if (invited || live.direct) { live.direct = false; live.enterArena() } else live.idle = !calm() }, 'power2.out')
    })

    // Drag, pan, pinch
    const touches = new Map<number, { x: number; y: number }>()
    let start = { x: 0, y: 0 }, moving = false, pan = false, gap = 0, mid = { x: 0, y: 0 }
    const right = new THREE.Vector3(), ahead = new THREE.Vector3()
    const turn = (dx: number, dy: number) => {
      const g = goal.current, k = (Math.PI * 0.95) / el.clientHeight
      g.theta -= dx * k
      g.phi -= dy * k
    }
    const slide = (dx: number, dy: number) => {
      const g = goal.current, k = (2 * g.r * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / el.clientHeight
      if (useStore.getState().phase === 'universe') {
        // Out in the open the sky moves with the hand, up and down as well as across.
        right.setFromMatrixColumn(camera.matrix, 0); ahead.setFromMatrixColumn(camera.matrix, 1)
        for (const [i, key] of (['x', 'y', 'z'] as const).entries()) g[key] += (-right.getComponent(i) * dx + ahead.getComponent(i) * dy) * k
        return
      }
      right.set(Math.cos(g.theta), 0, -Math.sin(g.theta)); ahead.set(-Math.sin(g.theta), 0, -Math.cos(g.theta))
      g.x += (-right.x * dx + ahead.x * dy) * k
      g.z += (-right.z * dx + ahead.z * dy) * k
    }
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
    /** Changes the distance by a percentage and keeps the point under the cursor where it is. */
    const zoom = (factor: number, clientX: number, clientY: number) => {
      const g = goal.current, open = useStore.getState().phase === 'universe', r = clamp(g.r * factor, open ? NEAR : MIN, MAX), f = r / g.r
      const box = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera)
      if (open) {
        // Towards whatever the pointer is on. Once close, the view flies on through the sky instead of stopping.
        const reach = factor < 1 ? g.r * (1 - f) + (g.r * factor < NEAR ? (NEAR - g.r * factor) * 1.4 : 0) : 0, d = ray.ray.direction, home = Math.hypot(g.x, g.y - 4, g.z)
        if (factor < 1 && home < 30 && g.r < 100) { for (const [key, to] of [['x', 0], ['y', 4], ['z', 0]] as const) g[key] += (to - g[key]) * (1 - f) }
        else if (reach) { ahead.set(-Math.sin(g.phi) * Math.sin(g.theta), -Math.cos(g.phi), -Math.sin(g.phi) * Math.cos(g.theta)); g.x += d.x * reach - ahead.x * (g.r - r); g.y += d.y * reach - ahead.y * (g.r - r); g.z += d.z * reach - ahead.z * (g.r - r) }
        g.r = r
        return
      }
      plane.constant = -now.current.y
      if (g.r < ENTER_AT && ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < 24) { g.x += (hit.x - g.x) * (1 - f); g.z += (hit.z - g.z) * (1 - f) }
      g.r = r
    }

    const down = (e: PointerEvent) => {
      if (useStore.getState().phase === 'landing') return
      if (e.pointerType === 'mouse' ? e.button > 2 : touches.size >= 2) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
      if (touches.size === 1) { start = { x: e.clientX, y: e.clientY }; moving = false; pan = e.button === 2 || e.button === 1 || e.shiftKey }
      else { const [a, b] = [...touches.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; moving = grab() }
    }
    const move = (e: PointerEvent) => {
      const t = touches.get(e.pointerId)
      if (!t) return
      const dx = e.clientX - t.x, dy = e.clientY - t.y
      if (touches.size === 1) {
        // A small slip of the hand is still a click.
        if (!moving) {
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < (e.pointerType === 'mouse' ? 4 : 9) || !grab()) return
          moving = true
          t.x = e.clientX; t.y = e.clientY
          return
        }
        t.x = e.clientX; t.y = e.clientY
        if (pan) slide(dx, dy); else turn(dx, dy)
        live.stirred = performance.now()
        return
      }
      t.x = e.clientX; t.y = e.clientY
      if (!moving) return
      const [a, b] = [...touches.values()], g = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (g > 1 && gap > 1) zoom(gap / g, m.x, m.y)
      slide(m.x - mid.x, m.y - mid.y)
      gap = g; mid = m
      live.stirred = performance.now()
    }
    const up = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return
      // One finger left after a pinch carries on as a drag.
      if (touches.size === 1) { const [t] = touches.values(); start = { ...t }; pan = false }
      if (touches.size) return
      // A click, not a drag, on the arena goes down to the board.
      if (!moving && !pan && e.type === 'pointerup' && useStore.getState().phase === 'universe' && pointed(e) === 'arena') live.enterArena()
      moving = false
    }
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !touches.size && useStore.getState().phase === 'universe') el.style.cursor = pointed(e) === 'arena' ? 'pointer' : 'grab' }
    let tail = -1e9
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      // The spin that carried the player into the arena must not go on zooming after the landing.
      if (locked.current || e.timeStamp - tail < 250) { tail = e.timeStamp; return }
      if (useStore.getState().phase === 'landing' || !grab()) return
      // Lines and pages become pixels, and one notch of any mouse counts the same as a short trackpad swipe.
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)
      const step = clamp(px * (e.ctrlKey ? 6 : 1), -120, 120)
      zoom(Math.exp(step * 0.0013), e.clientX, e.clientY)
      live.stirred = performance.now()
    }
    const twice = (e: MouseEvent) => {
      const s = useStore.getState()
      // Two quick clicks that chose or moved a piece are not a request to reset the view.
      if (s.phase === 'landing' || s.selected || live.dragging || performance.now() - live.movedAt < 700) return
      if (locked.current) return
      const to = s.phase === 'universe' ? pointed(e) : null
      if (to === 'arena') live.enterArena()
      else if (to) fly(to, 2.2)
      else live.resetView()
    }
    /** Whoever or whatever the pointer is on out there, and a good place to see it from. */
    const ball = new THREE.Sphere()
    const pointed = (e: MouseEvent): Pose | 'arena' | null => {
      const box = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera)
      let best: Pose | 'arena' | null = null, near = Infinity
      const tryOne = (x: number, y: number, z: number, r: number, to: Pose | 'arena', favour = 0) => {
        ball.center.set(x, y, z); ball.radius = r
        const at = ray.ray.intersectSphere(ball, hit), d = at ? at.distanceTo(camera.position) - favour : Infinity
        if (d < near) { near = d; best = to }
      }
      const before = (x: number, y: number, z: number, r: number): Pose => ({ r, phi: 1.36, theta: closest(Math.atan2(-x * 0.8 + 6, -z)), x, y, z })
      tryOne(0, 0, 0, 19, 'arena')
      FIGURES.forEach((f, i) => { const p = war.spots[i]; tryOne(p.x, p.y + f.size / 2, p.z, f.size * 0.6, before(p.x, p.y + f.size * 0.5, p.z, f.size * 2.3), 14) })
      for (const { at: [x, y, z], r } of ISLETS) tryOne(x, y - r * 0.4, z, r, before(x, y + 4, z, r * 4))
      for (const z of [62, -62]) tryOne(-122, 22, z, 30, { ...before(-120, 28, z, 78), phi: 1.5 })
      for (const { at, tall } of war.gods) tryOne(at.x, at.y + tall / 2, at.z, tall * 0.4, { ...before(at.x, at.y + tall * 0.48, at.z, tall * 1.25), phi: 1.5 })
      return best
    }
    // Keys fly too: W A S D or the arrows along the view, E and Q up and down.
    const KEYS: Record<string, Spot> = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] }
    const key = (e: KeyboardEvent) => {
      if (e.type === 'keyup') { held.current.delete(e.code); return }
      const on = document.activeElement
      if (e.code === 'Enter' && useStore.getState().phase === 'universe' && !useStory.getState().open && document.activeElement === document.body) return live.enterArena()
      if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey || useStore.getState().phase === 'landing' || useStory.getState().open || (on instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(on.tagName))) return
      if (!grab()) return
      e.preventDefault()
      held.current.set(e.code, KEYS[e.code])
    }
    const loose = () => held.current.clear()
    addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', loose)
    // Any sign of a person stops the slow turn; a long quiet spell in the open sky starts it again.
    let rest: ReturnType<typeof setTimeout>
    const wake = () => {
      live.idle = false
      clearTimeout(rest)
      rest = setTimeout(() => { if (useStore.getState().phase === 'universe' && !tween.current && !calm()) live.idle = true }, 20_000)
    }
    for (const t of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(t, wake, { passive: true })
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointermove', over)
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('dblclick', twice)
    el.addEventListener('contextmenu', stop)
    el.addEventListener('gesturestart', stop)
    return () => {
      stopView(); stopPhase(); stopArrival(); tween.current?.kill()
      removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', loose)
      clearTimeout(rest)
      for (const t of ['pointermove', 'pointerdown', 'keydown'] as const) removeEventListener(t, wake)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointermove', over)
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.removeEventListener(t, up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('dblclick', twice)
      el.removeEventListener('contextmenu', stop)
      el.removeEventListener('gesturestart', stop)
    }
  }, [camera, gl])

  useFrame((_, delta) => {
    const n = now.current, g = goal.current, { phase } = useStore.getState()
    if (!tween.current) {
      if (live.idle && phase === 'universe') g.theta += Math.min(delta, 0.1) * 0.045
      const dt = Math.min(delta, 0.1), out = phase === 'universe'
      for (const [across, up, ahead] of held.current.values()) {
        live.idle = false; live.stirred = performance.now()
        // In the arena the same keys turn, tilt and close in.
        if (!out) { g.theta -= across * dt * 1.3; g.phi -= up * dt * 0.9; g.r *= Math.exp(-ahead * dt * 0.9); continue }
        const pace = dt * STRIDE * clamp(g.r, 40, 110), sin = Math.sin(g.phi)
        g.x += (Math.cos(g.theta) * across - sin * Math.sin(g.theta) * ahead) * pace
        g.z += (-Math.sin(g.theta) * across - sin * Math.cos(g.theta) * ahead) * pace
        g.y += (up - Math.cos(g.phi) * ahead) * pace
      }
      if (out) {
        // Free in every direction, right round and from underneath, inside a very large sky.
        g.phi = clamp(g.phi, 0.1, 3.02)
        g.r = clamp(g.r, NEAR, MAX)
        g.y = clamp(g.y, DEEP, HIGH)
        const off = Math.hypot(g.x, g.z)
        if (off > ROAM) { g.x *= ROAM / off; g.z *= ROAM / off }
      } else {
      // Limits: never under the floor or over the top, never far from the board.
      const open = g.r < 16 ? 1.3 : g.r < 24 ? lerp(1.3, 1.02, smoothstep(g.r, 16, 24)) : lerp(1.02, 1.56, smoothstep(g.r, 26, 46))
      // Beside the seats the wall is tall, so the view climbs until the board shows over it.
      const wall = smoothstep(Math.abs(Math.sin(g.theta)), 0.52, 0.80) * smoothstep(g.r, 13, 18) * (1 - smoothstep(g.r, 41, 50))
      const low = lerp(open, Math.min(open, 0.90), wall)
      g.phi = clamp(g.phi, 0.12, low)
      g.r = clamp(g.r, MIN, MAX)
      const room = lerp(9, 6, smoothstep(g.r, 18, ENTER_AT)), off = Math.hypot(g.x, g.z)
      if (off > room) { g.x *= room / off; g.z *= room / off }
      g.y = lerp(SEAT.y, FAR.y, smoothstep(g.r, 20, 60))
      }
      const k = calm() ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * GLIDE)
      let moved = 0
      for (const key of ['r', 'phi', 'theta', 'x', 'y', 'z'] as const) {
        const d = g[key] - n[key]
        n[key] = Math.abs(d) < 1e-5 ? g[key] : n[key] + d * k
        moved += Math.abs(d) / (key === 'r' ? n.r : 1)
      }
      live.cameraBusy = moved > 0.02
      if (out) {
        // Flown straight at the arena, the view slides round it.
        const eye = camera.position.setFromSphericalCoords(n.r, n.phi, n.theta), x = eye.x + n.x, y = eye.y + n.y - 2, z = eye.z + n.z, d = Math.hypot(x, y, z)
        if (d < KEEP) { const push = KEEP / Math.max(d, 0.5) - 1; for (const p of [n, g]) { p.x += x * push; p.y += y * push; p.z += z * push } }
      }
      // Coming down to the arena by hand, the view simply goes on into it, from whichever side or height it came.
      if (out && g.r < ENTER_AT && Math.hypot(g.x, g.y - 4, g.z) < 14) { if (g.phi < 1.45) actions.setPhase('play'); else g.r = ENTER_AT }
      else if (phase === 'play' && g.r > ENTER_AT + 2) actions.setPhase('universe')
    } else live.cameraBusy = true
    camera.position.setFromSphericalCoords(n.r, n.phi, n.theta)
    camera.position.x += n.x; camera.position.y += n.y; camera.position.z += n.z
    // A capture is filmed from close by, beside the two who fight, on the side the viewer is already on.
    const film = live.film, seconds = live.clock, on = !!film && !live.dragging && !calm() && phase === 'play' && !tween.current && seconds > film.from && seconds < film.until
    if (on && reel.current.film !== film) {
      reel.current.film = film
      viewpoint(film, camera.position, Math.max(1, 1.15 / aspect.current), reel.current.eye)
    }
    const r = reel.current
    r.weight = THREE.MathUtils.damp(r.weight, on ? 1 : 0, on ? 3.4 : 2.6, Math.min(delta, 0.1))
    aim.current.set(n.x, n.y, n.z)
    if (r.film && r.weight > 0.003) {
      const k = r.weight * r.weight * (3 - 2 * r.weight), drift = (seconds - r.film.from) * 0.06 - 0.12
      eye.current.copy(r.eye).applyAxisAngle(UP, drift).add(r.film.at)
      camera.position.lerp(eye.current, k)
      aim.current.lerp(eye.current.copy(r.film.at).setY(0.72), k)
      live.cameraBusy = true
    }
    camera.lookAt(aim.current)
    if (live.tremor > 0.004 && !calm()) {
      // The ground shakes under the player too.
      const t = performance.now() / 1000, k = live.tremor * Math.min(1, n.r / 13)
      camera.position.y += Math.sin(t * 71) * 0.07 * k
      camera.position.x += Math.sin(t * 53 + 1) * 0.035 * k
      camera.rotateZ(Math.sin(t * 47 + 2) * 0.0035 * k)
    }
    // How far the eye is from the board, wherever it looks.
    live.distance = Math.max(n.r, camera.position.length() * 0.8)
  }, -1)
  return null
}
