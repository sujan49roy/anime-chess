import * as THREE from 'three'

/** Where the player may go in a story. A room, which is one that is not `high`, ends at its walls; outdoors they may go a little way beyond the ground of the story, and up to where they see all of it, but never so far that the land runs out. */
export interface Roam { /** West, east, north, south: where the story happens. */ ground: [number, number, number, number]; /** Added on every side for the camera. */ wide?: number; /** The camera's greatest height. */ high: number; /** Furthest from what it looks at. */ far?: number }

/** What the land is made of. */
const LAND = /^(grass|ground|snow|land|plaza|path|cobble|water)$/
const { clamp, euclideanModulo } = THREE.MathUtils
/** Outdoors: how far beyond the story and above its height the player may fly, how far from what they look at, and how close to the ground. */
const BEYOND = 6, ABOVE = 5, FAR = 17, LOW = 0.35
/** Keeps a value between two limits, all but a part of what goes beyond them. */
const edge = (v: number, low: number, high: number, loose: number) => { const kept = clamp(v, low, high); return kept + (v - kept) * loose }
const V = new THREE.Vector3(), W = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0)
/** Things that a camera may pass through: leaves, water, light. */
const SOFT = /leaf|water|fall|glass|sky|flame|glow|beam|view|smoke|mist|sheer|curtain|lit|bark|grass-tuft/i

/**
 * The player's own camera in a story. It turns fully around a point, and that point can be flown in every
 * direction: along the view, to the sides, up and down. Only the ground, and the walls of a room, are in the way.
 */
export class Explorer {
  on = false
  private at = new THREE.Vector3(); private to = new THREE.Vector3()
  private turn = { yaw: 0, tilt: 1.2, far: 4 }; private goal = { yaw: 0, tilt: 1.2, far: 4 }
  private clear = Infinity; private wall = Infinity
  private ray = new THREE.Raycaster(); private solid: THREE.Object3D[] | null = null
  private count = 0; private moved = true
  private idle = 0; private since = 0
  /** Heights of the ground that have been looked up, by place. Looking is slow, so it is done once for each. */
  private known = new Map<string, number>(); private asked = false; private lift = 0
  /** Which way the keys are held: right, up and ahead, from -1 to 1. */
  walk = new THREE.Vector3(); private pace = new THREE.Vector3()
  fast = false
  /** Turns slowly by itself once a story is over, until the player takes over. */
  drift = false

  constructor(private roam: Roam, private places: () => THREE.Object3D[]) {}
  private get room() { return this.roam.high < 4 }

