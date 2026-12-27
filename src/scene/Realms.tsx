import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { calm } from '../settings'
import { Cast } from './Cast'
import { Clouds } from './Clouds'
import { Islets } from './Islets'
import { HAZE, pulse, weather } from './materials'
import { Relics } from './Relics'
import { heavens, NOISE } from './Sky'
import { isSmall, live } from './stage'
import { War } from './War'
import { FIRE, glowing, war } from './rage'

const { lerp } = THREE.MathUtils
/** Light stands at +Z behind White, dark at -Z behind Black. */
const sign = (side: 'light' | 'dark') => (side === 'light' ? 1 : -1)

function many(geometry: THREE.BufferGeometry, material: THREE.Material, spots: THREE.Matrix4[]) {
  const m = new THREE.InstancedMesh(geometry, material, spots.length)
  spots.forEach((s, i) => m.setMatrixAt(i, s))
  m.computeBoundingSphere()
  return m
}

const planetShader = {
  vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; uniform vec3 a, b, c, air, lamp; uniform float bands, storm;
    ${NOISE}
    void main(){
      // Bands bend around slow storms, with fine threads inside each one.
      float warp = noise(vP * 2.6) * 1.1 + noise(vP * 6.) * .45, y = vP.y * bands + warp * storm;
      float w = sin(y + sin(vP.x * 3. + vP.y * 2.) * .7), fine = noise(vec3(vP.x * 3., y * 3.2, vP.z * 3.)) - .5;
      vec3 col = mix(a, b, smoothstep(-.5, .4, w + fine * .6)); col = mix(col, c, smoothstep(.72, .86, w + fine * .35)); col *= 1. + fine * .28;
      vec3 n = normalize(vN), eye = normalize(cameraPosition - vW); float l = dot(n, normalize(lamp)), rim = pow(1. - max(0., dot(n, eye)), 2.6);
      col *= .24 + .86 * smoothstep(-.28, .55, l) + .10 * smoothstep(.62, .72, l);
      col = mix(col, air, rim * (.30 + .55 * smoothstep(-.4, .5, l)));
      gl_FragColor = vec4(col, 1.);
    }`,
}
const ringShader = {
  vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vP; varying vec3 vW; uniform vec3 tint, lamp, heart; uniform float size;
    float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
    float grain(float r){ float i = floor(r), f = fract(r); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
    void main(){
      float r = length(vP.xy), k = (r - 1.32) / .82, g = grain(r * 34.) * .55 + grain(r * 90.) * .45;
      float a = smoothstep(0., .06, k) * smoothstep(1., .90, k) * (.35 + .75 * g) * (1. - .85 * smoothstep(.035, .0, abs(k - .62)));
      // The planet throws its shadow across the far side.
      vec3 v = vW - heart, l = normalize(lamp); float along = dot(v, l), off = length(v - l * along); float dim = along < 0. ? smoothstep(size * .92, size * 1.06, off) : 1.;
      gl_FragColor = vec4(tint * (.62 + .6 * g) * mix(.22, 1., dim), a * .85);
    }`,
}
function Planets() {
  const group = useMemo(() => {
    const g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 56, 36), band = new THREE.RingGeometry(1.3, 2.16, 96)
    const glow = document.createElement('canvas'); glow.width = glow.height = 128
    const x = glow.getContext('2d')!, r = x.createRadialGradient(64, 64, 26, 64, 64, 64)
    r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.35, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = r; x.fillRect(0, 0, 128, 128)
    const halo = new THREE.CanvasTexture(glow), srgb = (c: string) => { const k = new THREE.Color(c).convertLinearToSRGB(); return new THREE.Vector3(k.r, k.g, k.b) }
    const add = (at: [number, number, number], r: number, [a, b, c, air]: string[], lamp: [number, number, number], bands: number, storm: number, ring?: string) => {
      const l = { value: new THREE.Vector3(...lamp) }, spot = new THREE.Vector3(...at), hold = new THREE.Group()
      const m = new THREE.Mesh(ball, new THREE.ShaderMaterial({ ...planetShader, toneMapped: false, uniforms: { a: { value: srgb(a) }, b: { value: srgb(b) }, c: { value: srgb(c) }, air: { value: srgb(air) }, lamp: l, bands: { value: bands }, storm: { value: storm } } }))
      hold.position.copy(spot); hold.scale.setScalar(r); hold.rotation.z = 0.35
      const veil = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: air, opacity: 0.55, transparent: true, depthWrite: false, toneMapped: false }))
      veil.scale.setScalar(3.1)
      veil.renderOrder = -4
      hold.add(m, veil)
      if (ring) {
        const o = new THREE.Mesh(band, new THREE.ShaderMaterial({ ...ringShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { tint: { value: srgb(ring) }, lamp: l, heart: { value: spot }, size: { value: r } } }))
        o.rotation.x = 1.25
        o.renderOrder = -3
        hold.add(o)
      }
      g.add(hold)
    }
    add([74, 26, 92], 13, ['#ffc9a0', '#ffe3bd', '#f59f8c', '#fff0d2'], [-1, 0.5, -0.4], 7, 1.1, '#f2d39a')
    add([-96, 27, 92], 9.5, ['#6f9fe0', '#dfeeff', '#4c78c8', '#cfe4ff'], [1, 0.5, 0.35], 6, 1.7)
    add([-84, 31, -84], 12.5, ['#4a1a4a', '#7d2544', '#ff7a3c', '#ff9a78'], [1, 0.45, 0.6], 9, 0.9, '#c2465a')
    add([88, 30, -64], 6, ['#3b2a68', '#5a43a0', '#8a5fe0', '#a98cff'], [-1, 0.4, 0], 6, 1.5)
    // The outer worlds, far beyond the war.
    add([230, 95, 250], 46, ['#f7b7a0', '#ffe9c8', '#e98a86', '#fff0d2'], [-1, 0.5, -0.4], 8, 1.3, '#ffdfa6')
    add([-210, -70, 260], 26, ['#8fb7ea', '#eef6ff', '#5f86cf', '#dcebff'], [1, 0.5, 0.35], 6, 1.7)
    add([210, 60, -290], 52, ['#2b1248', '#5a1d52', '#ff5a3c', '#ff7a8a'], [-1, 0.45, 0.6], 10, 1, '#8a3cff')
    add([-250, 120, -190], 30, ['#1f1c4c', '#3a43a0', '#7a5fe0', '#8ca0ff'], [1, 0.4, 0], 6, 1.5)
    add([60, -190, -150], 34, ['#3a1030', '#701a3a', '#ff8a3c', '#ff9a78'], [0.2, 1, 0.4], 7, 1.2)
    return g
  }, [])
  useFrame((_, dt) => { if (!calm()) for (const p of group.children) p.children[0].rotation.y += Math.min(dt, 0.1) * 0.035 })
  return <primitive object={group} />
}

