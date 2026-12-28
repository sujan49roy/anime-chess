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
import { settle } from './bitmaps'
import { boardHere } from './gltf'
import { loadBoard, loadModels, type Models } from './models'
import { Pieces } from './Pieces'
import { Realms } from './Realms'
import { Fallen } from './Fallen'
import { heavens, Sky } from './Sky'
import { carved, dusk } from './materials'
import { loadForms, type Forms } from './living'
import { Pace } from './quality'
import { isSmall, live } from './stage'
import { Veil } from './Veil'

const ABOVE = { light: new THREE.Color('#ffe9d8'), dark: new THREE.Color('#c9b4f2') }, BELOW = { light: new THREE.Color('#8f6fa4'), dark: new THREE.Color('#4b2f7c') }
/**
 * One low sun behind White and a violet glow from the storm behind Black. The air itself
 * follows the viewer: warm ivory from White's side, cool violet from Black's.
 */
function Sun() {
  const frame = useRef(0), light = useRef<THREE.DirectionalLight>(null), air = useRef<THREE.HemisphereLight>(null)
  useFrame(({ camera }) => {
    // From White's seat the storm lies ahead; from Black's, the dawn does.
    const k = THREE.MathUtils.smoothstep(camera.position.z / Math.max(8, camera.position.length()), -0.75, 0.75)
    air.current!.color.lerpColors(ABOVE.dark, ABOVE.light, k)
    air.current!.groundColor.lerpColors(BELOW.dark, BELOW.light, k)
    dusk.value = 0.62 + 0.30 * (1 - k) + heavens.bolt * 1.1 * k + heavens.clash * 0.5
    // The arena never moves, so shadows are redrawn only after a piece does, and in every other frame where time is short.
    if (live.shadowsDirty && (live.level < 1 || frame.current++ % 2 === 0)) { light.current!.shadow.needsUpdate = true; live.shadowsDirty = false }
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

/** Share of the full resolution at each quality level, and the fewest real pixels for each one of the page: below that everything looks washed out. */
const SHARP = [1, 0.85, 0.75, 0.66], FEWEST = 0.72
/** No screen gets more pixels than this: more of them cost a great deal and show nothing new. */
const MOST = 2560 * 1440
/** The level that suited this phone last time. */
const KEPT = 'anime-chess:level'
/** Watches the frame time and draws the best picture that this device can show smoothly. See quality.ts. */
function Quality() {
  const { setDpr, gl, size } = useThree()
  // Graphics built into the processor start one step down, so the first seconds are smooth too.
  useEffect(() => {
    const c = gl.getContext(), info = c.getExtension('WEBGL_debug_renderer_info'), name = info ? String(c.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    if (/intel/i.test(name) && !/arc/i.test(name) && live.level < 1) live.level = 1
    // A phone starts there as well, or where it settled last time, and climbs as soon as it proves fast enough.
    else if (isSmall() && !live.holdQuality) { let kept = NaN; try { kept = parseInt(localStorage.getItem(KEPT) ?? '') } catch { /* private mode */ } live.level = Math.max(live.level, kept >= 0 && kept <= 2 ? kept : 1) }
  }, [gl])
  const pace = useRef<Pace>(null)
  useFrame((_, delta) => {
    const w = (pace.current ??= new Pace()), level = w.next(delta, live.level, live.holdQuality)
    if (level !== live.level) { live.level = level; if (isSmall()) try { localStorage.setItem(KEPT, String(level)) } catch { /* private mode */ } }
    const full = Math.min(devicePixelRatio, isSmall() ? 1.75 : 2, Math.sqrt(MOST / (size.width * size.height))), dpr = Math.max(Math.min(full, FEWEST), full * SHARP[live.level])
    if (Math.abs(dpr - gl.getPixelRatio()) > 0.01) { setDpr(dpr); w.skip = Math.max(w.skip, 4) }
  })
  return null
}

/** Uploads every texture and compiles every shader behind the opening, so flying in never stutters. */
function Warm({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree()
  useEffect(() => {
    let alive = true
    const pictures: THREE.Texture[] = []
    scene.traverse((o) => {
      const all = (o as THREE.Mesh).material
      for (const m of Array.isArray(all) ? all : all ? [all] : []) { const { map } = m as THREE.MeshBasicMaterial; if (map) pictures.push(map) }
    })
    Promise.all([settle(gl, pictures).then(() => gl.compileAsync(scene, camera)), carved()]).catch(() => {}).then(() => { if (alive) { invalidate(); onReady(); if (import.meta.env.DEV) { const real = gl.render; Object.assign(window, { __world: { gl, scene, camera, live, store: useStore, ready: true, draw: (on: boolean) => { gl.render = on ? real : () => {} } } }) } } })
    return () => { alive = false }
  }, [gl, scene, camera, invalidate, onReady])
  return null
}

export function World({ onReady }: { onReady: () => void }) {
  const landing = useStore((s) => s.phase === 'landing'), paused = useStore((s) => s.paused), story = useStory((s) => !!s.open)
  // Nothing is drawn here while the opening or the story covers it.
  const asleep = landing || story
  const [models, setModels] = useState<Models | null>(null)
  const [board, setBoard] = useState<THREE.Object3D | null>(null)
  const [forms, setForms] = useState<Forms>({})
  useEffect(() => {
    const bodies = loadForms((type, form) => setForms((f) => ({ ...f, [type]: form })))
    loadBoard().then((b) => { setBoard(b); return Promise.all([loadModels(), bodies]) }).then(([m]) => setModels(m)).finally(boardHere)
  }, [])
  return (
    <Canvas className="world" frameloop={asleep || paused ? 'demand' : 'always'} dpr={Math.min(devicePixelRatio, isSmall() ? 1.75 : 2)} shadows="percentage"
      camera={{ fov: 46, near: 0.5, far: 12000 }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.92 }}
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV /* asking for them makes the page wait for the graphics card */ }}>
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
