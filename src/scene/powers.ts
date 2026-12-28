import * as THREE from 'three'

/**
 * The powers of the pieces, as shapes of light: shock waves, a dome where two powers meet, sword strokes,
 * whirlwinds, seals and pillars of light, and thunder. All are made once at load and used again and again.
 */

const HASH = 'float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }'
/** `u` runs from 0 to 1 over the life of the shape. Light that also covers a little shows on cream squares as well as on dark ones. */
const HEAD = `uniform float u, seed, force; uniform vec3 a, b; varying vec2 v; varying vec3 vN, vE, vP; ${HASH}\n#define SHOW(c, l) { float q = clamp(l, 0., 1.6) * force; if (q < .004) discard; gl_FragColor = vec4((c) * q, min(.55, q * .5)); }\n`
const VERTEX = 'varying vec2 v; varying vec3 vN, vE, vP; void main(){ v = uv; vP = position; vec4 at = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vE = -at.xyz; gl_Position = projectionMatrix * at; }'

const flat = () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const tube = (low: number, high: number, tall: number) => new THREE.CylinderGeometry(high, low, tall, 48, 8, true).translate(0, tall / 2, 0)
const SHAPES = {
  /** A wave running out over the floor. */
  ring: { count: 14, shape: flat, code: `void main(){ vec2 p = vP.xz; float r = length(p), k = atan(p.y, p.x), out_ = 1. - pow(1. - u, 2.4), at = .06 + .88 * out_, w = n(vec2(k * 5.1 + seed * 9., u * 5.)) * .05 * at, d = r - at + w;
      float front = smoothstep(.035, .0, abs(d)) + .55 * smoothstep(.0, -.30, d) * smoothstep(-.42, -.05, d) * (.4 + .6 * n(vec2(k * 11., r * 6. - u * 3.))) + .4 * smoothstep(.02, .0, abs(d + .14));
      SHOW(mix(a, vec3(1.), .45 * smoothstep(.03, .0, abs(d))), front * pow(1. - u, 1.3) * smoothstep(1., .9, r)) }` },
  /** Where two powers meet: one half burns in the light of each. */
  dome: { count: 6, shape: () => new THREE.SphereGeometry(1, 40, 24), code: `void main(){ float rim = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.6), side = smoothstep(-.12, .12, vP.x + (n(vP.yz * 5. + seed + u * 3.) - .5) * .5), cell = n(vP.xy * 7. + seed) * n(vP.zy * 9. - u * 4.);
      vec3 c = mix(a, b, side); float seam = smoothstep(.10, .0, abs(vP.x + (n(vP.yz * 5. + seed + u * 3.) - .5) * .3));
      SHOW(mix(c, vec3(1.), rim * .35 + seam * .6), (rim * 1.1 + cell * .5 + seam * .55) * pow(1. - u, 1.1) * smoothstep(0., .06, u)) }` },
  /** One stroke of a sword: a crescent that is drawn and gone. */
  slash: { count: 10, shape: () => new THREE.PlaneGeometry(2, 2), side: true, code: `void main(){ vec2 p = v * 2. - 1.; float r = length(p), k = atan(p.y, p.x) / 3.14159, s = u * 2.6 - 1.05, tail = smoothstep(s - .95, s, k) * smoothstep(s + .04, s, k), lune = r - .80;
      float wide = .17 * sin(clamp((k + 1.) * .5, 0., 1.) * 3.14159), body = smoothstep(wide, .0, abs(lune + wide * .5)), core = smoothstep(.03, .0, abs(lune));
      SHOW(mix(a, vec3(1.), core * .9 + .15), (body * .75 + core * 1.1) * tail * (1. - u * u)) }` },
  /** Air turning around someone. */
  wind: { count: 5, shape: () => tube(0.5, 0.8, 1), side: true, code: `void main(){ float turns = 0., fall = smoothstep(0., .12, v.y) * smoothstep(1., .55, v.y), life = smoothstep(0., .15, u) * smoothstep(1., .55, u);
      for (int i = 0; i < 4; i++) { float f = float(i), k = fract(v.x * (1. + step(2., f)) + f * .27 + v.y * (.9 + f * .35) - u * (4. + f * 1.3)), w = (.035 + .03 * h(vec2(f, 2.))) * (.5 + n(vec2(v.y * 6. + f * 5., u * 6.))); turns += smoothstep(w, w * .2, abs(k - .5)) * (.6 + .4 * n(vec2(v.y * 9. - u * 12., f))) + .16 * smoothstep(w * 4., 0., abs(k - .5)); }
      SHOW(mix(a, vec3(1.), .25), turns * .8 * fall * life) }` },
  /** A seal of light drawn on the floor. */
  seal: { count: 5, shape: flat, code: `float line(float d, float w){ return smoothstep(w, w * .3, abs(d)); }
      float star(vec2 p, float turn, float r){ float l = 0.; for (int i = 0; i < 3; i++) { float k = turn + float(i) * 2.0944; l = max(l, line(dot(p, vec2(cos(k), sin(k))) - r * .5, .014) * step(length(p), r)); } return l; }
      void main(){ vec2 p = vP.xz; float r = length(p), k = atan(p.y, p.x), t = u * 2.2 + seed, open_ = smoothstep(0., .22, u), size = .35 + .65 * open_; p /= size; r /= size;
      float marks = step(.45, h(vec2(floor((k + t) * 7.), 3.))) * line(r - .80, .045) * step(.25, fract((k + t) * 7.)), l = line(r - .93, .02) + line(r - .70, .012) + line(r - .28, .012) + marks * .8 + star(p, t, .70) + star(p, t + 1.0472, .70) + .20 * smoothstep(1., .0, r);
      SHOW(mix(a, vec3(1.), .3), l * open_ * smoothstep(1., .7, u) * smoothstep(1.02, .97, r)) }` },
  /** Power that runs from one to the other, along X. */
  stream: { count: 4, shape: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), side: true, code: `void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vE))), 1.4), run = n(vec2(v.x * 9. + vP.x * 3. - u * 9., vP.x * 7. - u * 26. + seed)), core = pow(edge, 5.);
      SHOW(mix(a, vec3(1.), core * .5), (edge * (.15 + 1.1 * run * run) + core * .35) * smoothstep(0., .35, vP.x) * smoothstep(0., .15, u) * smoothstep(1., .9, u)) }` },
  /** Light standing from the floor to the sky. */
  pillar: { count: 5, shape: () => tube(1, 1, 1), side: true, code: `void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vE))), 1.6), run = n(vec2(v.x * 22., v.y * 3. - u * 7.)); SHOW(mix(a, vec3(1.), .35 + edge * .3), edge * (.45 + .6 * run) * pow(1. - v.y, 1.5) * smoothstep(0., .12, u) * smoothstep(1., .5, u)) }` },
  /** Thunder from the sky: always turned to the viewer. */
  bolt: { count: 5, shape: () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), side: true, upright: true, code: `float way(float y, float s){ return (n(vec2(y * 5., s)) - .5) * .5 + (n(vec2(y * 17., s + 4.)) - .5) * .16; }
      void main(){ float s = seed + floor(u * 5.) * 3.1, x = v.x - .5, foot = smoothstep(0., .25, v.y), l = 0.; for (int i = 0; i < 3; i++) { float f = float(i), d = abs(x - way(v.y, s + f * 7.) * foot * (1. + f * .7)); l += (smoothstep(.030 - .008 * f, .004, d) + .30 * smoothstep(.16, .0, d)) * (i == 0 ? 1. : .5 * smoothstep(0., .5, v.y)); }
      SHOW(mix(a, vec3(1.), smoothstep(.4, 1., l) * .9), l * pow(1. - u, 1.2) * smoothstep(1., .8, v.y)) }` },
} satisfies Record<string, { count: number; shape: () => THREE.BufferGeometry; code: string; side?: boolean; upright?: boolean }>
type Kind = keyof typeof SHAPES

