import * as THREE from 'three'
import type { Point } from './actor'
import { heavens, halo, Sparks, squares } from './effects'
import { load } from './assets'
import { SHARED } from './scenes'
import { Stage } from './theatre'

/**
 * The story universe: eight small worlds, each on its own square of the board, float among the stars. A trail
 * of light joins them and ends at the Crown. It grows as the story is told.
 */

const { smoothstep: smooth, lerp } = THREE.MathUtils
/** Where each world floats, and the Crown after the last. */
const SPOTS: Point[] = [[0, 0, 0], [5.4, 0.7, -5.6], [1.6, 2.1, -12.4], [-5.2, 2.9, -17.2], [-2, 4.3, -24.6], [5, 5.4, -29.6], [7.4, 7, -37.6], [1.2, 8.4, -43.6], [-2.4, 11.4, -52]]
export const CROWN = SPOTS.length - 1
export const UNIVERSE = ['worlds', 'crystal-cage', 'astral-crown']

/** The rough rock under a square. */
function rock(seed: number) {
  const g = new THREE.CylinderGeometry(1.36, 0.08, 1.7, 14, 7), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), down = (0.85 - y) / 1.7, a = Math.atan2(z, x)
    if (down < 0.01) { p.setXYZ(i, x * 0.94, y, z * 0.94); continue }
    const n = Math.sin(a * 3 + seed + down * 5) * 0.16 + Math.sin(a * 7 + seed * 2 - down * 9) * 0.09, k = (1 + n) * (1 - 0.35 * Math.sin(down * Math.PI))
    p.setXYZ(i, x * k, y - Math.abs(n) * 1.2 * down, z * k)
  }
  const flat = g.toNonIndexed(); flat.computeVertexNormals()
  return flat.translate(0, -0.95, 0)
}

export class Universe {
  readonly stage = new Stage()
  /** How far the trail has come: 2.5 is halfway from the third world to the fourth. */
  reached = 0
  private trail!: THREE.ShaderMaterial
  private worlds: THREE.Group[] = []
  private glows: THREE.Sprite[] = []
  private sky = heavens()
  private from = -1; private to = 0; private since = 0; private long = 1
  private at = new THREE.Vector3(); private eye = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3()
  private hits: THREE.Mesh[] = []
  /** How the player has turned, moved and zoomed away from the stop's own view, and where that is heading. */
  private own = { yaw: 0, pitch: 0, zoom: 1, move: new THREE.Vector3() }; private goal = { yaw: 0, pitch: 0, zoom: 1, move: new THREE.Vector3() }; private before = 0

