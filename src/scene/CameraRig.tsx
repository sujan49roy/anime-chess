import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { FIGURES, ISLETS } from '../characters'
import { carry } from './drift'
import { FIELD } from './field'
import { calm } from '../settings'
import { actions, useStore } from '../store'
import { useStory } from '../story/progress'
import { FLOOR } from './Arena'
import { heavens } from './Sky'
import { live } from './stage'
import { FORM, FORMED, LONG, STRIKE, tour } from './tour'
import { war } from './rage'

interface Pose { r: number; phi: number; theta: number; x: number; y: number; z: number }
/** Seen from the side, with the light on the left and the dark on the right: the battleground in front, the stadium behind it, and the two giants high above. */
const FAR = { r: 186, phi: 1.475, theta: 1.5, x: 0, y: 20, z: 0 }
/** Where the camera comes out of the clouds. */
const CLOUDS = { r: 236, phi: 1.32, theta: 0.8, x: 0, y: 8, z: 0 }
const SEAT = { phi: 1.08, x: 0, y: 0.7, z: 0 }
/** The same seat on a phone held upright, and on one lying on its side. */
const UPRIGHT = { phi: 0.72, y: 0 }, SIDEWAYS = { r: 11.2, phi: 0.92, y: 0.5 }
/** A screen lower than this is a phone on its side. */
const LOW = 520
/** Half the height of the picture, one unit away. */
const HALF = Math.tan((46 * Math.PI) / 360)
const ENTER_AT = 40
const MIN = 3, MAX = 240
/** The closest look at anything out in the open. */
const NEAR = 12
/** How far from the board the point looked at may be carried, and how far above and below it. */
const ROAM = 190, DEEP = -110, HIGH = 130
/** Nobody flies up through the rock under the arena: from below, the view is held this far from its middle. */
const KEEP = 31
/** Units a second for a held key, as a share of the distance looked over. */
const STRIDE = 0.45
type Spot = [number, number, number]
/** How quickly the view catches up with the hand, per second. Higher is tighter. */
const GLIDE = 9
const UP = new THREE.Vector3(0, 1, 0)
/** How close the view of a fight comes at the last blow, as a share of where it began. */
const NEAREST = 0.7
/** Where to film a fight from: beside the two, as near to where the viewer already is as the other pieces allow. */
function viewpoint({ at, way, others, reach: far = 1, front }: NonNullable<typeof live.film>, viewer: THREE.Vector3, wide: number, out: THREE.Vector3) {
  const spot = new THREE.Vector3(), own = Math.sign(way.z * (viewer.x - at.x) - way.x * (viewer.z - at.z)) || 1
  let best = Infinity
  for (const side of front ? [1] : [own, -own]) for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) for (const high of [0, 1, 2]) {
    const reach = (3.7 - high * 0.25) * wide * far
    spot.set(way.z, 0, -way.x).multiplyScalar(side * reach).applyAxisAngle(UP, turn)
    let cost = (side === own || front ? 0 : 0.7) + Math.abs(turn) * 0.7 + high * 0.35
    for (const o of others) {
      const x = o.x - at.x, z = o.z - at.z, k = (x * spot.x + z * spot.z) / reach ** 2
      if (k < -0.02 || k > 1.25) continue
      // The view narrows from the two fighters down to the eye, and passes over heads the higher it is.
      const off = Math.abs(x * spot.z - z * spot.x) / reach, clear = 0.45 + 0.8 * (1 - Math.min(1, k)), over = (1.75 + high * 0.95) * wide * k > 1.75 ? 0.25 : 1
      if (off < clear) cost += (1 - off / clear) * (1 + 1.6 * k) * over
    }
    if (cost < best) { best = cost; out.copy(spot).setY(front ? 1.05 + high * 0.55 : (1.75 + high * 0.95) * wide) }
  }
  return out
}
const { lerp, smoothstep, clamp } = THREE.MathUtils