  /** Takes over from the film camera without a jump. */
  begin(camera: THREE.PerspectiveCamera, look: THREE.Vector3) {
    V.copy(look).sub(camera.position)
    // A look into the sky or far away begins at a nearer point on the same line.
    V.setLength(clamp(V.length(), 0.8, this.room ? this.roam.far ?? 4 : 14))
    this.at.copy(camera.position).add(V); this.to.copy(this.at); this.since = 0
    const round = new THREE.Spherical().setFromVector3(V.negate())
    this.turn = { yaw: round.theta, tilt: round.phi, far: round.radius }; this.goal = { ...this.turn }
    this.on = this.moved = true; this.clear = this.wall = Infinity; this.idle = this.lift = 0; this.pace.set(0, 0, 0)
    this.keep()
  }
  /** The story has moved to another place. */
  move(roam: Roam) { this.roam = roam; this.solid = this.land = null; this.last = -Infinity; this.known.clear(); this.low.clear() }
  private things() {
    if (this.solid) return this.solid
    const all: THREE.Object3D[] = []
    for (const p of this.places()) if (p.visible) p.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent && !SOFT.test((o.material as THREE.Material).name) && !(o.material instanceof THREE.MeshBasicMaterial)) all.push(o) })
    return (this.solid = all)
  }
  /** How high the ground is below a point, or null while it is not known. At most one place is looked up in a frame. */
  private ground(p: THREE.Vector3) {
    const from = Math.max(p.y, this.at.y), key = `${Math.round(p.x / 0.8)},${Math.round(p.z / 0.8)},${Math.round(from / 3)}`
    let y = this.known.get(key)
    if (y === undefined) {
      if (this.asked) return null
      this.asked = true
      this.ray.set(W.set(p.x, from + 1.6, p.z), DOWN); this.ray.near = 0; this.ray.far = 90
      y = this.ray.intersectObjects(this.things(), false)[0]?.point.y ?? -Infinity
      this.known.set(key, y)
    }
    return y
  }
  /** How high the open land is at a point, whatever stands on it. Until it is known, the last height that was. */
  private floor(p: THREE.Vector3) {
    const key = `${Math.round(p.x / 1.5)},${Math.round(p.z / 1.5)}`
    let y = this.low.get(key)
    if (y === undefined) {
      if (this.sought) return this.last
      this.sought = true
      this.ray.set(W.set(p.x, 90, p.z), DOWN); this.ray.near = 0; this.ray.far = 200
      if (!this.land) { this.land = []; for (const place of this.places()) if (place.visible) place.traverse((o) => { if (o instanceof THREE.Mesh && LAND.test((o.material as THREE.Material).name)) this.land!.push(o) }) }
      y = this.ray.intersectObjects(this.land, false)[0]?.point.y ?? -Infinity
      this.low.set(key, y)
    }
    return (this.last = y)
  }
  private low = new Map<string, number>(); private land: THREE.Object3D[] | null = null; private last = -Infinity; private sought = false
  /** Holds the point that is looked at inside the world. */
  private keep() {
    const [w, e, n, s] = this.roam.ground, out = this.room ? this.roam.wide ?? 0.5 : BEYOND, t = this.to
    t.set(clamp(t.x, w - out, e + out), clamp(t.y, this.room ? 0.2 : -20, this.room ? this.roam.high : this.roam.high + ABOVE - 1), clamp(t.z, n - out, s + out))
    if (!this.room) t.y = Math.max(t.y, this.floor(t) + 0.5)
  }
  steer(how: 'turn' | 'move' | 'zoom', x: number, y: number) {
    const g = this.goal, most = this.room ? this.roam.far ?? 4.4 : FAR
    this.idle = 0; this.drift = false; this.moved = true
    if (how === 'turn') { g.yaw -= x * 3.4; g.tilt = clamp(g.tilt - y * 2.8, 0.04, 3.1) }
    else if (how === 'zoom') {
      const want = g.far * Math.exp(x)
      // Closer than close: the camera itself goes on ahead.
      if (want < 0.8) this.fly(0, 0, 0.8 - want + 0.15)
      g.far = clamp(want, 0.8, most)
    } else this.fly(-x * g.far * 1.1, y * g.far * 1.1, 0)
  }
  /** Goes to the right, upward as the camera sees it, and ahead. */
  private fly(right: number, up: number, ahead: number) {
    const { yaw, tilt } = this.goal, c = Math.cos(yaw), k = Math.sin(yaw), high = Math.cos(tilt), wide = Math.sin(tilt)
    this.to.x += right * c - ahead * k * wide - up * k * high; this.to.y += up * wide - ahead * high; this.to.z += -right * k - ahead * c * wide - up * c * high
    this.moved = true; this.keep()
  }
  /** Goes over to a place under a point of the screen. */
  visit(camera: THREE.Camera, x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), camera); this.ray.near = 0; this.ray.far = 90
    const hit = this.ray.intersectObjects(this.things(), false)[0]
    if (!hit) return
    this.to.copy(hit.point); this.to.y += 1.1; this.keep()
    this.goal.far = Math.min(this.goal.far, 4.5); this.drift = false; this.moved = true
  }
  apply(camera: THREE.PerspectiveCamera, dt: number, aspect: number) {
    const { turn, goal, pace } = this, soft = 1 - Math.exp(-dt * 10)
    this.asked = this.sought = false
    // The keys fly: gently off, gently to a halt.
    pace.lerp(this.walk, 1 - Math.exp(-dt * 7))
    if (pace.lengthSq() > 1e-4) { const v = (this.room ? 2.4 : 5.5) * (this.fast ? 2.6 : 1) * dt; this.drift = false; this.fly(pace.x * v, 0, pace.z * v); this.to.y += pace.y * v; this.keep() }
    if (this.drift) { this.idle += dt; goal.yaw += 0.06 * dt * Math.min(1, this.idle / 3); this.moved = true }
    turn.yaw += (goal.yaw - turn.yaw) * soft; turn.tilt += (goal.tilt - turn.tilt) * soft; turn.far += (goal.far - turn.far) * soft
    this.at.lerp(this.to, 1 - Math.exp(-dt * 9))
    V.setFromSphericalCoords(1, turn.tilt, turn.yaw)
    if (this.room) {
      // Walls bring the camera closer. Looking for them is slow, so it is done a few times a second.
      if (this.moved && this.count++ % 5 === 0) {
        this.ray.set(this.at, V); this.ray.near = 0; this.ray.far = turn.far + 0.6
        const hit = this.ray.intersectObjects(this.things(), false)[0]
        this.wall = hit ? Math.max(0.5, hit.distance - 0.3) : Infinity
        if (Math.abs(goal.yaw - turn.yaw) + Math.abs(goal.tilt - turn.tilt) + Math.abs(goal.far - turn.far) + this.at.distanceTo(this.to) < 0.01) this.moved = false
      }
      const want = Math.min(turn.far, this.wall)
      this.clear = this.clear === Infinity ? turn.far : this.clear + (want - this.clear) * (1 - Math.exp(-dt * (want < this.clear ? 14 : 3)))
      const [w, e, n, s] = this.roam.ground, wide = this.roam.wide ?? 0.6, p = camera.position
      p.copy(this.at).addScaledVector(V, Math.min(this.clear, turn.far))
      p.set(clamp(p.x, w - wide, e + wide), clamp(p.y, 0.15, this.roam.high), clamp(p.z, n - wide, s + wide))
    } else {
      const p = camera.position.copy(this.at).addScaledVector(V, turn.far)
      // The edge gives way softly. A film camera that stood outside of it is taken in without a jump.
      const [w, e, n, s] = this.roam.ground, top = this.roam.high + ABOVE, loose = Math.exp(-this.since * 1.6); this.since += dt
      p.set(edge(p.x, w - BEYOND, e + BEYOND, loose), Math.min(p.y, top + Math.max(0, p.y - top) * loose), edge(p.z, n - BEYOND, s + BEYOND, loose))
      p.y = Math.max(p.y, this.floor(p) + LOW)
      const y = this.ground(p)
      if (y !== null) this.lift += (Math.max(0, y + LOW - p.y) - this.lift) * (1 - Math.exp(-dt * 16))
      p.y += this.lift
      const under = this.ground(this.to); if (under !== null && this.to.y < under + 0.5) this.to.y += (under + 0.5 - this.to.y) * (1 - Math.exp(-dt * 12))
    }
    if (camera.position.distanceToSquared(this.at) > 0.01) camera.lookAt(this.at)
    const open = Math.min(Math.max(1, 1.5 / aspect), 1.5), fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * open))
    camera.fov += (fov - camera.fov) * soft
    if (Math.abs(turn.yaw) > 40) { const whole = euclideanModulo(turn.yaw, Math.PI * 2) - turn.yaw; turn.yaw += whole; goal.yaw += whole }
  }
}
