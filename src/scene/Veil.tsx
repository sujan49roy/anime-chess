import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { live } from './stage'

/** The bank of cloud between the opening and the arena. The camera flies out through it once, then it is gone. */
export function Veil() {
  const clouds = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 256
    const g = c.getContext('2d')!
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4, d = (i % 10) * 7, x = 128 + Math.cos(a) * d, y = 132 + Math.sin(a) * d * 0.62, r = 26 + ((i * 5) % 22)
      const f = g.createRadialGradient(x, y - 4, 0, x, y, r)
      f.addColorStop(0, 'rgba(255,253,247,.5)'); f.addColorStop(1, 'rgba(255,240,222,0)')
      g.fillStyle = f; g.fillRect(0, 0, 256, 256)
    }
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    const group = new THREE.Group()
    // Placed around the flight path set in CameraRig, thickest where the camera starts.
    const path = (t: number) => new THREE.Vector3().setFromSphericalCoords(168 - t * 96, 1.32 - t * 0.1, 0.8 + t * 0.44).add(new THREE.Vector3(0, 8 - t * 4, 0))
    for (let i = 0; i < 30; i++) {
      const t = 0.03 + (i / 30) * 0.86, s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, color: i % 3 ? '#fffaf0' : '#ffe6dc' }))
      s.position.copy(path(t)).add(new THREE.Vector3(Math.sin(i * 2.4) * (5 + (i % 5) * 4.4), Math.cos(i * 3.1) * (4 + (i % 4) * 3.4), Math.cos(i * 2.4) * 9))
      s.scale.setScalar(26 + (i % 5) * 7)
      s.material.rotation = i
      s.renderOrder = 5
      group.add(s)
    }
    return group
  }, [])
  useFrame(({ camera }) => {
    const { phase } = useStore.getState()
    if (!clouds.visible) return
    for (const s of clouds.children as THREE.Sprite[]) {
      // Thins out as the camera passes, so no cloud ever pops.
      s.material.opacity = THREE.MathUtils.smoothstep(s.position.distanceTo(camera.position), 4, 24)
      s.material.rotation += 0.0006
    }
    if (phase !== 'landing' && (camera.position.length() < 74 || live.idle)) clouds.visible = false
  })
  return <primitive object={clouds} />
}
