import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { HAZE, pulse } from './materials'
import { boulder } from './rocks'
import { NOISE } from './Sky'
import { rnd } from './rage'
import { isSmall, live } from './stage'

/**
 * What a real sky is littered with: threads and knots of cosmic dust, and one broken belt of rock that
 * crosses it at a slant. Nothing here is even: some parts are crowded and others almost empty.
 */

/** Uneven threads of dust: where each begins, how it runs and bends, how loose it is, its share of the grains, and its colour. */
const THREADS: { from: [number, number, number]; run: [number, number, number]; bend: [number, number, number]; loose: number; share: number; color: string }[] = [
  { from: [-190, 88, -70], run: [250, -64, -96], bend: [18, 46, -30], loose: 17, share: 0.27, color: '#b98cff' },
  { from: [120, -48, -150], run: [-60, 118, 128], bend: [52, 10, 20], loose: 13, share: 0.15, color: '#7fb4ff' },
  { from: [-150, -56, 60], run: [148, 40, 92], bend: [-20, -38, 30], loose: 20, share: 0.17, color: '#e0953e' },
  { from: [58, 74, 46], run: [96, 32, 84], bend: [6, 24, -18], loose: 9, share: 0.09, color: '#ff9fb0' },
  { from: [-46, 46, -128], run: [26, 12, -14], bend: [10, -8, 8], loose: 11, share: 0.12, color: '#ff8f7a' },
]

function grains() {
  const count = isSmall() ? 1000 : 3400, spot = new Float32Array(count * 3), look = new Float32Array(count * 4), hue = new Float32Array(count * 3), p = new THREE.Vector3(), c = new THREE.Color(), white = new THREE.Color('#fff6ec')
  const bell = (i: number, k: number) => (rnd(i, k) + rnd(i, k + 1) + rnd(i, k + 2)) / 1.5 - 1
  for (let i = 0; i < count; i++) {
    let pick = rnd(i, 1), thread: (typeof THREADS)[number] | undefined
    for (const t of THREADS) { if (pick < t.share) { thread = t; break } pick -= t.share }
    if (thread) {
      // Grains gather in knots along the thread.
      const t = THREE.MathUtils.clamp(Math.floor(rnd(i, 2) ** 1.4 * 7) / 7 + rnd(i, 3) * 0.2, 0, 1), arch = Math.sin(t * Math.PI), wide = thread.loose * (0.35 + rnd(Math.floor(t * 7), thread.share * 90) * 1.2)
      p.set(...thread.from).add(new THREE.Vector3(...thread.run).multiplyScalar(t)).add(new THREE.Vector3(...thread.bend).multiplyScalar(arch))
      p.x += bell(i, 4) * wide; p.y += bell(i, 7) * wide * 0.7; p.z += bell(i, 10) * wide
      c.set(thread.color).lerp(white, rnd(i, 13) ** 2 * 0.8)
    } else {
      const a = rnd(i, 4) * 6.2832, d = 42 + rnd(i, 5) ** 0.7 * 175
      p.set(Math.sin(a) * d, (rnd(i, 6) - 0.42) * 150, Math.cos(a) * d)
      c.set(p.z > 0 ? '#cf8432' : '#b9a4ff').lerp(white, rnd(i, 13) * 0.6)
    }
    // The arena itself stays clear.
    const near = Math.hypot(p.x, p.z)
    if (near < 34) { const k = 34 / Math.max(near, 0.5); p.x *= k; p.z *= k }
    spot.set([p.x, p.y, p.z], i * 3); look.set([0.27 + rnd(i, 14) ** 5 * 1.1, rnd(i, 15), rnd(i, 16), p.z > 0 ? 1 : 0], i * 4); hue.set([c.r, c.g, c.b], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(spot, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 4)); g.setAttribute('hue', new THREE.BufferAttribute(hue, 3))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { clock: pulse, scale: { value: 600 } }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `attribute vec4 look; attribute vec3 hue; uniform float clock, scale; varying vec4 c;
      void main(){
        // Slow currents: each grain wanders a little way of its own while the whole cloud turns.
        float a = clock * .0035 * (.4 + look.y), w = clock * (.05 + look.z * .09) + look.y * 40.; vec3 p = position; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; p += vec3(sin(w), cos(w * .7 + 1.), sin(w * .8 + 2.)) * (1. + 3. * look.z);
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        float size = look.x * 2.4 * scale / -m.z; gl_PointSize = clamp(size, 1.3, 15.);
        // Too small to draw becomes fainter instead of flickering, and none ever fills the view.
        c = vec4(hue, (.62 + .34 * sin(clock * (.4 + look.z) + look.y * 60.)) * clamp(size / 1.3, .35, 1.) * smoothstep(8., 26., -m.z) * mix(1., .8, look.w));
      }`,
    fragmentShader: 'varying vec4 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = c.a * (smoothstep(1., .0, r) * .7 + smoothstep(.45, .0, r) * .6); if (a < .02) discard; gl_FragColor = vec4(c.rgb, min(1., a)); }',
  }))
  m.frustumCulled = false
  m.renderOrder = 2
  return { mesh: m, count }
}