/** The lowest the eye may be at this place inside the arena: over the floor, the board, the rows of seats, and the gates and walls beside them. */
function ground(x: number, z: number) {
  const far = Math.hypot(x, z), side = Math.atan2(Math.abs(z), Math.abs(x))
  if (far > 24) return -Infinity
  const board = 1 - smoothstep(Math.max(Math.abs(x), Math.abs(z)), 4.6, 6.4), stands = (1 - smoothstep(side, 0.85, 1.02)) * smoothstep(far, 10.6, 11.8), wall = Math.max(1 - smoothstep(side, 0.34, 0.5), smoothstep(far, 14.6, 16.4))
  return FLOOR + 0.6 + board * 2 + stands * lerp(1 + Math.max(0, far - 11.6) * 0.55, 9.4, wall)
}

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
  /** The flight in after a story. */
  const riding = useRef<gsap.core.Tween | null>(null)
  /** True while entering the arena, when a hand on the view does not stop the flight. */
  const locked = useRef(false)
  /** Keys held down now, and the way each one carries the view: across, up, ahead. */
  const reel = useRef({ film: null as typeof live.film, weight: 0, eye: new THREE.Vector3() }), eye = useRef(new THREE.Vector3()), aim = useRef(new THREE.Vector3())
  const held = useRef(new Map<string, Spot>())
  /** Whether Shift is down, which flies faster. */
  const hurry = useRef(false)
  /** The view from the player's own seat, and whether the player has gone from it. */
  const seated = useRef<(() => Pose) | null>(null), strayed = useRef(false)
  /** How far the picture is moved aside, in pixels, so that an open panel does not cover the board. */
  const aside = useRef({ x: 0, y: 0, toX: 0, toY: 0, frame: 0 })

  useEffect(() => {
    const el = gl.domElement
    /** Held upright, the first row of squares just fills the width: its frame may be cut off, a finger needs the room. */
    const near = () => (tall() ? Math.min(36, 4.2 / (HALF * Math.max(0.3, aspect.current)) + 4 * Math.sin(UPRIGHT.phi)) : low() ? SIDEWAYS.r : Math.max(12.6, 11.4 / Math.min(aspect.current, 1.1)))
    /** Tall screens look from higher and further out, so the whole arena fits across. */
    const tall = () => aspect.current < 0.9
    /** A phone on its side: little height, so the view comes closer and looks down more steeply. */
    const low = () => !tall() && el.clientHeight < LOW
    const far = (): Pose => ({ ...FAR, r: tall() ? 215 : FAR.r })
    const seat = (): Pose => ({ ...SEAT, ...(tall() ? UPRIGHT : low() ? SIDEWAYS : {}), r: near(), theta: closest(useStore.getState().view === 'w' ? 0 : Math.PI) })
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

    /** The way in after a story: out of the light of the clash, past the titans and both courts, down behind the player's own side. */
    const arrive = () => {
      const end = seat(), aim = new THREE.Vector3(end.x, end.y, end.z), eye = new THREE.Vector3().setFromSphericalCoords(end.r, end.phi, useStore.getState().view === 'w' ? 0 : Math.PI).add(aim)
      const lens = camera as THREE.PerspectiveCamera, rest = lens.fov, along = tour(useStore.getState().view, { eye: eye.clone(), aim: aim.clone() }, rest, tall()), path = { t: 0 }
      const look = (fov: number) => { lens.fov = fov; lens.updateProjectionMatrix() }
      const at = (t: number) => {
        const wide = along(t, eye, aim), p = from(eye, aim)
        p.theta = closest(p.theta)
        Object.assign(now.current, p)
        // Upright, the lens opens far enough for both titans. It starts as wide as the light of the clash left it.
        look(wide + (tall() ? 30 - 18 * smoothstep(t, 9, 14) - 12 * smoothstep(t, 31, 36) : 0) + 40 * Math.max(0, 1 - t / 2.6) ** 3)
      }
      let struck = false
      const land = () => { tween.current = null; locked.current = false; look(rest); actions.setPhase('play'); Object.assign(goal.current, now.current) }
      tween.current?.kill()
      locked.current = true
      live.idle = false
      document.body.classList.add('arriving')
      at(0)
      live.muster(FORM, FORMED)
      // Carried on frame by frame below, by the same clock as the pieces, so a slow moment never makes it leap ahead.
      const flight = tween.current = gsap.to(path, {
        t: LONG, duration: LONG, ease: 'none', paused: true, onComplete: land, onUpdate: () => {
          at(path.t)
          if (!struck && path.t > STRIKE) { struck = true; heavens.blow = true }
          if (path.t > LONG - 1.6 && useStore.getState().phase !== 'play') { document.body.classList.remove('arriving'); actions.setPhase('play') }
        },
      })
      riding.current = flight
      const skip = () => {
        if (tween.current !== flight || path.t > LONG - 3) return
        if (path.t < FORM + FORMED) live.muster(1, 0.8)
        actions.setPhase('play')
        const wide = { fov: lens.fov }
        easing = gsap.to(wide, { fov: rest, duration: 1.2, ease: 'power2.out', onUpdate: () => look(wide.fov) })
        // From far out it takes a little longer, so the ground never rushes at anyone.
        fly(seat(), 2 + Math.min(1.2, eye.length() / 80), undefined, 'power2.inOut', 0.55)
        locked.current = true
      }
      const once = (e: Event) => { if (e instanceof KeyboardEvent && (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key))) return; stopSkip(); skip() }
      const stopSkip = () => { document.body.classList.remove('arriving'); clearTimeout(ready); for (const t of ['pointerdown', 'keydown', 'wheel'] as const) removeEventListener(t, once) }
      // The click that ended the story must not also end this.
      const ready = setTimeout(() => { for (const t of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(t, once, { passive: true }) }, 900)
      stopArrival = () => { stopSkip(); easing?.kill() }
      flight.then(stopSkip)
    }
    let stopArrival = () => {}, easing: gsap.core.Tween | undefined, story = false
    live.enterArena = () => {
      if (locked.current) return
      if (story) { story = false; if (!calm()) return arrive() }
      actions.setPhase('play')
      live.hear('flight', null, 0.8)
      live.idle = false
      locked.current = true
      // Further away takes longer, so the ground never rushes at anyone.
      const n = now.current
      fly(seat(), Math.min(5, 2.6 + Math.hypot(n.x, n.y, n.z) / 70 + Math.max(0, n.r - 60) / 90), undefined, 'power2.inOut', 0.55)
    }
    live.resetView = () => { live.idle = false; fly(useStore.getState().phase === 'play' ? seat() : { ...far(), theta: closest(FAR.theta) }, 1.1) }
    if (import.meta.env.DEV) Object.assign(window, { __arrive: arrive, __view: (r: number, phi: number, theta: number, x: number, y: number, z: number) => { tween.current?.kill(); tween.current = { kill() {} } as gsap.core.Tween; Object.assign(now.current, { r, phi, theta, x, y, z }) } })
    // Turned from upright to sideways or back, the view takes the place that suits the new shape. One found by hand keeps its direction and only its distance changes.
    let shape = tall(), fits = near()
    const turned = new ResizeObserver(() => {
      const was = shape, before = fits
      aspect.current = el.clientWidth / Math.max(1, el.clientHeight); shape = tall(); fits = near()
      if (shape === was || locked.current || useStore.getState().phase === 'landing') return
      if (!strayed.current) return live.resetView()
      if (useStore.getState().phase === 'play') goal.current.r *= clamp(fits / before, 0.5, 2)
    })
    turned.observe(el)
    seated.current = seat
    // Built anew in the middle of a match, it goes straight back to the player's side.
    if (useStore.getState().phase === 'play') { Object.assign(now.current, seat()); Object.assign(goal.current, now.current) }
    // A flight of the camera waits with everything else.
    const stopPause = useStore.subscribe((s) => s.paused, (paused) => { if (tween.current !== riding.current) tween.current?.paused(paused) })
    const stopView = useStore.subscribe((s) => s.view, () => { if (useStore.getState().phase === 'play') { live.hear('gust', null, 0.5); fly(seat(), 1.3) } })
    const stopPhase = useStore.subscribe((s) => s.phase, (phase, before) => {
      if (before !== 'landing' || phase !== 'universe') return
      // Behind a story still on the screen, the view waits where the war will open.
      story = useStory.getState().open === 'story'
      Object.assign(now.current, CLOUDS)
      const invited = actions.invitedTo()
      fly(far(), 4.2, () => { if (invited || live.direct) { live.direct = false; live.enterArena() } else live.idle = !calm() }, 'power2.out')
    })

    // Drag, pan, pinch
    const touches = new Map<number, { x: number; y: number }>()
    let start = { x: 0, y: 0 }, moving = false, pan = false, gap = 0, lies = 0, mid = { x: 0, y: 0 }
    const right = new THREE.Vector3(), ahead = new THREE.Vector3()
    const turn = (dx: number, dy: number) => {
      // On a phone a thumb has a short way across and must not send the view spinning on a low screen.
      const g = goal.current, wide = tall() ? Math.min(el.clientHeight, el.clientWidth * 1.4) : Math.max(el.clientHeight, LOW)
      g.theta -= (dx * Math.PI * 0.95) / wide
      g.phi -= (dy * Math.PI * 0.95) / Math.max(el.clientHeight, LOW)
    }
    const slide = (dx: number, dy: number) => {
      const g = goal.current, k = (2 * Math.max(g.r, 6) * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / el.clientHeight
      // The world moves with the hand, up and down as well as across.
      right.setFromMatrixColumn(camera.matrix, 0); ahead.setFromMatrixColumn(camera.matrix, 1)
      for (const [i, key] of (['x', 'y', 'z'] as const).entries()) g[key] += (-right.getComponent(i) * dx + ahead.getComponent(i) * dy) * k
    }
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
    /** Changes the distance by a percentage and keeps the point under the cursor where it is. */
    const zoom = (factor: number, clientX: number, clientY: number) => {
      const g = goal.current, open = useStore.getState().phase === 'universe', least = open ? NEAR : MIN, r = clamp(g.r * factor, least, MAX), f = r / g.r
      const box = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera)
      const d = ray.ray.direction, home = Math.hypot(g.x, g.y - 4, g.z), on = !open && g.r * factor > least && ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < 9
      if (on) { g.x += (hit.x - g.x) * (1 - f); g.z += (hit.z - g.z) * (1 - f); g.y -= g.y * Math.max(0, 1 - f) }
      else if (open && factor < 1 && home < 30 && g.r < 100) { for (const [key, to] of [['x', 0], ['y', 4], ['z', 0]] as const) g[key] += (to - g[key]) * (1 - f) }
      else if (factor < 1) {
        // Towards whatever the pointer is on. Once close, the view flies on instead of stopping.
        const reach = g.r * (1 - f) + (g.r * factor < least ? (least - g.r * factor) * 1.4 : 0)
        ahead.set(-Math.sin(g.phi) * Math.sin(g.theta), -Math.cos(g.phi), -Math.sin(g.phi) * Math.cos(g.theta))
        g.x += d.x * reach - ahead.x * (g.r - r); g.y += d.y * reach - ahead.y * (g.r - r); g.z += d.z * reach - ahead.z * (g.r - r)
      }
      g.r = r
    }

    const down = (e: PointerEvent) => {
      if (useStore.getState().phase === 'landing') return
      if (e.pointerType === 'mouse' ? e.button > 2 : touches.size >= 2) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
      if (touches.size === 1) { start = { x: e.clientX, y: e.clientY }; moving = false; pan = e.button === 2 || e.button === 1 || e.shiftKey }
      else { const [a, b] = [...touches.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); lies = Math.atan2(b.y - a.y, b.x - a.x); mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; moving = grab() }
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
      // Two fingers that twist turn the world with them.
      const angle = Math.atan2(b.y - a.y, b.x - a.x), twist = Math.atan2(Math.sin(angle - lies), Math.cos(angle - lies))
      if (Math.abs(twist) < 0.5) goal.current.theta += twist
      lies = angle
      gap = g; mid = m
      live.stirred = performance.now()
    }
    const tap = { at: -1e9, x: 0, y: 0, done: -1e9 }
    const up = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return
      // One finger left after a pinch carries on as a drag.
      if (touches.size === 1) { const [t] = touches.values(); start = { ...t }; pan = false }
      if (touches.size) return
      // Phones do not always report a double tap, so it is recognised here.
      if (e.pointerType !== 'mouse' && e.type === 'pointerup' && !moving) {
        if (e.timeStamp - tap.at < 320 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 26) { tap.at = -1e9; tap.done = e.timeStamp; moving = false; return again(e) }
        Object.assign(tap, { at: e.timeStamp, x: e.clientX, y: e.clientY })
      }
      // With reduced effects, one click on the board brings a player who looked around back to the own seat, unless it is about a piece.
      if (!moving && !pan && e.type === 'pointerup' && calm() && !locked.current && useStore.getState().phase === 'play' && !useStore.getState().selected && onBoard(e)) live.resetView()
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
    const twice = (e: MouseEvent) => { if (e.timeStamp - tap.done > 700) again(e) }
    const again = (e: MouseEvent) => {
      const s = useStore.getState()
      // Two quick clicks that chose or moved a piece are not a request to reset the view.
      if (s.phase === 'landing' || s.selected || live.dragging || performance.now() - live.movedAt < 700) return
      if (locked.current) return
      const to = s.phase === 'universe' ? pointed(e) : null
      if (to === 'arena') live.enterArena()
      else if (to) fly(to, 2.2)
      else live.resetView()
    }
    /** Whether the pointer is on the board or on a piece that stands there. */
    const board = new THREE.Box3(new THREE.Vector3(-5.2, -0.2, -5.2), new THREE.Vector3(5.2, 1.4, 5.2))
    const onBoard = (e: MouseEvent) => {
      const box = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera)
      return ray.ray.intersectsBox(board)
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
      ISLETS.forEach(({ at, r }, i) => { const { x, y, z } = carry(i, new THREE.Vector3(...at)); tryOne(x, y - r * 0.4, z, r, before(x, y + 4, z, r * 4)) })
      for (const { x, y, z } of FIELD) tryOne(x, y, z, 20, { r: 52, phi: 1.18, theta: closest(1.25), x, y, z })
      // The two giants are watched from an open place, never reached.
      tryOne(war.duel.x, war.duel.y - 275, 0, 1700, { r: 40, phi: 1.76, theta: closest(Math.PI / 2), x: -128, y: 34, z: 0 })
      for (const { at, tall } of war.gods) tryOne(at.x, at.y + tall / 2, at.z, tall * 0.4, { ...before(at.x, at.y + tall * 0.48, at.z, tall * 1.25), phi: 1.5 })
      return best
    }
    // Keys fly too: W A S D or the arrows along the view, E and Q up and down.
    const KEYS: Record<string, Spot> = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] }
    const key = (e: KeyboardEvent) => {
      hurry.current = e.shiftKey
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
      turned.disconnect(); stopView(); stopPause(); stopPhase(); stopArrival(); tween.current?.kill()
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
    const n = now.current, g = goal.current, { phase, paused } = useStore.getState(), ride = riding.current
    if (ride && ride !== tween.current) riding.current = null
    else if (ride && !paused) ride.time(ride.time() + Math.min(delta, 0.1))
    if (!tween.current) {
      if (live.idle && phase === 'universe') g.theta += Math.min(delta, 0.1) * 0.045
      const dt = Math.min(delta, 0.1), out = phase === 'universe'
      for (const [across, up, ahead] of held.current.values()) {
        live.idle = false; live.stirred = performance.now()
        const pace = dt * STRIDE * clamp(g.r, out ? 40 : 14, 110) * (hurry.current ? 2.5 : 1), sin = Math.sin(g.phi)
        g.x += (Math.cos(g.theta) * across - sin * Math.sin(g.theta) * ahead) * pace
        g.z += (-Math.sin(g.theta) * across - sin * Math.cos(g.theta) * ahead) * pace
        g.y += (up - Math.cos(g.phi) * ahead) * pace
      }
      // Free in every direction, right round and right over, inside a very large sky.
      g.phi = clamp(g.phi, 0.04, 3.1)
      g.r = clamp(g.r, out ? NEAR : MIN, MAX)
      g.y = clamp(g.y, DEEP, HIGH)
      const off = Math.hypot(g.x, g.z)
      if (off > ROAM) { g.x *= ROAM / off; g.z *= ROAM / off }
      // Inside the arena the view glides over whatever is solid.
      if (!out) for (let i = 0; i < 3; i++) {
        const least = ground(g.x + g.r * Math.sin(g.phi) * Math.sin(g.theta), g.z + g.r * Math.sin(g.phi) * Math.cos(g.theta))
        if (g.y + g.r * Math.cos(g.phi) >= least) break
        g.y = Math.max(g.y, FLOOR, least - g.r * 0.98)
        g.phi = Math.min(g.phi, Math.acos(clamp((least - g.y) / g.r, -1, 1)))
      }
      const k = calm() ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * GLIDE)
      let moved = 0
      for (const key of ['r', 'phi', 'theta', 'x', 'y', 'z'] as const) {
        const d = g[key] - n[key]
        n[key] = Math.abs(d) < 1e-5 ? g[key] : n[key] + d * k
        moved += Math.abs(d) / (key === 'r' ? n.r : 1)
      }
      live.cameraBusy = moved > 0.02
      // The way into the arena is open from every side and every height, and so is the way out. Only the rock below is closed.
      const eye = camera.position.setFromSphericalCoords(n.r, n.phi, n.theta), x = eye.x + n.x, y = eye.y + n.y, z = eye.z + n.z, d = Math.hypot(x, y, z)
      if (out && y < FLOOR) { if (d < KEEP) { const push = KEEP / Math.max(d, 0.5) - 1; for (const p of [n, g]) { p.x += x * push; p.y += y * push; p.z += z * push } } }
      else if (out && d < ENTER_AT) actions.setPhase('play')
      else if (phase === 'play' && d > ENTER_AT + 4) actions.setPhase('universe')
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
      // It closes in while they show their powers, and opens again after the last blow so that the fall can be seen.
      const { from, blow } = r.film, zoom = blow === undefined ? 1 : lerp(lerp(0.95, NEAREST, smoothstep(seconds, from + 0.3, blow - 0.2)), 0.92, smoothstep(seconds, blow + 0.25, blow + 1.3))
      eye.current.copy(r.eye).multiplyScalar(zoom).applyAxisAngle(UP, drift).add(r.film.at)
      camera.position.lerp(eye.current, k)
      aim.current.lerp(eye.current.copy(r.film.at).setY(r.film.at.y + 0.72), k)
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
    if (++aside.current.frame % 12 === 0) {
      const home = phase === 'play' && seated.current?.()
      const gone = !!home && !tween.current && (Math.abs(g.r / home.r - 1) > 0.12 || Math.abs(g.phi - home.phi) > 0.12 || Math.abs(Math.sin((g.theta - home.theta) / 2)) > 0.08 || Math.hypot(g.x - home.x, g.z - home.z) > 1)
      if (gone !== strayed.current && !tween.current) { strayed.current = gone; document.body.classList.toggle('strayed', gone) }
      // A panel beside the board moves the picture to the free side; one below it, upwards.
      const a = aside.current, box = phase === 'play' ? document.querySelector('.hud .panel')?.getBoundingClientRect() : undefined, wide = !!box && box.width > size.width * 0.6
      a.toX = box && !wide ? Math.max(0, (size.width - box.left) * 0.5 - size.width * 0.04) : 0
      // Held upright, the board lies a little lower, near the thumb, and more of the sky is seen over it. A fight fills the middle.
      a.toY = box && wide ? Math.max(0, (size.height - box.top) * 0.5) : phase === 'play' && size.width < size.height * 0.9 && !on ? -size.height * 0.08 : 0
    }
    const a = aside.current, lens = camera as THREE.PerspectiveCamera, ease = calm() ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 5)
    a.x += (a.toX - a.x) * ease; a.y += (a.toY - a.y) * ease
    if (Math.abs(a.x) + Math.abs(a.y) > 0.5) lens.setViewOffset(size.width, size.height, a.x, a.y, size.width, size.height)
    else if (lens.view?.enabled) lens.clearViewOffset()
    live.eye.copy(camera.position); live.right.setFromMatrixColumn(camera.matrixWorld, 0)
    live.distance = Math.max(n.r, camera.position.length() * 0.8)
  }, -1)
  return null
}
