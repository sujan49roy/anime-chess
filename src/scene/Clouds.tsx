import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { heavens, NOISE } from './Sky'
import { isSmall, live } from './stage'

/** Four heaps of cloud, painted once: red is the light on them, green their thin bright rim, alpha their body. */
export const heap = /* glsl */ `
varying vec2 vUv;
${NOISE}
void main(){
  vec2 cell = floor(vUv * 2.), q = fract(vUv * 2.) * 2. - 1.; float seed = cell.x + cell.y * 2. + 1.;
  // The outline curls, and every curl also bends the light.
  vec3 at = vec3(q * 3.1, seed * 7.);
  vec2 curl = vec2(heaps(at), heaps(at + 31.)) - .33, fine = vec2(heaps(at * 2.7), heaps(at * 2.7 + 17.)) - .33;
  vec2 p = q + curl * .22 + fine * .09;
  vec3 n = vec3(0.); float all = 0., thick = 0.;
  // A mound of balls: wide at the foot, with two or three towers.
  for (int i = 0; i < 26; i++) {
    float f = float(i), u = hash(vec3(seed, f, 1.)) * 2. - 1., v = hash(vec3(seed, f, 2.)), tower = .35 + .65 * exp(-pow((u - (hash(vec3(seed, 3., 5.)) - .5) * .8) / .36, 2.));
    vec2 c = vec2(u * .62, -.52 + v * 1.08 * tower * (1. - abs(u) * .45)); float r = mix(.30, .13, v) * (1. - abs(u) * .32);
    vec2 d = p - c; float in2 = 1. - dot(d, d) / (r * r); if (in2 <= 0.) continue;
    float z = sqrt(in2) * r + hash(vec3(seed, f, 3.)) * .20, w = exp(z * 17.);
    n += normalize(vec3(d / r, sqrt(in2) + .15)) * w; all += w; thick = max(thick, in2);
  }
  // Flat underneath, where it sits on warm air.
  float foot = smoothstep(-.78, -.54, p.y), a = smoothstep(.02, .30, thick) * foot * smoothstep(1., .86, max(abs(q.x), abs(q.y)));
  n = all > 0. ? normalize(n / all + vec3((curl + fine * .8) * 1.5, 0.)) : vec3(0., 0., 1.);
  float lit = clamp(.36 + .62 * dot(n, normalize(vec3(-.42, .78, .30))) + q.y * .30, 0., 1.);
  gl_FragColor = vec4(lit, smoothstep(.42, .05, thick) * foot, 0., a);
}`

interface Heap { at: [number, number, number]; size: number; dark: boolean; cell: number; thick: number }
/** Low banks all the way round, taller ones out where the giants stand, and a few loose heaps between. */
function layout(): Heap[] {
  const r = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s) }, list: Heap[] = []
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + r(i) * 0.16, d = 118 + r(i + 40) * 52
    list.push({ at: [Math.sin(a) * d, -40 + r(i + 80) * 17, Math.cos(a) * d], size: 84 + r(i + 120) * 46, dark: Math.cos(a) < 0, cell: i % 4, thick: 0.96 })
  }
  // In front of the giants, hiding where they end.
  for (let i = 0; i < 12; i++) { const s = i % 2 ? -1 : 1, k = i >> 1; list.push({ at: [-100 - (k % 3) * 7, -6 + (k % 3) * 5 - (k > 3 ? 8 : 0), s * (26 + k * 13)], size: 52 + (k % 3) * 13, dark: s < 0, cell: (i * 3) % 4, thick: 0.92 }) }
  for (let i = 0; i < 14; i++) { const s = i % 2 ? -1 : 1, k = i >> 1, a = (k / 6 - 0.5) * 2.5; list.push({ at: [Math.sin(a) * (74 + (k % 3) * 9), -27 + ((k * 11) % 5) * 4.5, Math.cos(a) * (74 + (k % 3) * 9) * s], size: 34 + (k % 3) * 12, dark: s < 0, cell: (i + k) % 4, thick: 0.8 }) }
  // Beyond them the sky goes on: a wide sea of cloud below and great towers far out.
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + r(i + 200) * 0.18, low = i % 3 === 0, d = low ? 60 + r(i + 210) * 150 : 215 + r(i + 220) * 110
    list.push({ at: [Math.sin(a) * d, low ? -118 - r(i + 230) * 30 : -70 + r(i + 240) * 130, Math.cos(a) * d], size: 120 + r(i + 250) * 100, dark: Math.cos(a) < 0, cell: i % 4, thick: 0.94 })
  }
  return list.sort((a, b) => Math.hypot(...b.at) - Math.hypot(...a.at))
}

