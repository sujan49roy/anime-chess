import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as Controls } from 'three-stdlib'
import { actions, useStore } from '../store'
import { live, reducedMotion } from './stage'

const FAR = { r: 66, phi: 1.17, theta: 0.62 }
const SEAT = { phi: 0.9, y: 0.7 }
const ENTER_AT = 40
const { lerp, smoothstep } = THREE.MathUtils

/** Orbit camera: far out it circles the floating arena, close in it sits above the board. */
export function CameraRig() {
  const controls = useRef<Controls>(null)
  const { camera, size, gl } = useThree()
  const aspect = size.width / size.height
  const pose = useRef({ ...FAR, y: 1 })
  const tween = useRef<gsap.core.Tween | null>(null)

  const near = () => Math.min(30, Math.max(12.6, 11.4 / Math.min(aspect, 1.1)))
  const apply = () => {
    const { r, phi, theta, y } = pose.current
    camera.position.setFromSphericalCoords(r, phi, theta).y += y
    controls.current!.target.set(0, y, 0)
    camera.lookAt(0, y, 0)
  }
  const read = () => {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.current!.target))
    pose.current = { r: s.radius, phi: s.phi, theta: s.theta, y: controls.current!.target.y }
  }
  const fly = (to: Partial<typeof pose.current>, duration: number, done?: () => void) => {
    tween.current?.kill()
    controls.current!.enabled = false
    const finish = () => { tween.current = null; controls.current!.enabled = true; controls.current!.update(); done?.() }
    if (reducedMotion()) { Object.assign(pose.current, to); apply(); return finish() }
    tween.current = gsap.to(pose.current, { ...to, duration, ease: 'power3.inOut', onUpdate: apply, onComplete: finish })
  }

  useEffect(() => {
    const c = controls.current!
    const seatView = () => (useStore.getState().view === 'w' ? 0 : Math.PI)
    const closest = (theta: number) => {
      const turn = theta - pose.current.theta
      return pose.current.theta + Math.atan2(Math.sin(turn), Math.cos(turn))
    }
    live.enterArena = () => {
      if (tween.current && useStore.getState().phase === 'play') return
      read()
      c.autoRotate = false
      actions.setPhase('play')
      fly({ r: near(), phi: SEAT.phi, theta: closest(seatView()), y: SEAT.y }, 2.4)
    }
    live.leaveArena = () => { read(); actions.setPhase('universe'); fly({ r: FAR.r, phi: FAR.phi, y: 1 }, 2) }
    const begin = () => { c.autoRotate = false }
    c.addEventListener('start', begin)
    const stopView = useStore.subscribe((s) => s.view, () => {
      if (useStore.getState().phase !== 'play') return
      read()
      fly({ theta: closest(seatView()), phi: SEAT.phi, r: near(), y: SEAT.y }, 1.3)
    })
    const stopPhase = useStore.subscribe((s) => s.phase, (phase, before) => {
      if (before !== 'landing' || phase !== 'universe') return
      pose.current = { ...FAR, r: 96, theta: FAR.theta - 0.5, y: 1 }
      apply()
      const invited = actions.invitedTo()
      c.autoRotate = !invited && !reducedMotion()
      fly(FAR, 3, () => { if (invited) live.enterArena() })
    })
    pose.current = { ...FAR, y: 1 }
    apply()
    return () => { c.removeEventListener('start', begin); stopView(); stopPhase(); tween.current?.kill() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, aspect])

  useFrame(() => {
    const c = controls.current!
    const { phase } = useStore.getState()
    const d = camera.position.distanceTo(c.target)
    // Stay above the seats when close, and clear of the wall while passing over it.
    c.maxPolarAngle = d < 16 ? 1.24 : d < 24 ? lerp(1.24, 1, smoothstep(d, 16, 24)) : lerp(1, 1.45, smoothstep(d, 26, 46))
    if (tween.current || phase === 'landing') return
    if (phase === 'universe' && d < ENTER_AT) live.enterArena()
    else if (phase === 'play' && d > ENTER_AT + 3) actions.setPhase('universe')
  })
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={0.08} minDistance={6} maxDistance={96} autoRotateSpeed={0.5} rotateSpeed={0.7} zoomSpeed={0.9} />
}
