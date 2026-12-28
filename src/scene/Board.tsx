import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Square } from '../game/rules'
import { after } from '../clock'
import { calm } from '../settings'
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
const wide = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2)
const beat = { value: 0 }
/** Rings of light. `kind` 0 is an empty square you may move to, 1 a piece you may take, 2 the king in check. */
const ringMaterial = (color: string, kind: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, uniforms: { beat, color: { value: new THREE.Color(color).convertLinearToSRGB() }, kind: { value: kind } },
  vertexShader: 'varying vec2 at; void main(){ at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 at; uniform float beat, kind; uniform vec3 color;
    float band(float r, float c, float w){ float d = abs(r - c); return smoothstep(w, w * .35, d) + .55 * exp(-d * d / (w * w * 7.)); }
    void main(){
      float r = length(at), a; vec3 c = color;
      if (kind < .5) { float k = .5 + .5 * sin(beat * 3.2); a = band(r, .23 + .015 * k, .036) * (.78 + .22 * k) + .18 * smoothstep(.23, .0, r); c = mix(c, vec3(1.), .5 * band(r, .23 + .015 * k, .012)); }
      else if (kind < 1.5) { float k = .5 + .5 * sin(beat * 3.2); a = band(r, .43 + .012 * k, .03) * (.8 + .2 * k); c = mix(c, vec3(1.), .4 * band(r, .43 + .012 * k, .014)); }
      else {
        // Slow rings of red spreading from under the king, a little more than one a second.
        float t = fract(beat * .55), u = fract(beat * .55 + .5);
        a = .75 * smoothstep(.62, .12, r) * (.72 + .28 * sin(beat * 3.4)) + band(r, .3 + t * .5, .035) * (1. - t) + band(r, .3 + u * .5, .035) * (1. - u);
        a *= smoothstep(.85, .7, r);
      }
      // A soft dark edge keeps the light readable on cream squares as well as on black ones.
      float at0 = kind < .5 ? .23 : .43, shade = kind < 1.5 ? .5 * exp(-pow((r - at0) / .075, 2.)) : 0.;
      a = min(1., a);
      float all = a + shade * (1. - a);
      gl_FragColor = vec4(mix(color * .22, c, a / max(all, .001)), all);
    }`,
})
const LIGHTS = { go: ringMaterial('#12cdf5', 0), take: ringMaterial('#ffb02e', 1), check: ringMaterial('#ff1f3d', 2) }

function Mark({ square, color, opacity, y }: { square: Square; color: string; opacity: number; y: number }) {
  const p = squareToWorld(square)
  return (
    <mesh geometry={plate} position={[p.x, y, p.z]} renderOrder={1}>
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
function Ring({ square, material, y }: { square: Square; material: THREE.Material; y: number }) {
  const p = squareToWorld(square)
  return <mesh geometry={wide} material={material} position={[p.x, y, p.z]} renderOrder={2} />
}

/** A line of red light running from whoever gives check to the king. */
const threat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, uniforms: { beat },
  vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec2 at; uniform float beat; void main(){ float d = abs(at.x - .5) * 2., k = fract(at.y * 3. - beat * 1.1), a = smoothstep(1., .2, d) * (.32 + .55 * smoothstep(.0, .5, k) * smoothstep(1., .6, k)) * smoothstep(0., .12, at.y) * smoothstep(1., .9, at.y); gl_FragColor = vec4(mix(vec3(.92, .06, .20), vec3(1., .72, .66), smoothstep(.35, .0, d) * .6), a); }',
})
const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
function Threat({ from, to }: { from: Square; to: Square }) {
  const a = squareToWorld(from), b = squareToWorld(to)
  return <mesh geometry={strip} material={threat} position={[(a.x + b.x) / 2, 0.009, (a.z + b.z) / 2]} rotation-y={Math.atan2(a.x - b.x, a.z - b.z)} scale={[0.2, 1, a.distanceTo(b)]} renderOrder={2} />
}

function Marks() {
  const { selected, targets, last, check: now, checkers, pieces, move } = useStore()
  // The warning comes when the piece that gives check has arrived, not while it is still on its way.
  const [seen, setSeen] = useState(-1)
  useEffect(() => after(move.event ? live.lands * 1000 : 0, () => setSeen(move.seq)), [move])
  const check = seen === move.seq ? now : null
  const hover = useRef<THREE.Mesh>(null), finger = useMemo(() => matchMedia('(pointer: coarse)').matches, [])
  useFrame((_, delta) => {
    if (!calm()) beat.value += Math.min(delta, 0.1)
    const m = hover.current!
    m.visible = !!live.hover && !!live.dragging
    if (live.hover) { squareToWorld(live.hover, m.position); m.position.y = 0.012 }
  })
  const taken = new Set(pieces.map((p) => p.square))
  return (
    <>
      {last && [last.from, last.to].map((s) => <Mark key={'l' + s} square={s} color="#ffd257" opacity={0.34} y={0.004} />)}
      {check && checkers.map((s) => <Threat key={s} from={s} to={check} />)}
      {check && <Ring square={check} material={LIGHTS.check} y={0.01} />}
      {selected && <Mark square={selected} color="#4fd0e6" opacity={0.5} y={0.008} />}
      {targets.map((s) => <Ring key={s} square={s} material={taken.has(s) ? LIGHTS.take : LIGHTS.go} y={0.014} />)}
      {/* Under a finger the square itself is hidden, so there its light reaches out on every side. */}
      <mesh ref={hover} geometry={plate} scale={finger ? 1.7 : 1} renderOrder={1}><meshBasicMaterial color="#4fd0e6" transparent opacity={finger ? 0.6 : 0.45} depthWrite={false} toneMapped={false} /></mesh>
    </>
  )
}

export function Board({ model }: { model: THREE.Object3D | null }) {
  return <>{model ? <primitive object={model} /> : <StandInBoard />}<Marks /></>
}
