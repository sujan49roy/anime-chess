import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStory } from '../story/progress'
import { useStore } from '../store'
import { Arena, SUNLIGHT } from './Arena'
import { Board } from './Board'
import { BoardInput } from './BoardInput'
import { CameraRig } from './CameraRig'
import { Contact } from './Contact'
import { loadBoard, loadModels, type Models } from './models'
import { Pieces } from './Pieces'
import { Realms } from './Realms'
import { Fallen } from './Fallen'
import { heavens, Sky } from './Sky'
import { carved, dusk } from './materials'
import { loadForms, type Forms } from './living'
import { isSmall, live } from './stage'
import { Veil } from './Veil'

const ABOVE = { light: new THREE.Color('#ffe9d8'), dark: new THREE.Color('#c9b4f2') }, BELOW = { light: new THREE.Color('#8f6fa4'), dark: new THREE.Color('#4b2f7c') }
/**
 * One low sun behind White and a violet glow from the storm behind Black. The air itself
 * follows the viewer: warm ivory from White's side, cool violet from Black's.
 */
function Sun() {
  const light = useRef<THREE.DirectionalLight>(null), air = useRef<THREE.HemisphereLight>(null)
  useFrame(({ camera }) => {
    // From White's seat the storm lies ahead; from Black's, the dawn does.
    const k = THREE.MathUtils.smoothstep(camera.position.z / Math.max(8, camera.position.length()), -0.75, 0.75)
    air.current!.color.lerpColors(ABOVE.dark, ABOVE.light, k)
    air.current!.groundColor.lerpColors(BELOW.dark, BELOW.light, k)
    dusk.value = 0.62 + 0.30 * (1 - k) + heavens.bolt * 1.1 * k + heavens.clash * 0.5
    // The arena never moves, so shadows are redrawn only after a piece does.
    if (live.shadowsDirty) { light.current!.shadow.needsUpdate = true; live.shadowsDirty = false }
  })
  const map = isSmall() ? 1024 : 2560
  return (
    <>
      <directionalLight ref={light} position={SUNLIGHT.clone().multiplyScalar(42)} intensity={2.95} color="#fff0da" castShadow
        shadow-autoUpdate={false} shadow-mapSize={[map, map]} shadow-bias={-0.0006} shadow-normalBias={0.045} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-22, 22, 19, -15, 8, 74]} />
      </directionalLight>
      <hemisphereLight ref={air} args={['#ffe9d8', '#8f6fa4', 0.40]} />
    </>
  )
}

/** Share of the full resolution at each quality level. */
const SHARP = [1, 0.85, 0.7, 0.58]
/**
 * Watches the frame time and steps the quality down when a device falls behind:
 * fewer pixels first, then fewer particles, then fewer moving figures. It never
 * steps back up, so the picture does not keep changing.
 */
function Quality() {
  const { setDpr, gl } = useThree()
  const full = useRef(Math.min(devicePixelRatio, isSmall() ? 1.75 : 2))
  // Graphics built into the processor start one step down, so the first seconds are smooth too.
  useEffect(() => {
    const c = gl.getContext(), info = c.getExtension('WEBGL_debug_renderer_info'), name = info ? String(c.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    if (/intel/i.test(name) && !/arc/i.test(name) && live.level < 1) live.level = 1
  }, [gl])
  const watch = useRef({ frames: 0, time: 0, slow: 0, skip: 90, moving: false, still: 0 })
  useFrame((_, delta) => {
    const w = watch.current
    // A paused tab or the first second after loading says nothing about speed.
    if (w.skip > 0 || delta > 0.4) { w.skip--; return }
    w.frames++; w.time += delta
    if (w.frames >= 45) {
      w.slow = w.time / w.frames > 0.0235 ? w.slow + 1 : 0
      w.frames = w.time = 0
      if (w.slow >= 2 && live.level < 3 && !live.holdQuality) { live.level++; w.slow = 0; w.skip = 40 }
    }
    // Slower devices also drop some sharpness while the view is moving, and get it back at rest.
    w.still = live.cameraBusy ? 0 : w.still + delta
    if (live.cameraBusy) w.moving = true
    else if (w.still > 0.35) w.moving = false
    const dpr = Math.max(0.55, full.current * SHARP[live.level] * (w.moving && live.level ? 0.78 : 1))
    if (Math.abs(dpr - gl.getPixelRatio()) > 0.01) { setDpr(dpr); w.skip = Math.max(w.skip, 4) }
  })
  return null
}

/** Uploads every texture and compiles every shader behind the opening, so flying in never stutters. */
function Warm({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree()
  useEffect(() => {
    let alive = true
    scene.traverse((o) => {
      const all = (o as THREE.Mesh).material
      for (const m of Array.isArray(all) ? all : all ? [all] : []) { const { map } = m as THREE.MeshBasicMaterial; if (map) gl.initTexture(map) }
    })
    Promise.all([gl.compileAsync(scene, camera), carved()]).catch(() => {}).then(() => { if (alive) { invalidate(); onReady(); if (import.meta.env.DEV) { const real = gl.render; Object.assign(window, { __world: { gl, scene, camera, live, store: useStore, ready: true, draw: (on: boolean) => { gl.render = on ? real : () => {} } } }) } } })
    return () => { alive = false }
  }, [gl, scene, camera, invalidate, onReady])
  return null
}

export function World({ onReady }: { onReady: () => void }) {
  const landing = useStore((s) => s.phase === 'landing'), story = useStory((s) => !!s.open)
  // Nothing is drawn here while the opening or the story covers it.
  const asleep = landing || story
  const [models, setModels] = useState<Models | null>(null)
  const [board, setBoard] = useState<THREE.Object3D | null>(null)
  const [forms, setForms] = useState<Forms>({})
  useEffect(() => {
    const bodies = loadForms((type, form) => setForms((f) => ({ ...f, [type]: form })))
    loadBoard().then((b) => { setBoard(b); return Promise.all([loadModels(), bodies]) }).then(([m]) => setModels(m))
  }, [])
  return (
    <Canvas className="world" frameloop={asleep ? 'demand' : 'always'} dpr={Math.min(devicePixelRatio, isSmall() ? 1.75 : 2)} shadows="percentage"
      camera={{ fov: 46, near: 0.5, far: 900 }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.92 }}>
      {!asleep && <Quality />}
      <Sky />
      <Sun />
      <CameraRig />
      <Suspense fallback={null}>
        <Realms />
        <Veil />
        <Arena />
        {models && <><Board model={board} /><Contact /><Pieces models={models} forms={forms} /><Fallen models={models} /><BoardInput models={models} /><Warm onReady={onReady} /></>}
      </Suspense>
    </Canvas>
  )
}