/** A few bright stars with crossed rays, twinkling slowly on their own. */
function Sparkles() {
  const points = useMemo(() => {
    const n = 64, p = new Float32Array(n * 3), k = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { const a = i * 2.399, y = -0.25 + ((i * 0.618) % 1) * 1.05, r = Math.sqrt(1 - Math.min(0.98, y * y)); p.set([Math.cos(a) * r * 210, y * 210, Math.sin(a) * r * 210], i * 3); k.set([(i * 0.37) % 1, ((i * 7) % 10) / 10], i * 2) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('look', new THREE.BufferAttribute(k, 2))
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { clock: pulse, scale: { value: 600 } }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 look; uniform float clock, scale; varying vec4 c; void main(){ float t = .55 + .45 * sin(clock * (.5 + look.x) + look.x * 40.); vec4 at = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * at; gl_PointSize = min(90., (5. + 11. * look.y * look.y) * scale / -at.z); c = vec4(position.z + modelMatrix[3].z > 0. ? vec3(1., .93, .74) : mix(vec3(1., .82, .62), vec3(.80, .74, 1.), look.x), t); }',
      fragmentShader: 'varying vec4 c; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); float a = exp(-r * 13.) * 1.4 + (exp(-abs(p.x) * 34.) + exp(-abs(p.y) * 34.)) * pow(max(0., 1. - r), 2.6) * .8; gl_FragColor = vec4(c.rgb * a * c.a, 1.); }',
    }))
    m.frustumCulled = false
    m.renderOrder = -9
    m.onBeforeRender = (gl, _s, camera) => { m.material.uniforms.scale.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) }
    return m
  }, [])
  // The stars go along with the viewer, so nobody ever flies past them.
  useFrame(({ camera }) => { points.position.copy(camera.position) })
  return <primitive object={points} />
}

