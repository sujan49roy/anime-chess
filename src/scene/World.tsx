import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { Arena } from './Arena'
import { Board } from './Board'
import { BoardInput } from './BoardInput'
import { CameraRig } from './CameraRig'
import { Characters } from './Characters'
import { loadBoard, loadModels, type Models } from './models'
import { Nebula } from './Nebula'
import { Pieces } from './Pieces'
import { isSmall, live } from './stage'

function Sun() {
  const light = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    // The arena never moves, so shadows are redrawn only after a piece does.
    if (live.shadowsDirty) { light.current!.shadow.needsUpdate = true; live.shadowsDirty = false }
  })
  const map = isSmall() ? 1024 : 2048
  return (
    <>
      <directionalLight ref={light} position={[-9, 22, 12]} intensity={2.4} color="#fff6ea" castShadow
        shadow-autoUpdate={false} shadow-mapSize={[map, map]} shadow-bias={-0.0006} shadow-normalBias={0.03} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-14, 14, 14, -14, 1, 50]} />
      </directionalLight>
      <hemisphereLight args={['#ffe9d6', '#a77bb0', 0.35]} />
    </>
  )
}

/** Compiles every shader behind the landing page, so the flash opens onto a scene that is ready. */
function Warm({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera, invalidate } = useThree()
  useEffect(() => {
    let live = true
    gl.compileAsync(scene, camera).catch(() => {}).then(() => { if (live) { invalidate(); onReady() } })
    return () => { live = false }
  }, [gl, scene, camera, invalidate, onReady])
  return null
}

export function World({ onReady }: { onReady: () => void }) {
  const landing = useStore((s) => s.phase === 'landing')
  const [models, setModels] = useState<Models | null>(null)
  const [board, setBoard] = useState<THREE.Object3D | null>(null)
  const [dpr, setDpr] = useState(() => Math.min(devicePixelRatio, isSmall() ? 1.75 : 2))
  useEffect(() => { loadBoard().then((b) => { setBoard(b); return loadModels() }).then(setModels) }, [])
  return (
    <Canvas className="world" frameloop={landing ? 'demand' : 'always'} dpr={dpr} shadows="percentage"
      camera={{ fov: 46, near: 0.5, far: 260 }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.9 }}>
      {!landing && <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.9, d * 0.8))} />}
      <AdaptiveDpr />
      <Nebula />
      <Sun />
      <CameraRig />
      <Suspense fallback={null}>
        <Characters />
        <Arena />
        {models && <><Board model={board} /><Pieces models={models} /><BoardInput models={models} /><Warm onReady={onReady} /></>}
      </Suspense>
    </Canvas>
  )
}
