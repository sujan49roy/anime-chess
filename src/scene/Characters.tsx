import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { CHARACTERS } from '../characters'
import { reducedMotion } from './stage'

// [angle from the far side, distance, height, size]: the first four show over the open ends of the arena.
const PLACES = [
  [-0.48, 54, -21, 21], [0.48, 56, -21.5, 21], [Math.PI - 0.3, 54, -20, 21], [Math.PI + 0.3, 56, -20.5, 21],
  [-0.85, 54, 15, 19], [0.95, 58, 13, 20], [Math.PI - 0.95, 56, 16, 20], [Math.PI + 0.85, 60, 12, 19],
]

/** The cast, floating in the nebula and always turned towards the viewer. */
export function Characters() {
  const maps = useTexture(CHARACTERS.map((c) => c.image))
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock, camera }) => {
    const t = reducedMotion() ? 0 : clock.elapsedTime
    group.current!.children.forEach((o, i) => {
      const [a, r, y] = PLACES[i]
      const angle = a + Math.sin(t * 0.05 + i * 2) * 0.05
      o.position.set(Math.sin(angle) * r, y + Math.sin(t * 0.35 + i * 1.7) * 1.4, -Math.cos(angle) * r)
      o.quaternion.copy(camera.quaternion)
      o.rotateZ(Math.sin(t * 0.22 + i) * 0.13 + (i % 2 ? 0.12 : -0.12))
    })
  })
  return (
    <group ref={group}>
      {PLACES.map(([, , , size], i) => {
        const map = maps[i % maps.length]
        const image = map.image as { width: number; height: number }
        return (
          <mesh key={i} scale={[(size * image.width) / image.height, size, 1]}>
            <planeGeometry />
            <meshBasicMaterial map={map} map-colorSpace={THREE.SRGBColorSpace} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        )
      })}
    </group>
  )
}