/** Constellations of chess pieces, drawn as stars joined by thin lines. */
const PATTERNS: { at: [number, number]; size: number; color: string; points: [number, number][]; lines: number[][] }[] = [
  { at: [Math.PI + 0.72, 0.2], size: 24, color: '#ffc7b0', points: [[-3, -4], [3, -4], [2, -1], [3, 1.5], [1.6, 4], [0.8, 5], [0, 3.6], [-3.4, 1.6], [-3, 0.4], [-0.6, 1], [-2, -1.6]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]] },
  { at: [Math.PI - 0.62, 0.24], size: 20, color: '#d8c6ff', points: [[-3, -4], [3, -4], [1.8, -2.6], [1.6, 2], [2.6, 2.4], [2.6, 4.4], [1, 3.4], [0, 4.6], [-1, 3.4], [-2.6, 4.4], [-2.6, 2.4], [-1.6, 2], [-1.8, -2.6]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0]] },
  { at: [0.75, 0.26], size: 22, color: '#d89a2e', points: [[-3, -3], [3, -3], [4, 3], [2, 0.4], [0, 4], [-2, 0.4], [-4, 3]], lines: [[0, 1, 2, 3, 4, 5, 6, 0]] },
]
function Constellations() {
  const group = useMemo(() => {
    const g = new THREE.Group()
    for (const p of PATTERNS) {
      const k = p.size / 10, v = p.points.map(([x, y]) => new THREE.Vector3(x * k, y * k, 0))
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p.lines.flatMap((l) => l.slice(1).flatMap((n, i) => [v[l[i]], v[n]]))), new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.55, toneMapped: false }))
      const dots = many(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: p.color, toneMapped: false }), v.map((q, i) => new THREE.Matrix4().makeScale(1 - (i % 3) * 0.25, 1 - (i % 3) * 0.25, 1).setPosition(q)))
      const one = new THREE.Group().add(line, dots), [a, up] = p.at
      one.position.set(Math.sin(a) * 330, Math.sin(up) * 330, Math.cos(a) * 330)
      one.scale.setScalar(2.5)
      one.lookAt(0, 0, 0)
      g.add(one)
    }
    return g
  }, [])
  return <primitive object={group} />
}

/** Two comets a side, crossing slowly behind everything else. */
function Comets() {
  const group = useRef<THREE.Group>(null)
  const [geometry, materials] = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32
    const g = c.getContext('2d')!, f = g.createLinearGradient(0, 0, 256, 0)
    f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(0.9, 'rgba(255,255,255,.8)'); f.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = f; g.beginPath(); g.moveTo(0, 16); g.quadraticCurveTo(200, 3, 246, 8); g.quadraticCurveTo(258, 16, 246, 24); g.quadraticCurveTo(200, 29, 0, 16); g.fill()
    const map = new THREE.CanvasTexture(c)
    return [new THREE.PlaneGeometry(26, 2.4).translate(-13, 0, 0), ['#fff3c4', '#ff9a6b'].map((color) => new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))] as const
  }, [])
  useFrame(({ clock }) => {
    const g = group.current!
    g.visible = !calm() && live.level < 3
    g.children.forEach((o, i) => {
      const s = i % 2 ? -1 : 1, t = (clock.elapsedTime / (17 + i * 4) + i * 0.31) % 1, a = lerp(-1.3, 1.3, t)
      o.position.set(Math.sin(a) * 108, 42 - t * 34 + i * 4, Math.cos(a) * 108 * s)
      o.rotation.set(0, s > 0 ? a : Math.PI - a, 0)
      o.rotateZ(s > 0 ? -0.35 : Math.PI + 0.35)
      o.scale.setScalar(Math.sin(t * Math.PI))
    })
  })
  return <group ref={group}>{[0, 1, 2, 3].map((i) => <mesh key={i} geometry={geometry} material={materials[i % 2]} />)}</group>
}