  async build() {
    const s = this.stage, gold = new THREE.MeshStandardMaterial({ color: '#e2ab45', roughness: 0.32, metalness: 0.85 })
    s.stageLook({ exposure: 1.08, env: 0.34, sky: ['#d5ccff', '#5a3f80', 1.25], sun: [[-14, 20, 16], 2.8, '#ffe6c0', 1] })
    s.sun.castShadow = false
    s.scene.add(this.sky.group)
    const minis = (await load('worlds')).scene
    for (const [i, scene] of SHARED.entries()) {
      const g = new THREE.Group(), dark = i % 2 === 1
      g.position.set(...SPOTS[i])
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.14, 2.24).translate(0, -0.13, 0), new THREE.MeshStandardMaterial({ color: dark ? '#3a2f6b' : '#f6ecdc', roughness: 0.35 }))
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 2.3).translate(0, -0.12, 0), gold)
      const under = new THREE.Mesh(rock(i * 1.7), new THREE.MeshStandardMaterial({ color: dark ? '#5b4d8c' : '#a596b8', roughness: 0.95, flatShading: true }))
      under.position.y = -0.1
      g.add(slab, rim, under)
      if (scene.id === 'terms') {
        const board = squares(0.24); board.build(1)
        const cage = (await load('crystal-cage')).scene.clone(); cage.scale.setScalar(0.42)
        g.add(board.group, cage)
      } else { const m = new THREE.Group().add(minis.getObjectByName(scene.id)!.clone()); m.position.y = scene.id === 'lost' || scene.id === 'crown' ? -0.02 : 0.05; g.add(m) }
      const glow = halo(scene.light, 5.6); glow.renderOrder = -1; s.scene.add(glow); this.glows.push(glow)
      const hit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.world = i; g.add(hit); this.hits.push(hit)
      g.rotation.y = i % 2 ? 0.32 : -0.28
      s.scene.add(g); this.worlds.push(g)
    }
    const crown = (await load('astral-crown')).scene.clone(), end = new THREE.Vector3(...SPOTS[CROWN]), ring = halo('#ffd27a', 13)
    crown.scale.setScalar(2.1); crown.position.copy(end); ring.position.copy(end)
    const light = s.lamp('#ffcf90', 60, [end.x, end.y + 0.3, end.z + 1], 16)
    s.scene.add(crown, ring)

    // A warm sun and a violet moon stand at either end of the sky, and broken squares of the board drift between.
    const ball = (color: string, glow: string, size: number, at: Point, dark: boolean) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 48, 32), new THREE.MeshStandardMaterial({ color, roughness: 1, emissive: color, emissiveIntensity: dark ? 0.22 : 0.75 })), h = halo(glow, size * 5.4)
      m.position.set(...at); h.position.set(...at); h.material.opacity = 0.55; h.renderOrder = -1; s.scene.add(m, h)
      const band = new THREE.Mesh(new THREE.RingGeometry(size * 1.45, size * 1.95, 90), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })); band.position.set(...at); band.rotation.set(1.25, dark ? -0.35 : 0.3, 0); s.scene.add(band)
    }
    ball('#ffd9a0', '#ffc06a', 7, [-33, 24, -80], false); ball('#6a48b8', '#9a6bff', 9, [58, 20, -74], true)
    const bits = [0, 1].map((dark) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), new THREE.MeshStandardMaterial({ color: dark ? '#3a2f6b' : '#f3e6d2', roughness: 0.4 }), 70); m.frustumCulled = false; s.scene.add(m); return m }), one = new THREE.Object3D()
    s.on((t) => {
      for (const [d, m] of bits.entries()) {
        for (let i = 0; i < 70; i++) {
          const a = i * 2.39996 + d, r = 9 + ((i * 7.31 + d * 3) % 17), k = i / 70
          one.position.set(Math.cos(a) * r, 5 + k * 6 + Math.sin(a * 3) * 7 + Math.sin(t * 0.3 + i) * 0.25, 4 - k * 58 + Math.sin(a) * 5); one.rotation.set(t * 0.07 + i, t * 0.05 + i * 2, i); one.scale.setScalar(SPOTS.some(([x, y, z]) => Math.hypot(x - one.position.x, y - one.position.y, z - one.position.z) < 4.2) ? 0 : 0.18 + 0.5 * ((i * 0.618) % 1))
          one.updateMatrix(); m.setMatrixAt(i, one.matrix)
        }
        m.instanceMatrix.needsUpdate = true
      }
    })

    // The trail passes just in front of each world and turns once round the Crown.
    const path = new THREE.CatmullRomCurve3(SPOTS.map(([x, y, z], i) => new THREE.Vector3(x + (i === CROWN ? 0 : 0.3), y - (i === CROWN ? 0.6 : 0.34), z + (i === CROWN ? 0 : 1.75))), false, 'catmullrom', 0.6)
    this.trail = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { reached: { value: 0 }, time: { value: 0 }, wide: { value: 1 } },
      vertexShader: 'uniform float wide; varying vec2 v; varying vec3 n, e; void main(){ v = uv; vec4 p = modelViewMatrix * vec4(position + normal * wide, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float reached, time; varying vec2 v; varying vec3 n, e;
        void main(){ float at = v.x * ${CROWN}., f = pow(abs(dot(normalize(n), normalize(e))), 1.6), lit = smoothstep(reached + .02, reached - .06, at), tip = exp(-abs(at - reached) * 9.);
          float flow = .62 + .38 * sin(at * 16. - time * 2.4), dash = step(.55, fract(at * 9.)) * .1;
          vec3 c = mix(vec3(.62, .55, 1.) * dash, mix(vec3(1., .66, .24), vec3(1., .93, .72), f) * flow, lit) + vec3(1., .9, .65) * tip * step(.001, reached);
          gl_FragColor = vec4(c * f, 1.); }`,
    })
    const line = new THREE.TubeGeometry(path, 420, 0.03, 8)
    // Equal steps of the trail, world to world, whatever the distance between them.
    const core = new THREE.Mesh(line, this.trail), soft = new THREE.Mesh(line, this.trail.clone())
    this.trail.uniforms.wide.value = 0
    ;(soft.material as THREE.ShaderMaterial).uniforms = { reached: this.trail.uniforms.reached, time: this.trail.uniforms.time, wide: { value: 0.05 } }
    core.frustumCulled = soft.frustumCulled = false; s.scene.add(core, soft)

    const n = 260, dust = new Sparks(n, '#ffd58c', 0.028), p = new THREE.Vector3(); s.scene.add(dust.object)
    s.on((t) => {
      this.sky.time.value = t; this.trail.uniforms.time.value = t; this.trail.uniforms.reached.value = this.reached
      this.worlds.forEach((g, i) => { g.position.y = SPOTS[i][1] + Math.sin(t * 0.5 + i * 1.7) * 0.07; const on = i <= this.reached + 0.05; this.glows[i].material.opacity = on ? 0.4 + 0.06 * Math.sin(t + i) : 0.12 })
      crown.rotation.y = t * 0.16; ring.material.opacity = 0.35 + 0.25 * smooth(this.reached, CROWN - 1, CROWN); light.intensity = 60 + 60 * smooth(this.reached, CROWN - 1, CROWN)
      for (let i = 0; i < n; i++) {
        const u = ((i * 0.6180339 + t * 0.006 * (1 + (i % 3))) % 1) * Math.max(0.0001, this.reached / CROWN), a = i * 2.4 + t * 0.4, r = 0.08 + 0.3 * ((i * 0.37) % 1)
        path.getPoint(Math.min(1, u), p)
        dust.set(i, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.z + Math.sin(a * 0.7) * r, this.reached > 0.02 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i)) : 0)
      }
      dust.flush()
    })
    // Each glow stays behind its world, wherever the camera is.
    s.on(() => this.glows.forEach((o, i) => { const at = this.worlds[i].position; o.position.copy(at).sub(s.camera.position).setLength(2.6).add(at) }))
    s.fly = (camera, t, aspect) => this.look(camera, t, aspect)
    return this
  }

  /** Where the camera looks at a stop from. -1 is the view over all of it. */
  private view(stop: number, eye: THREE.Vector3, at: THREE.Vector3) {
    if (stop < 0) { eye.set(-7.5, 7.5, 15); at.set(1.4, 3.6, -14); return }
    const [x, y, z] = SPOTS[stop]
    if (stop === CROWN) { eye.set(x + 0.6, y + 0.9, z + 9.5); at.set(x, y - 0.9, z) } else {
      const [nx, , nz] = SPOTS[stop + 1], l = Math.hypot(nx - x, nz - z)
      eye.set(x - ((nx - x) / l) * 4.7 + 0.2, y + 2, z - ((nz - z) / l) * 4.7 + 0.6); at.set(x + ((nx - x) / l) * 0.6, y - 0.25, z)
    }
  }
  private look(camera: THREE.PerspectiveCamera, t: number, aspect: number) {
    const k = smooth(Math.min(1, (t - this.since) / this.long), 0, 1)
    this.view(this.from, this.eye, this.at); this.view(this.to, this.a, this.b)
    this.eye.lerp(this.a, k); this.at.lerp(this.b, k)
    this.eye.y += Math.sin(k * Math.PI) * 0.8
    // The player's own turn, move and zoom, which settle softly.
    const soft = 1 - Math.exp(-Math.min(0.1, Math.max(0, t - this.before)) * 7), { own, goal } = this
    this.before = t
    own.yaw += (goal.yaw - own.yaw) * soft; own.pitch += (goal.pitch - own.pitch) * soft; own.zoom += (goal.zoom - own.zoom) * soft; own.move.lerp(goal.move, soft)
    const away = this.b.subVectors(this.eye, this.at), round = new THREE.Spherical().setFromVector3(away)
    round.theta += own.yaw; round.phi = THREE.MathUtils.clamp(round.phi + own.pitch, 0.12, Math.PI - 0.25); round.radius *= own.zoom
    this.at.add(own.move); this.eye.setFromSpherical(round).add(this.at)
    camera.position.copy(this.eye); camera.position.x += Math.sin(t * 0.22) * 0.18; camera.position.y += Math.sin(t * 0.31) * 0.08
    camera.lookAt(this.at)
    camera.fov = aspect < 1 ? 62 : lerp(50, 42, Math.min(1, aspect - 1))
  }
  steer(how: 'turn' | 'move' | 'zoom', x: number, y: number) {
    const g = this.goal, c = this.stage.camera
    if (how === 'turn') { g.yaw -= x * 2.6; g.pitch = THREE.MathUtils.clamp(g.pitch + y * 1.8, -1.6, 1.9) } else if (how === 'zoom') { g.zoom = THREE.MathUtils.clamp(g.zoom * Math.exp(x), 0.38, 9) } else {
      const far = c.position.distanceTo(this.at) * 0.8
      g.move.addScaledVector(this.a.setFromMatrixColumn(c.matrix, 0), -x * far).addScaledVector(this.a.setFromMatrixColumn(c.matrix, 1), y * far).clampLength(0, 40)
    }
  }
  /** Flies to a stop and says how long that takes. */
  go(stop: number, t: number, seconds?: number) {
    if (stop !== this.to || seconds === 0) { const g = this.goal; g.yaw = g.pitch = 0; g.zoom = 1; g.move.set(0, 0, 0) }
    this.from = this.to; this.to = stop; this.since = t
    if (seconds === 0) this.from = stop
    return (this.long = Math.max(0.01, seconds ?? (this.from === stop ? 0 : 2.6 + 0.5 * Math.min(4, Math.abs(stop - this.from)))))
  }
  /** Which world is under a point of the screen, from -1 to 1 on both axes. */
  pick(x: number, y: number) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x, y), this.stage.camera)
    return (r.intersectObjects(this.hits, false)[0]?.object.userData.world as number | undefined) ?? null
  }
}