/** A belt of broken rock at a slant, thick at one end and thinning out, with gaps where something once passed through. */
function belt() {
  const count = isSmall() ? 70 : 150, base = boulder(9, 2)
  const m = new THREE.InstancedMesh(base, new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { clock: pulse },
    vertexShader: /* glsl */ `uniform float clock; varying vec3 vW, vN, vP;
      void main(){ vP = position * 2.2 + instanceMatrix[3].xyz;
        // Each one tumbles about an axis of its own.
        vec3 o = instanceMatrix[3].xyz, x = normalize(sin(o * 1.7) + .01); float a = clock * (.05 + .22 * fract(o.x * 3.7)), c = cos(a), s = sin(a);
        vec3 p = mat3(instanceMatrix) * position, n = mat3(instanceMatrix) * normal; p = p * c + cross(x, p) * s + x * dot(x, p) * (1. - c); n = n * c + cross(x, n) * s + x * dot(x, n) * (1. - c);
        vW = (modelMatrix * vec4(p + o, 1.)).xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: HAZE + NOISE + /* glsl */ `varying vec3 vW, vN, vP; void main(){
      vec3 eye = normalize(cameraPosition - vW), n = normalize(vN + (vec3(noise(vP * 3.), noise(vP * 3. + 9.), noise(vP * 3. + 17.)) - .5) * .9); float side = smoothstep(-30., 30., vW.z), l = dot(n, normalize(vec3(-.4, .7, .5))) , grit = .55 + .9 * noise(vP * 1.4) * (.6 + .8 * noise(vP * 7.)), rim = pow(1. - max(0., dot(n, eye)), 3.);
      vec3 c = mix(mix(vec3(.045, .035, .075), vec3(.42, .36, .47), smoothstep(-.2, 1., l)), mix(vec3(.30, .24, .27), vec3(.92, .80, .68), smoothstep(-.2, 1., l)), side) * grit;
      gl_FragColor = vec4(haze(c + mix(vec3(.46, .22, .80), vec3(1., .74, .40), side) * rim * .16, vW, .4), 1.); }`,
  }), count)
  const o = new THREE.Object3D()
  for (let i = 0; i < count; i++) {
    let a = 2.05 + rnd(i, 1) ** 1.7 * 3.3
    if (a > 3.2 && a < 3.46) a += 0.3
    const d = 128 + (rnd(i, 2) + rnd(i, 3) - 1) * 34
    o.position.set(Math.sin(a) * d, 58 + Math.sin(a * 1.3 + 0.6) * 46 + (rnd(i, 4) - 0.5) * 17, Math.cos(a) * d)
    // It arches over the two titans, so nothing drifts across their faces or blades.
    o.position.y += 66 * THREE.MathUtils.smoothstep(0.98 - Math.abs(a - 4.71), 0, 0.24)
    // And over the lord of the moon behind Black, whom White looks in the face.
    o.position.y += 86 * THREE.MathUtils.smoothstep(0.5 - Math.abs(a - 3.42), 0, 0.2)
    o.rotation.set(i, i * 2.1, i * 0.7)
    o.scale.setScalar(0.35 + rnd(i, 5) ** 6 * 6.5)
    o.updateMatrix(); m.setMatrixAt(i, o.matrix)
  }
  m.frustumCulled = false
  return { mesh: m, count }
}

export function Dust() {
  const { dust, rocks } = useMemo(() => ({ dust: grains(), rocks: belt() }), [])
  useFrame(({ gl, camera }) => {
    const share = [1, 0.6, 0.35, 0][live.level]
    dust.mesh.visible = rocks.mesh.visible = share > 0
    dust.mesh.geometry.setDrawRange(0, Math.ceil(dust.count * share * (calm() ? 0.6 : 1)))
    rocks.mesh.count = Math.ceil(rocks.count * share)
    dust.mesh.material.uniforms.scale.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <><primitive object={dust.mesh} /><primitive object={rocks.mesh} /></>
}