interface One { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; age: number; life: number }
const PALE = new THREE.Color('#fff')

export class Powers {
  readonly group = new THREE.Group()
  private pools = {} as Record<Kind, { all: One[]; next: number }>
  constructor() {
    for (const [name, s] of Object.entries(SHAPES) as [Kind, { count: number; shape: () => THREE.BufferGeometry; code: string; side?: boolean }][]) {
      const geometry = s.shape()
      this.pools[name] = { next: 0, all: Array.from({ length: s.count }, (_, i) => {
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
          uniforms: { u: { value: 0 }, seed: { value: i }, force: { value: 1 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: VERTEX, fragmentShader: HEAD + s.code,
          transparent: true, depthWrite: false, toneMapped: false, side: s.side ? THREE.DoubleSide : THREE.FrontSide,
          blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        }))
        mesh.visible = false; mesh.renderOrder = 3
        this.group.add(mesh)
        return { mesh, age: 0, life: 1 }
      }) }
    }
  }
  private put(kind: Kind, life: number, a: THREE.Color, force = 1, b: THREE.Color = PALE) {
    const pool = this.pools[kind], one = pool.all[(pool.next = (pool.next + 1) % pool.all.length)], u = one.mesh.material.uniforms
    one.age = 0; one.life = life; one.mesh.visible = true
    u.u.value = 0; u.seed.value = Math.random() * 40; u.force.value = force; u.a.value.copy(a); u.b.value.copy(b)
    return one.mesh
  }
  ring(x: number, z: number, size: number, life: number, tint: THREE.Color, force = 1) { const m = this.put('ring', life, tint, force); m.position.set(x, 0.022, z); m.scale.setScalar(size) }
  /** `way` points from the one whose light is `a` to the one whose light is `b`. */
  dome(at: THREE.Vector3, way: THREE.Vector3, size: number, life: number, a: THREE.Color, b: THREE.Color, force = 1) { const m = this.put('dome', life, a, force, b); m.position.copy(at); m.rotation.y = Math.atan2(-way.z, way.x); m.userData.size = size }
  /** A stroke in the upright plane across `yaw`, tilted by `roll`. */
  slash(at: THREE.Vector3, yaw: number, roll: number, size: number, tint: THREE.Color, life = 0.42) { const m = this.put('slash', life, tint, 1.15); m.position.copy(at); m.rotation.set(-0.5, yaw, roll, 'YXZ'); m.scale.setScalar(size) }
  wind(x: number, z: number, size: number, tall: number, life: number, tint: THREE.Color, force = 1) { const m = this.put('wind', life, tint, force); m.position.set(x, 0.02, z); m.scale.set(size, tall, size) }
  seal(x: number, z: number, size: number, life: number, tint: THREE.Color) { const m = this.put('seal', life, tint); m.position.set(x, 0.026, z); m.scale.setScalar(size) }
  pillar(x: number, z: number, size: number, tall: number, life: number, tint: THREE.Color) { const m = this.put('pillar', life, tint); m.position.set(x, 0, z); m.scale.set(size, tall, size) }
  stream(from: THREE.Vector3, to: THREE.Vector3, wide: number, life: number, tint: THREE.Color) { const m = this.put('stream', life, tint, 0.8); m.position.copy(from); m.rotation.y = Math.atan2(from.z - to.z, to.x - from.x); m.scale.set(from.distanceTo(to), wide, wide) }
  bolt(x: number, z: number, tint: THREE.Color, life = 0.6, tall = 9) { const m = this.put('bolt', life, tint, 1.2); m.position.set(x, 0, z); m.scale.set(2.6, tall, 1) }

  clear() { for (const { all } of Object.values(this.pools)) for (const o of all) o.mesh.visible = false }
  update(delta: number, eye: THREE.Vector3) {
    for (const [kind, { all }] of Object.entries(this.pools)) for (const o of all) {
      const { mesh: m } = o
      if (!m.visible) continue
      o.age += delta
      const u = (m.material.uniforms.u.value = o.age / o.life)
      if (u >= 1) { m.visible = false; continue }
      if (kind === 'dome') m.scale.setScalar(m.userData.size * (0.25 + 0.75 * (1 - (1 - u) ** 3)))
      if (kind === 'bolt') m.rotation.y = Math.atan2(eye.x - m.position.x, eye.z - m.position.z)
    }
  }
}
