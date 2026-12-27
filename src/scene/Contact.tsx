import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { live, squareToWorld } from './stage'

/** The soft dark ring where each piece meets the board. It returns once a moving piece is porcelain again. */
export function Contact() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.16, 1.16).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 at; void main(){ at = position.xz * 2.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 at; void main(){ float r = length(at - vec2(.03, -.05)); gl_FragColor = vec4(.10, .05, .16, .62 * smoothstep(1., .52, r) * smoothstep(1.06, .62, r)); }',
    }), 32)
    m.frustumCulled = false
    m.renderOrder = 1
    return m
  }, [])
  const spot = useMemo(() => ({ matrix: new THREE.Matrix4(), at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), grown: new Float32Array(32).fill(1) }), [])
  useFrame((_, delta) => {
    const { pieces, last } = useStore.getState(), airborne = performance.now() < live.movedAt + live.lands * 1000
    let n = 0
    pieces.forEach((p, i) => {
      if (!p.square || i > 31) return
      const up = live.dragging === p.id || live.away.has(p.id) || (airborne && last?.to === p.square)
      spot.grown[i] = THREE.MathUtils.damp(spot.grown[i], up ? 0 : 1, up ? 14 : 9, Math.min(delta, 0.1))
      if (spot.grown[i] < 0.03) return
      squareToWorld(p.square, spot.at); spot.at.y = 0.006
      mesh.setMatrixAt(n++, spot.matrix.compose(spot.at, spot.turn, spot.size.setScalar(spot.grown[i])))
    })
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