/** Banks of cloud in several depths, all drawn at once. They catch the lightning and the clash of blades. */
export function Clouds() {
  const gl = useThree((s) => s.gl)
  const { mesh, material, target } = useMemo(() => {
    const list = layout(), g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry)
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((c) => [...c.at, c.size])), 4))
    g.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((c, i) => [c.dark ? 1 : 0, c.cell, c.thick, (i * 0.618) % 1])), 4))
    g.instanceCount = list.length
    const size = isSmall() ? 512 : 1024
    const target = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false })
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { map: { value: target.texture }, time: { value: 0 }, bolt: { value: 0 }, clash: { value: 0 }, struck: { value: heavens.struck } },
      vertexShader: /* glsl */ `attribute vec4 spot, kind; uniform float time, bolt, clash; uniform vec3 struck; varying vec2 vUv; varying vec4 look; varying float flash;
        void main(){
          vec3 c = spot.xyz; float a = sin(time * .021 + kind.w * 40.) * .07;
          c.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * c.xz; c.y += sin(time * .11 + kind.w * 30.) * .9;
          vec4 at = viewMatrix * vec4(c, 1.);
          float flip = step(.5, kind.w) * 2. - 1.;
          at.xy += position.xy * vec2(spot.w, spot.w * .72);
          vUv = (vec2(mod(kind.y, 2.), floor(kind.y / 2.)) + vec2(uv.x * flip + (1. - flip) * .5, uv.y)) * .5;
          // Heaps thin out before the view reaches them, so none ever pops or fills the screen.
          look = vec4(kind.x, kind.w, kind.z * smoothstep(spot.w * .45, spot.w * 1.1, -at.z), 0.);
          flash = bolt * exp(-acos(clamp(dot(normalize(c), struck), -1., 1.)) * 2.6) + clash * exp(-distance(c, vec3(-118., 44., 0.)) / 42.);
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `uniform sampler2D map; varying vec2 vUv; varying vec4 look; varying float flash;
        void main(){
          vec4 t = texture2D(map, vUv); float a = t.a * look.z; if (a < .01) discard;
          float l = smoothstep(.12, .86, t.r);
          vec3 day = mix(mix(vec3(.74, .62, .76), vec3(.90, .74, .74), look.y), mix(vec3(1., .93, .85), vec3(1., .97, .92), look.y), l) + vec3(.10, .06, .0) * t.g * l;
          vec3 ember = mix(vec3(.36, .18, .48), vec3(.68, .15, .22), step(.55, look.y));
          vec3 night = mix(vec3(.050, .022, .085), ember * .92, l * l) + ember * .30 * t.g * l;
          vec3 c = mix(day, night, look.x);
          c += mix(vec3(.12, .09, .02), vec3(.62, .46, .92), look.x) * flash * (.25 + l);
          gl_FragColor = vec4(c, a);
        }`,
    })
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    mesh.renderOrder = -2
    return { mesh, material, target }
  }, [])
  useLayoutEffect(() => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: heap, depthTest: false, blending: THREE.NoBlending, toneMapped: false }))
    quad.frustumCulled = false
    const before = gl.getRenderTarget()
    gl.setRenderTarget(target); gl.render(new THREE.Scene().add(quad), new THREE.Camera()); gl.setRenderTarget(before)
    quad.geometry.dispose(); quad.material.dispose()
  }, [gl, target])
  useFrame((_, delta) => {
    const u = material.uniforms
    if (!calm()) u.time.value += Math.min(delta, 0.1)
    u.bolt.value = heavens.bolt; u.clash.value = heavens.clash
    mesh.visible = live.level < 3
  })
  return <primitive object={mesh} />
}
