import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { isSmall, reducedMotion } from './stage'

const sky = /* glsl */ `
varying vec3 vDir;
uniform float contrast;
float hash(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  vec3 q = d * 2.1;
  vec3 warp = vec3(fbm(q), fbm(q + 5.2), fbm(q + 9.7));
  float a = fbm(q * 1.2 + warp * 2.4);
  float b = fbm(q * 2.2 - warp * 1.8 + 3.);
  float wisps = pow(1. - abs(2. * fbm(q * 1.7 + warp * 3.1 + 11.) - 1.), 5.);
  vec3 cream = vec3(1., .885, .70), butter = vec3(1., .72, .38), rose = vec3(.93, .36, .42), lilac = vec3(.42, .27, .72), milk = vec3(1.25, 1.17, 1.02);
  vec3 c = mix(cream, butter, smoothstep(.36, .62, a) * .75);
  c = mix(c, rose, smoothstep(.46, .70, b) * .72);
  c = mix(c, lilac, smoothstep(.50, .72, warp.x * .55 + a * .5) * .8);
  c = mix(c, milk, wisps * .75);
  float core = pow(max(dot(d, normalize(vec3(.25, .16, -1.))), 0.), 6.);
  c = mix(c, milk * 1.12, core * .55);
  // Bright stars, larger ones with a soft bloom.
  for (int i = 0; i < 2; i++) {
    vec3 g = d * (i == 0 ? 70. : 34.), id = floor(g);
    float h = hash(id + float(i) * 31.);
    float r = length(fract(g) - .5);
    c += step(i == 0 ? .955 : .975, h) * vec3(1.3, 1.2, 1.05) * smoothstep(i == 0 ? .16 : .2, 0., r) * (i == 0 ? 1. : 2.2);
  }
  if (contrast > 1.) c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, .4);
  gl_FragColor = vec4(pow(c, vec3(contrast)), 1.);
}`

/** Paints the nebula into a cube map once, then uses it as sky and as reflections. */
export function Nebula() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    const target = new THREE.WebGLCubeRenderTarget(isSmall() ? 768 : 1280, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const material = new THREE.ShaderMaterial({
      uniforms: { contrast: { value: 1 } }, side: THREE.BackSide, depthWrite: false, toneMapped: false, fragmentShader: sky,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    })
    const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material)
    const room = new THREE.Scene().add(ball)
    new THREE.CubeCamera(0.1, 50, target).update(gl, room)
    // Reflections use a deeper version, so porcelain and gold keep their shape against a bright sky.
    material.uniforms.contrast.value = 3.4
    const mirror = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType })
    new THREE.CubeCamera(0.1, 50, mirror).update(gl, room)
    const pmrem = new THREE.PMREMGenerator(gl)
    const env = pmrem.fromCubemap(mirror.texture)
    mirror.dispose()
    scene.background = target.texture
    scene.environment = env.texture
    scene.environmentIntensity = 0.85
    ball.geometry.dispose(); material.dispose(); pmrem.dispose()
    return () => { scene.background = scene.environment = null; target.dispose(); env.dispose() }
  }, [gl, scene])
  useFrame((_, dt) => { if (!reducedMotion()) scene.backgroundRotation.y += Math.min(dt, 0.1) * 0.006 })
  return <Glints />
}

/** Slow drifting motes that give the space around the arena depth. */
function Glints() {
  const ref = useRef<THREE.Points>(null)
  const geometry = useMemo(() => {
    const n = isSmall() ? 350 : 900, p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const r = 24 + Math.random() * 70, a = Math.random() * Math.PI * 2
      p.set([Math.cos(a) * r, (Math.random() - 0.5) * 70, Math.sin(a) * r], i * 3)
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3))
  }, [])
  const dot = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, '#fff'); r.addColorStop(0.25, '#ffffffcc'); r.addColorStop(1, '#ffffff00')
    g.fillStyle = r; g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }, [])
  useFrame((_, dt) => { if (!reducedMotion()) ref.current!.rotation.y += Math.min(dt, 0.1) * 0.01 })
  return (
    <points ref={ref} geometry={geometry}>
      <pointsMaterial map={dot} size={0.7} color="#fffdf4" transparent depthWrite={false} opacity={0.95} />
    </points>
  )
}