function dragonHead() {
  const skull = mergeGeometries([
    new THREE.SphereGeometry(1, 16, 12).scale(0.95, 0.85, 1.15).toNonIndexed(),
    new THREE.BoxGeometry(1.05, 0.5, 1.5).translate(0, -0.05, 1.25).toNonIndexed(),
    new THREE.BoxGeometry(0.8, 0.24, 1.2).rotateX(0.32).translate(0, -0.62, 1).toNonIndexed(),
  ])
  const horns = mergeGeometries([-1, 1].flatMap((s) => [
    new THREE.ConeGeometry(0.2, 2, 7).rotateX(-1).translate(s * 0.5, 1.2, -0.8),
    new THREE.ConeGeometry(0.12, 1, 6).rotateX(-1.2).rotateY(s * 0.7).translate(s * 0.95, 0.2, -0.8),
    new THREE.CylinderGeometry(0.03, 0.06, 2.4, 5).rotateX(1.2).rotateY(s * 0.8).translate(s * 1.3, -0.1, 2.2),
  ]))
  const eyes = mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.17, 8, 8).translate(s * 0.62, 0.34, 0.7)))
  return [skull, horns, eyes]
}
/** The way each dragon flies: a long loop round its own planet, temples and cloud. The graphics card works it out for the body. */
const FLIGHT = /* glsl */ `
vec3 path(float t){ return vec3(-26. + sin(t) * 66. + sin(t * 2. + .6) * 9., 15. + sin(t * 3. + 1.) * 7. + cos(t * 2.) * 5., side * (71. + cos(t) * 23. + sin(t * 3.) * 5.)); }`
const flight = (t: number, side: number, v: THREE.Vector3) => v.set(-26 + Math.sin(t) * 66 + Math.sin(t * 2 + 0.6) * 9, 15 + Math.sin(t * 3 + 1) * 7 + Math.cos(t * 2) * 5, side * (71 + Math.cos(t) * 23 + Math.sin(t * 3) * 5))
const LENGTH = 0.72

