import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Square } from '../game/rules'
import { useStore } from '../store'
import { live, squareToWorld } from './stage'

/** Stand-in board, used until board.glb is in place. Surface at y = 0, squares from -4 to 4. */
function StandInBoard() {
  const [light, dark, frame, trim] = useMemo(() => {
    const tiles = (odd: number) => {
      const list: THREE.BufferGeometry[] = []
      for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) if ((x + z) % 2 === odd) list.push(new THREE.BoxGeometry(0.985, 0.12, 0.985).translate(x - 3.5, -0.06, z - 3.5))
      return mergeGeometries(list)
    }
    const bars = (w: number, h: number, r: number, y: number) => mergeGeometries([0, 1, 2, 3].map((i) =>
      new THREE.BoxGeometry(r * 2 + w, h, w).translate(0, y, r).rotateY((i * Math.PI) / 2)))
    return [tiles(0), tiles(1), mergeGeometries([bars(0.62, 0.36, 4.34, -0.16), new THREE.BoxGeometry(8.1, 0.2, 8.1).translate(0, -0.2, 0)]), bars(0.05, 0.05, 4.05, 0.005)]
  }, [])
  return (
    <group>
      <mesh geometry={light} receiveShadow><meshPhysicalMaterial color="#f2dcbd" roughness={0.38} clearcoat={0.35} envMapIntensity={0.6} /></mesh>
      <mesh geometry={dark} receiveShadow><meshPhysicalMaterial color="#a8566e" roughness={0.38} clearcoat={0.35} envMapIntensity={0.6} /></mesh>
      <mesh geometry={frame} castShadow receiveShadow><meshPhysicalMaterial color="#5a3357" roughness={0.4} clearcoat={0.4} envMapIntensity={0.7} /></mesh>
      <mesh geometry={trim}><meshStandardMaterial color="#e3a534" roughness={0.25} metalness={1} /></mesh>
    </group>
  )
}

const plate = new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2)
const dot = new THREE.CircleGeometry(0.15, 28).rotateX(-Math.PI / 2)
const ringShape = new THREE.RingGeometry(0.38, 0.47, 40).rotateX(-Math.PI / 2)

function Mark({ square, geometry, color, opacity, y }: { square: Square; geometry: THREE.BufferGeometry; color: string; opacity: number; y: number }) {
  const p = squareToWorld(square)
  return (
    <mesh geometry={geometry} position={[p.x, y, p.z]} renderOrder={1}>
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

function Marks() {
  const { selected, targets, last, check, pieces } = useStore()
  const hover = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = hover.current!
    m.visible = !!live.hover && !!live.dragging
    if (live.hover) { squareToWorld(live.hover, m.position); m.position.y = 0.012 }
  })
  const taken = new Set(pieces.map((p) => p.square))
  return (
    <>
      {last && [last.from, last.to].map((s) => <Mark key={'l' + s} square={s} geometry={plate} color="#ffd257" opacity={0.36} y={0.004} />)}
      {check && <Mark square={check} geometry={plate} color="#ff2f4e" opacity={0.6} y={0.006} />}
      {selected && <Mark square={selected} geometry={plate} color="#4fd0e6" opacity={0.55} y={0.008} />}
      {targets.map((s) => <Mark key={s} square={s} geometry={taken.has(s) ? ringShape : dot} color="#18b6d4" opacity={0.92} y={0.014} />)}
      <mesh ref={hover} geometry={plate} renderOrder={1}><meshBasicMaterial color="#4fd0e6" transparent opacity={0.45} depthWrite={false} toneMapped={false} /></mesh>
    </>
  )
}

export function Board({ model }: { model: THREE.Object3D | null }) {
  return <>{model ? <primitive object={model} /> : <StandInBoard />}<Marks /></>
}