/** A long serpent of the sky. Its body is one skin of overlapping scales that follows the head along the flight. */
function Dragon({ side }: { side: 'light' | 'dark' }) {
  const parts = useMemo(() => {
    const rows = isSmall() ? 90 : 150, around = 12, s = sign(side), p: number[] = [], index: number[] = []
    // x runs from head to tail, y around the body, z is 1 on the crest that stands along the back.
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= around; j++) p.push(i / rows, j / around, 0)
    for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) { const a = i * (around + 1) + j, b = a + around + 1; index.push(a, b, a + 1, b, b + 1, a + 1) }
    const crest = p.length / 3, teeth = rows * 2
    for (let i = 0; i <= teeth; i++) p.push(i / teeth, 0, 1, i / teeth, 1, 1)
    for (let i = 0; i < teeth; i++) { const a = crest + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index)
    const srgb = (c: string) => new THREE.Color(c).convertLinearToSRGB()
    const [back, belly, fin, glow] = side === 'light' ? ['#f0c878', '#fff3d6', '#f0805c', '#ffd36b'] : ['#7c1c36', '#d8925c', '#ff7434', '#ff5a2a']
    const uniforms = { at: { value: 0 }, side: { value: s }, clock: pulse, back: { value: srgb(back) }, belly: { value: srgb(belly) }, fin: { value: srgb(fin) }, glow: { value: srgb(glow) } }
    const body = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: /* glsl */ `uniform float at, side, clock; varying vec3 vN, vW, vT; varying vec3 vK; varying float ridge;
        ${FLIGHT}
        vec3 spine(float k){ float u = at - k * ${LENGTH}; vec3 p = path(u); float w = smoothstep(.0, .12, k); p.y += sin(k * 26. - clock * 2.) * .75 * w; p.x += sin(k * 19. - clock * 1.6) * .5 * w; return p; }
        void main(){
          float k = position.x; vec3 c = spine(k), f = normalize(spine(k - .004) - spine(k + .004)), r = normalize(cross(vec3(0., 1., 0.), f)), u = cross(f, r);
          float fat = 1.45 * (.62 + .38 * smoothstep(0., .10, k)) * pow(1. - k, .62) + .05; fat *= 1. + .10 * smoothstep(.12, .2, k) * smoothstep(.42, .3, k);
          vK = vec3(k, position.y, position.z); ridge = 0.; vT = f;
          if (position.z > .5) {
            float saw = fract(k * 75.), tall = (.35 + .65 * saw) * fat * 1.05 * smoothstep(.0, .05, k);
            vec3 p = c + u * (fat * .9 + position.y * tall) - f * position.y * saw * fat * .55; ridge = position.y; vN = r; vW = p;
          } else { float a = position.y * 6.28318; vN = r * sin(a) + u * cos(a); vW = c + (r * sin(a) * .92 + u * cos(a)) * fat; }
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
        }`,
      fragmentShader: HAZE + /* glsl */ `uniform vec3 back, belly, fin, glow; uniform float side, clock; varying vec3 vN, vW, vT; varying vec3 vK; varying float ridge;
        void main(){
          vec3 n = normalize(vN), eye = normalize(cameraPosition - vW), sun = normalize(vec3(-.35, .75, .55)), c;
          float light = 0.;
          if (vK.z > .5) { c = mix(back * .9, fin, smoothstep(0., .5, ridge)); c += glow * .35 * ridge * ridge; n = dot(n, eye) < 0. ? -n : n; }
          else {
            // Rows of round scales, every second row shifted by half, each shading the next.
            vec2 q = vec2(vK.y * 20., vK.x * 230.); float row = floor(q.y), fine = 1. - smoothstep(.35, .9, fwidth(q.y)); q.x += mod(row, 2.) * .5; vec2 f = vec2(fract(q.x) - .5, fract(q.y));
            float under = smoothstep(-.35, -.62, cos(vK.y * 6.28318)), edge = length(vec2(f.x * 1.15, f.y - .1)), rimmed = smoothstep(.72, .5, edge);
            vec3 plate = belly * (.80 + .25 * mix(.8, smoothstep(.05, .35, fract(vK.x * 95.)), fine)); rimmed = mix(.72, rimmed, fine); edge = mix(.3, edge, fine);
            c = mix(back * (.62 + .50 * rimmed) * (1. + .22 * smoothstep(.42, .60, edge) * rimmed), plate, under);
            vec3 across = normalize(cross(vT, n)); n = normalize(n + (across * f.x * .9 + vT * (.5 - f.y) * .7) * (1. - under) * fine);
            // A line of runes burns along each flank.
            float flank = exp(-pow((abs(fract(vK.y) - .5) - .27) / .022, 2.)), mark = smoothstep(.55, .8, sin(vK.x * 210.)) * smoothstep(.02, .08, vK.x) * (1. - vK.x);
            light = flank * mark * (.6 + .4 * sin(clock * 2. - vK.x * 30.));
          }
          float l = dot(n, sun), rim = pow(1. - max(0., dot(n, eye)), 3.);
          c *= mix(vec3(.50, .40, .66), vec3(1.06, 1.02, .98), smoothstep(-.15, .45, l));
          c += vec3(1., .95, .85) * pow(max(0., dot(reflect(-sun, n), eye)), 22.) * .35 + mix(vec3(.75, .22, .35), vec3(1., .92, .75), step(0., side)) * rim * .45;
          c = mix(c, glow * 1.25, clamp(light, 0., 1.));
          gl_FragColor = vec4(haze(c, vW, .5), 1.);
        }`,
    }))
    body.frustumCulled = false
    const skin = weather(new THREE.MeshStandardMaterial({ color: back, roughness: 0.42, emissive: back, emissiveIntensity: side === 'light' ? 0.18 : 0.35 }), { haze: 0.5 })
    const bright = weather(new THREE.MeshStandardMaterial({ color: fin, roughness: 0.55, emissive: fin, emissiveIntensity: 0.4 }), { haze: 0.5 })
    const [skull, horns, eyes] = dragonHead(), head = new THREE.Group()
    // A mane of flames behind the jaw joins the head to the crest.
    const mane = mergeGeometries(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 4.2; return new THREE.ConeGeometry(0.24, 1.5 + (i % 3) * 0.5, 4).translate(0, 0.9, 0).rotateX(-1.05).translate(0, 0.62, -0.5).rotateZ(a) }))
    head.add(new THREE.Mesh(skull, skin), new THREE.Mesh(mane, bright), new THREE.Mesh(horns, new THREE.MeshStandardMaterial({ color: side === 'light' ? '#fff6da' : '#e9c7a0', roughness: 0.4 })), new THREE.Mesh(eyes, new THREE.MeshBasicMaterial({ color: side === 'light' ? '#3f86e0' : '#ffe25a', toneMapped: false })))
    head.scale.setScalar(1.5)
    // Its breath: a long cone of fire from the open jaw.
    const breath = new THREE.Mesh(new THREE.ConeGeometry(3.6, 17, 20, 14, true).rotateX(-Math.PI / 2).translate(0, -0.3, 10), glowing({ power: { value: 0 }, side: { value: side === 'light' ? 1 : 0 } }, `varying vec2 at; varying float lost; uniform float clock; void main(){ at = vec2(uv.x, (position.z - 1.5) / 17.); vec3 p = position; p.xy *= 1. + .25 * sin(at.y * 9. - clock * 11.); vec3 n = normalize(mat3(modelMatrix) * vec3(position.xy, .001)), w = (modelMatrix * vec4(p, 1.)).xyz; lost = abs(dot(n, normalize(cameraPosition - w))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      FIRE + `varying vec2 at; varying float lost; uniform float clock, power, side; void main(){ float n = fire(vec2(at.x * 8., at.y * 4. - clock * 5.)), reach = power * 1.15, a = smoothstep(reach, reach - .35, at.y + (n - .5) * .5) * smoothstep(.15, .55, n + (1. - at.y) * .5) * smoothstep(.0, .55, lost) * step(.02, power); gl_FragColor = vec4(flame(clamp(1. - at.y * 1.1 + (n - .5) * .6, 0., 1.), side), a * .9); }`))
    breath.renderOrder = 4
    head.add(breath)
    const g2 = new THREE.Group().add(body, head)
    return { group: g2, head, breath, uniforms }
  }, [side])
  const tools = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }), [])
  useFrame(({ clock }) => {
    parts.group.visible = live.level < 3
    if (!parts.group.visible) return
    const s = sign(side), t = (calm() ? 5 : clock.elapsedTime) * 0.062 + (s > 0 ? 4.1 : 3.6), { a, b } = tools
    parts.uniforms.at.value = t
    flight(t + 0.012, s, a); flight(t + 0.03, s, b)
    parts.head.position.copy(a); parts.head.lookAt(b)
    const k = (war.clock.value + (s > 0 ? 0 : 4.5)) % 9, power = Math.min(THREE.MathUtils.smoothstep(k, 1, 1.8), 1 - THREE.MathUtils.smoothstep(k, 4.6, 5.4))
    parts.breath.material.uniforms.power.value = power
    parts.breath.visible = power > 0.02 && !calm()
  })
  return <primitive object={parts.group} />
}

/** Motes of light and shadow drifting inwards and going out where they meet. The graphics card moves them all. */
function Drift() {
  const count = isSmall() ? 260 : 800
  const points = useMemo(() => {
    const seed = new Float32Array(count * 4), pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) seed.set([Math.random(), Math.random(), Math.random(), i % 2], i * 4)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, scale: { value: 600 }, middle: { value: 0 } },
      vertexShader: `attribute vec4 seed; uniform float time, scale, middle; varying vec4 vc;
        void main(){
          float side = seed.w * 2. - 1., t = fract(time * (.028 + seed.y * .02) + seed.x);
          float x = (seed.z - .5) * 62., near = smoothstep(11., 4., abs(x));
          // Low paths run beside the board and high ones over it, so the pieces stay clear.
          float y = mix(-3. + seed.y * 20., 8. + seed.y * 13., near) + sin(time * .5 + seed.x * 40.) * .7;
          vec3 p = vec3(x + sin(time * .3 + seed.y * 30.) * 1.6, y, mix(side * 44., middle, 1. - pow(1. - t, 1.4)));
          vec4 m = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * m;
          gl_PointSize = clamp((.16 + seed.y * .3) * (1. - .5 * t) * scale / -m.z, 1., 26.);
          vec3 c = side > 0. ? mix(vec3(1., .97, .82), vec3(1., .78, .36), seed.z) : mix(vec3(.2, .05, .26), vec3(.85, .16, .2), step(.6, seed.z));
          vc = vec4(c, smoothstep(0., .15, t) * smoothstep(1., .8, t) * .9);
        }`,
      fragmentShader: 'varying vec4 vc; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = vc.a * smoothstep(1., .2, r); if (a < .02) discard; gl_FragColor = vec4(vc.rgb, a); }',
    }))
    p.frustumCulled = false
    return p
  }, [count])
  useFrame(({ size, camera, gl }, delta) => {
    points.visible = !calm() && live.level < 3
    points.geometry.setDrawRange(0, live.level ? count >> 1 : count)
    const u = points.material.uniforms
    u.time.value += Math.min(delta, 0.1)
    u.middle.value = -heavens.push * 9
    u.scale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <primitive object={points} />
}

const jag = (from: THREE.Vector3, to: THREE.Vector3, width: number, out: Float32Array, bends: number) => {
  // A flat ribbon that turns a few sharp corners on the way.
  const p = new THREE.Vector3(), q = new THREE.Vector3()
  for (let i = 0; i <= bends; i++) {
    const t = i / bends, w = width * (1 - t * 0.8), j = i && i < bends ? 1 : 0
    p.lerpVectors(from, to, t)
    q.set((Math.random() - 0.5) * 5 * j, (Math.random() - 0.5) * 2 * j, (Math.random() - 0.5) * 3 * j)
    p.add(q)
    out.set([p.x - w, p.y, p.z, p.x + w, p.y, p.z], i * 6)
  }
}
const BENDS = 9
/** Dark lightning: at most one short flash every few seconds, far below the rate that can trouble anyone's eyes. */
function Lightning() {
  const mesh = useMemo(() => {
    const g = new THREE.BufferGeometry(), index: number[] = []
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BENDS + 1) * 6), 3))
    for (let i = 0; i < BENDS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(index)
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd0e6', transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))
    m.frustumCulled = false
    return m
  }, [])
  const wait = useRef(3)
  useFrame((_, delta) => {
    heavens.bolt *= Math.exp(-Math.min(delta, 0.1) * 5)
    mesh.visible = heavens.bolt > 0.06
    mesh.material.opacity = Math.min(1, heavens.bolt * 1.4)
    if (calm()) return
    wait.current -= delta
    if (wait.current > 0) return
    wait.current = 3.5 + Math.random() * 6 - heavens.battle * 1.5
    const x = (Math.random() - 0.5) * 70, p = mesh.geometry.attributes.position
    jag(new THREE.Vector3(x, 34, -72), new THREE.Vector3(x + (Math.random() - 0.5) * 22, -14, -58), 0.42, p.array as Float32Array, BENDS)
    p.needsUpdate = true
    heavens.struck.set(x, 12, -66).normalize()
    heavens.bolt = 1
  })
  return <primitive object={mesh} />
}

/** Everything that floats around the arena, from the far planets in to the battle overhead. */
export function Realms() {
  return <><Sparkles /><Constellations /><Planets /><Comets /><Clouds /><Islets /><Dragon side="light" /><Dragon side="dark" /><Cast /><War /><Relics /><Drift /><Lightning /></>
}
