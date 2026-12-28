import * as THREE from 'three'
import type { Color, PieceSymbol } from '../game/rules'
import { loadFile } from './gltf'
import type { Dread } from './dread'
import type { Part, PieceModel } from './models'
import type { Particles } from './particles'

/**
 * A piece comes alive: light climbs the porcelain, it melts into a living body,
 * the body makes the move, and it melts back into the piece. What every living
 * piece shares is here; how each one moves is in its own file. The bodies are
 * made by scripts/alive.mjs.
 */

/** Seconds from the start of the move: light, body stands, sets off, strikes, arrives, folds up, is porcelain, light gone. */
export interface Beats { change: number; open: number; go: number; hit: number; land: number; fold: number; set: number; end: number; /** When each foot comes down. */ steps: number[]; /** Each time the weapons of the two meet before the last blow. */ clashes?: number[]; /** When it vanishes and appears again, for one that teleports. */ blinks?: number[] }

/** How someone struck down is thrown: for how many seconds, how high and how far thrown, how far it tips over and turns. */
interface Fall { life: number; up: number; back: number; tip: number; spin: number; /** Lifted and held in the air instead of thrown. */ held?: boolean }
export const FALLS: Record<PieceSymbol, Fall> = {
  p: { life: 1.25, up: 0.34, back: 0.55, tip: -1.4, spin: 0.3 },
  n: { life: 1.3, up: 0.95, back: 1.25, tip: -2.4, spin: 0.7 },
  b: { life: 1.9, up: 1.05, back: 0.3, tip: -0.45, spin: 1.1, held: true },
  r: { life: 1.35, up: 1.8, back: 1.5, tip: -5.4, spin: 0.9 },
  q: { life: 2, up: 1.25, back: 0.15, tip: -0.3, spin: 5.4, held: true },
  k: { life: 1.35, up: 0.9, back: 1.05, tip: -1.7, spin: -0.5 },
}
/** Seconds in which the body turns into bright particles, and the share of the throw after which that begins. */
const FADE = 1.3, LOOSE = 0.7
/** Seconds from the last blow until nothing but light is left. */
export const gone = (by: PieceSymbol) => FALLS[by].life * LOOSE + FADE
/** Height of a body's middle, in squares. */
const MIDDLE = 0.62
/** What awaits a piece that is about to be taken. */
export interface Fate { by: PieceSymbol; /** Which way the blow drives it. */ way: THREE.Vector3; struck: number; clashes: number[]; faces: number }
/** A part played outside of any move. Moves the body, and says what its limbs do. */
export type Role = (t: number, body: THREE.Group) => { /** When its weapon strikes. */ blows: number[]; /** How far the weapon is raised. */ guard: number; /** How loosely the legs hang or stumble. */ loose: number; /** What fear does to a king. */ dread?: Dread }

const { clamp, smoothstep } = THREE.MathUtils
export const V = () => new THREE.Vector3()

/** Light of each court: gold for White, sapphire for Black. */
export const TINT = { w: new THREE.Color('#ffa636'), b: new THREE.Color('#4f7dff') }
export const MOTES = { w: ['#ffd76a', '#ffb13b', '#fff3c4'], b: ['#7fb0ff', '#b48bff', '#ffe3a0'] }

/** The living body of one piece. `along` runs from 0 at the head to 1 at the far end, in shader terms. */
export interface Form { skin: THREE.SkinnedMesh; clips: THREE.AnimationClip[]; paint: Record<Color, number[][]>; height: number; along: string; /** Ground covered by a left and a right step, and seconds into its attack until the blow. */ stride: number; strike: number }
export type Forms = Partial<Record<PieceSymbol, Form>>
const FORMS: [PieceSymbol, string, string][] = [
  ['n', 'steed', '1. - (position.z + 1.33) / 2.57'],
  ...(['p:pawn', 'r:rook', 'b:bishop', 'q:queen', 'k:king'].map((s) => [s[0], `alive-${s.slice(2)}`, '1. - position.y / 1.9']) as [PieceSymbol, string, string][]),
]
async function loadForm(file: string, along: string): Promise<Form> {
  const { scene, animations, parser } = await loadFile(`models/${file}.glb`)
  // The king has one more motion, for the end of a match.
  if (file === 'alive-king') await loadFile('models/despair.glb').then((d) => animations.push(...d.animations), (e) => console.warn('Could not load despair.glb.', e))
  let skin: THREE.SkinnedMesh | undefined
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skin = o })
  if (!skin) throw new Error(`${file}.glb holds no body`)
  skin.geometry.computeBoundingBox()
  let clips = { walk: { seconds: 1, speed: 1 }, attack: { strike: 0.9 } }
  scene.traverse((o) => { clips = o.userData.clips ?? clips })
  return { skin, clips: animations, paint: parser.json.extras.paint, height: skin.geometry.boundingBox!.max.y, along, stride: clips.walk.seconds * clips.walk.speed, strike: clips.attack.strike }
}
/**
 * Hands over each body as it arrives, and resolves once each has been asked for. One that fails is
 * asked for again without holding up the game; until it comes, its piece moves as porcelain.
 */
export function loadForms(on: (type: PieceSymbol, form: Form) => void) {
  const ask = (type: PieceSymbol, file: string, along: string, tries: number): Promise<void> => loadForm(file, along).then((f) => on(type, f), (e) => {
    console.warn(`Could not load ${file}.glb.`, e)
    if (tries) setTimeout(() => void ask(type, file, along, tries - 1), 4000)
  })
  return Promise.all(FORMS.map(([type, file, along]) => ask(type, file, along, 8)))
}

// ---------------------------------------------------------------- look

const NOISE = /* glsl */ `
float grain(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  #define H(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5453)
  return mix(mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
             mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z); }`

/** Moves each point from its place on the piece to its place on the living body: head first. */
const MELT = /* glsl */ `
attribute vec3 _fold; attribute vec3 _foldn; uniform float unfold, size, away;
float grown(){
  float late = .55 * (1. - smoothstep(.1, 1.9, position.y)) + .25 * (1. - smoothstep(-1.2, .4, position.z));
  float k = clamp(unfold * 1.8 - late, 0., 1.);
  return k * k * (3. - 2. * k);
}
vec3 melted(vec3 body, vec3 n, float k){
  float mid = 4. * k * (1. - k);
  vec3 p = mix(_fold / 16000., body * size, k) + n * mid * .045;
  float a = mid * .5 * (1. - p.y); // a slow swirl, like glass being drawn
  p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
  p *= vec3(1. - .6 * away, 1. + .55 * away * away, 1. - .6 * away); // drawn up into a thread of light as it vanishes
  return p;
}`

interface Glow { climb: { value: number }; heat: { value: number }; tint: { value: THREE.Color }; melt: { value: number }; unfold: { value: number }; dress: { value: number }; size: { value: number }; away: { value: number } }

function enchant<M extends THREE.Material>(source: M, glow: Glow, form?: Form, paints?: number[][]): M {
  const m = source.clone() as M, n = paints?.length ?? 0
  const paint = paints?.map(([r, g, b]) => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return new THREE.Vector3(c.r, c.g, c.b) })
  const finish = paints?.map(([, , , metal, rough]) => new THREE.Vector2(metal / 255, rough / 255))
  m.customProgramCacheKey = () => (form ? `alive${n}${form.along}` : 'waking')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, glow, form && { paint: { value: paint }, finish: { value: finish } })
    const put = (at: string, code: string, where: 'vertexShader' | 'fragmentShader') => { s[where] = s[where].replace(`#include <${at}>`, `#include <${at}>\n${code}`) }
    s.vertexShader = `varying vec3 vHere; ${form ? `${MELT} uniform vec3 paint[${n}]; uniform vec2 finish[${n}]; attribute vec2 uv; varying vec3 vPaint; varying vec2 vFinish; varying float vAlong;`.replace('attribute vec2 uv; ', '') : ''}\n${s.vertexShader}`
    if (form) {
      put('skinbase_vertex', 'float grow = grown();', 'vertexShader')
      put('skinnormal_vertex', 'objectNormal = normalize(mix(_foldn, objectNormal, grow));', 'vertexShader')
      put('skinning_vertex', `transformed = melted(transformed, objectNormal, grow); vHere = transformed;
        int slot = int(uv.x * ${n}.); vPaint = paint[slot]; vFinish = finish[slot]; vAlong = ${form.along};`, 'vertexShader')
    } else put('begin_vertex', 'vHere = transformed;', 'vertexShader')
    s.fragmentShader = `varying vec3 vHere; uniform float climb, heat, melt, unfold, dress; uniform vec3 tint; float edge = 0.; ${NOISE}
      ${form ? 'uniform float away; varying vec3 vPaint; varying vec2 vFinish; varying float vAlong; float worn;' : ''}\n${s.fragmentShader}`
    if (form) {
      put('clipping_planes_fragment', 'float lost = away * 1.5 - .4 * vHere.y / 1.9 - grain(vHere * 13.); if (away > 0. && lost > 0.) discard;', 'fragmentShader')
      // Light draws on the real colours, starting at the head.
      put('color_fragment', `float front = dress * 1.3 - .15 + (grain(vHere * 9.) - .5) * .12; worn = smoothstep(vAlong, vAlong + .05, front);
        edge = max(smoothstep(.16, 0., abs(vAlong - front)) * step(.001, dress) * step(dress, .999), away > 0. ? smoothstep(-.4, 0., lost) * 1.6 : 0.);
        diffuseColor.rgb = mix(diffuse, diffuseColor.rgb / max(diffuse, vec3(.001)) * vPaint, worn);`, 'fragmentShader')
      put('roughnessmap_fragment', 'roughnessFactor = mix(roughness, vFinish.y, worn);', 'fragmentShader')
      put('metalnessmap_fragment', 'metalnessFactor = mix(0., vFinish.x, worn);', 'fragmentShader')
    } else {
      // The porcelain goes from the head down, and its foot last.
      put('clipping_planes_fragment', `float gone = melt * 1.7 - .6 * (1. - vHere.y / 1.25) - grain(vHere * 11.); if (melt > 0. && gone > 0.) discard;
        edge = melt > 0. ? smoothstep(-.22, 0., gone) : 0.;`, 'fragmentShader')
    }
    put('emissivemap_fragment', `float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2);
      float band = smoothstep(.34, 0., abs(vHere.y - climb * 1.75 + .2)), under = smoothstep(climb * 1.75, climb * 1.75 - .5, vHere.y);
      vec3 pale = mix(tint, vec3(1.), .35);
      totalEmissiveRadiance += tint * heat * under * (rim * 1.9 + .05) + pale * band * heat * step(climb, .999) * (.18 + rim * 1.5) + pale * edge * .9;`, 'fragmentShader')
  }
  return m
}

/** A soft halo: the shape again, slightly larger and brightest close to its outline. */
const halo = (glow: Glow, form: boolean) => new THREE.ShaderMaterial({
  uniforms: glow as unknown as Record<string, THREE.IUniform>, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    ${form ? MELT : ''} varying vec3 vN; varying vec3 vEye; varying float vY;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      ${form ? 'float grow = grown(); objectNormal = normalize(mix(_foldn, objectNormal, grow)); transformed = melted(transformed, objectNormal, grow);' : ''}
      vY = transformed.y; transformed += objectNormal * .06;
      vec4 at = modelViewMatrix * vec4(transformed, 1.); vEye = -at.xyz; vN = normalMatrix * objectNormal; gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: `uniform float climb, heat, melt${form ? ', away' : ''}; uniform vec3 tint; varying vec3 vN; varying vec3 vEye; varying float vY;
    void main(){ float a = clamp(-dot(normalize(vN), normalize(vEye)), 0., 1.); a = pow(a, 1.6) * heat * smoothstep(climb * 1.75, climb * 1.75 - .4, vY) * ${form ? '(1. + away) * step(away, .97)' : '(1. - melt)'};
      if (a < .004) discard; gl_FragColor = vec4(tint * a * .85, 1.); }`,
})

/** The pool of light on the square, and the rings that run out across the board. */
const floor = (tint: THREE.Color) => new THREE.ShaderMaterial({
  uniforms: { tint: { value: tint }, glow: { value: 0 }, rings: { value: new THREE.Vector4(-1, -1, -1, -1) }, time: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 tint; uniform float glow, time; uniform vec4 rings; varying vec2 v;
    void main(){
      float r = length(v), a = atan(v.y, v.x), l = glow * (.42 * exp(-r * r * 4.5) + .35 * smoothstep(.07, 0., abs(r - .43)));
      for (int i = 0; i < 4; i++) { float t = rings[i]; if (t < 0. || t > 1.) continue;
        float at = .4 + 1.45 * (1. - pow(1. - t, 2.2)), d = abs(r - at);
        l += (smoothstep(.035, 0., d) * (.55 + .9 * pow(.5 + .5 * sin(a * 3. + float(i) * 2. + time * 2.), 6.)) + .22 * smoothstep(.16, 0., d)) * pow(1. - t, 1.4); }
      l *= smoothstep(2., 1.7, r);
      if (l < .004) discard; gl_FragColor = vec4(tint * l, 1.); }`,
})

const rays = (tint: THREE.Color) => new THREE.ShaderMaterial({
  uniforms: { tint: { value: tint }, power: { value: 0 }, time: { value: 0 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 tint; uniform float power, time; varying vec2 v;
    void main(){ float a = v.x * 6.2832, s = pow(.5 + .5 * sin(a * 7. + time * 1.3), 4.) * (.5 + .5 * sin(a * 3. - time * .9));
      gl_FragColor = vec4(tint * power * (.12 + s) * pow(1. - v.y, 1.8) * .55, 1.); }`,
})

// ---------------------------------------------------------------- the move

export abstract class Living {
  readonly group = new THREE.Group()
  /** The id of the piece it stands in for. */
  rider: string | null = null
  beats!: Beats
  protected body = new THREE.Group()
  /** The point of the floor it is over. */
  protected heart = V()
  protected skeleton: THREE.Skeleton
  /** Light around the body while it moves. */
  protected aura = 0.22
  /** How much larger the body is on the board than in its file. */
  protected size: number
  protected from = V()
  protected to = V()
  protected home = 0
  protected fx: Particles
  protected color: Color
  /** A body that turns head over heels says itself where it is over the floor. */
  protected rolls = false
  private piece = new THREE.Group()
  protected skin: THREE.SkinnedMesh
  /** The halo around the body. */
  protected shell: THREE.SkinnedMesh
  private glow: Glow
  private ground: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private beams: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private foe: THREE.Vector3 | null = null
  /** Points to pass on the way. */
  protected via: THREE.Vector3[] = []
  private clock = 0
  private owed = 0

  constructor(form: Form, piece: PieceModel, color: Color, fx: Particles, tall: number) {
    this.fx = fx; this.color = color; this.size = tall / form.height
    const tint = TINT[color], { skin } = form
    const glow: Glow = this.glow = { climb: { value: 0 }, heat: { value: 0 }, tint: { value: tint }, melt: { value: 0 }, unfold: { value: 0 }, dress: { value: 0 }, size: { value: this.size }, away: { value: 0 } }
    const main = piece.parts.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a))
    const show = (p: Part) => { const m = new THREE.Mesh(p.geometry, enchant(p[color], glow)); m.castShadow = p === main; m.receiveShadow = true; return m }
    this.piece.add(...piece.parts.map(show), new THREE.Mesh(main.geometry, halo(glow, false)))

    // The body starts in the very glaze of the piece it comes from.
    const glaze = main[color] as THREE.MeshPhysicalMaterial, coat = glaze.clone()
    coat.map = coat.normalMap = null; coat.vertexColors = true
    const bones = new Map<THREE.Object3D, THREE.Object3D>()
    const top = skin.skeleton.bones.find((b) => !(b.parent instanceof THREE.Bone))!, copy = top.clone(true)
    const pair = (a: THREE.Object3D, b: THREE.Object3D) => { bones.set(a, b); a.children.forEach((c, i) => pair(c, b.children[i])) }
    pair(top, copy)
    this.skeleton = new THREE.Skeleton(skin.skeleton.bones.map((b) => bones.get(b) as THREE.Bone), skin.skeleton.boneInverses)
    this.skin = new THREE.SkinnedMesh(skin.geometry, enchant(coat, glow, form, form.paint[color]))
    this.skin.add(copy)
    this.skin.bind(this.skeleton, new THREE.Matrix4())
    const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    shade.customProgramCacheKey = () => 'alive-shade'
    shade.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, glow)
      s.vertexShader = `${MELT}\n${s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed = melted(transformed, vec3(0.), grown());')}`
    }
    this.skin.customDepthMaterial = shade
    this.skin.castShadow = this.skin.receiveShadow = true
    const shell = this.shell = new THREE.SkinnedMesh(skin.geometry, halo(glow, true))
    shell.bind(this.skeleton, new THREE.Matrix4())
    this.skin.frustumCulled = shell.frustumCulled = false
    this.skin.add(shell)

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), floor(tint))
    this.ground.position.y = 0.014
    this.beams = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.4, 2.3, 40, 1, true).translate(0, 1.15, 0), rays(tint))
    this.ground.renderOrder = 1; this.beams.renderOrder = 2
    this.body.add(this.piece, this.skin)
    this.group.add(this.body, this.ground, this.beams)
    this.group.visible = false
  }

  /** Works out the beats of a move from `from` to `to`, striking a piece that stands at `foe`. */
  protected abstract plan(foe: THREE.Vector3 | null): Beats
  /** Called as a move begins. */
  protected wake() {}
  /** Puts the body where it is `t` seconds into the move. */
  protected abstract act(t: number, delta: number): void
  /** How far it has dissolved into light on its way somewhere else, from 0 to 1. */
  protected away(_t: number) { return 0 }
  /** Particles of this body's own, called sixty times a second. */
  protected shed(_t: number) {}

  private show(id: string, at: THREE.Vector3, home: number) {
    if (this.rider !== id) { this.clock = 0; this.owed = 0 }
    this.rider = id
    this.from.copy(at); this.home = home
    this.heart.copy(at); this.body.position.copy(at); this.body.rotation.set(0, home, 0)
    this.group.visible = true
  }
  hide() { this.group.visible = false; this.rider = null; this.fate = null; this.part = null; this.unmask() }
  /** Takes off whatever it wears for one part only. */
  protected unmask() {}

  /** While the player holds the piece, it stays on its square and fills with light. */
  hold(id: string, at: THREE.Vector3, home: number, delta: number) {
    if (this.rider !== id) { this.show(id, at, home); this.to.copy(at); this.foe = null; this.via = []; this.beats = this.plan(null) }
    this.clock = Math.min(this.beats.change - 0.04, this.clock + delta)
    this.dress(this.clock, delta)
  }

  /** Begins the move, and says how many seconds of it have already been played by holding the piece. */
  begin(id: string, from: THREE.Vector3, to: THREE.Vector3, home: number, foe: THREE.Vector3 | null, via: THREE.Vector3[] = []) {
    const lead = this.rider === id ? this.clock : 0
    this.show(id, from, home)
    this.fate = this.part = null
    this.to.copy(to); this.foe = foe; this.via = via
    this.beats = this.plan(foe)
    this.wake()
    return lead
  }

  /** It wakes because someone comes for it, turns to face them, and is struck down. */
  protected fate: Fate | null = null
  face(id: string, at: THREE.Vector3, home: number, fate: Fate) {
    this.show(id, at, home)
    this.to.copy(at); this.foe = null; this.via = []
    this.beats = { change: 0.8, open: 1.5, go: 1.8, hit: 1e4, land: 1e4, fold: 1e4, set: 1e4 + 1, end: 1e4 + 2, steps: [] }
    this.wake()
    this.fate = fate; this.part = null
  }
  /** It wakes to play a part, from its own square and in its own time. */
  protected part: Role | null = null
  perform(id: string, at: THREE.Vector3, home: number, beats: Beats, part: Role, lost?: [from: number, until: number]) {
    this.show(id, at, home)
    this.to.copy(at); this.foe = null; this.via = []
    this.beats = beats; this.lost = lost
    this.wake()
    this.fate = null; this.part = part
  }
  /** From when until when it goes up in light, if it does. */
  private lost?: [from: number, until: number]
  /** Where the body is while it faces its attacker and falls. Says how far it has fallen, from 0 to 1. */
  protected fall(t: number) {
    const { by, way, struck, clashes, faces } = this.fate!, f = FALLS[by], { body, from, home } = this, k = clamp((t - struck) / f.life, 0, 1)
    const turned = home + Math.atan2(Math.sin(faces - home), Math.cos(faces - home)) * smoothstep(t, this.beats.change, this.beats.open + 0.1)
    // It starts back trembling as it sees them come, finds its courage, and leans into its own blows.
    const { open } = this.beats, fear = smoothstep(t, open - 0.15, open + 0.1) * (1 - smoothstep(t, open + 0.3, open + 0.7)), start = 0.14 * fear
    const lunge = clashes.reduce((sum, c) => sum + 0.2 * Math.exp(-(((t - c + 0.04) / 0.13) ** 2)) - 0.09 * Math.exp(-(((t - c - 0.17) / 0.12) ** 2)), 0)
    const thrown = 1 - (1 - k) ** 2, high = f.held ? f.up * (1 - (1 - k) ** 3) : 4 * f.up * k * (1 - k), tip = f.tip * (f.held ? smoothstep(k, 0, 0.5) : smoothstep(k, 0, 0.85))
    // It turns over around its own middle, which sinks as it comes to lie down.
    const yaw = turned + f.spin * thrown, lying = Math.min(1, Math.abs(Math.sin(tip))) * (f.held ? 0 : 0.4), middle = MIDDLE - lying * (1 - Math.min(1, high)), far = f.back * thrown + start - lunge
    // Turning to light it weighs nothing any more, and drifts up.
    const rise = 0.7 * this.fading(t) ** 1.5
    body.rotation.set(tip - 0.1 * fear, yaw + Math.sin(t * 43) * 0.035 * fear, 0, 'YXZ')
    body.position.set(from.x + way.x * far - Math.sin(yaw) * Math.sin(tip) * MIDDLE, high + rise + middle - Math.cos(tip) * MIDDLE, from.z + way.z * far - Math.cos(yaw) * Math.sin(tip) * MIDDLE)
    this.heart.set(from.x + way.x * far, 0, from.z + way.z * far)
    return k
  }
  /** Those who fall go up in light. */
  private fading(t: number) {
    const f = this.fate
    if (!f) return this.lost ? smoothstep(t, ...this.lost) : 0
    return smoothstep(t, f.struck + FALLS[f.by].life * LOOSE, f.struck + gone(f.by))
  }
  /** Its power gathers before the last blow, from 0 to 1. */
  protected surge(t: number) {
    const all = this.fate?.clashes ?? this.beats.clashes, hit = this.fate?.struck ?? this.beats.hit
    if (!all?.length) return 0
    return Math.max(smoothstep(t, all.at(-1)! - 0.1, hit - 0.15) * (1 - smoothstep(t, hit, hit + 0.4)), ...all.map((c) => 0.7 * Math.exp(-(((t - c) / 0.14) ** 2))))
  }

  /** The beats a move would have, without making it. */
  rehearse(from: THREE.Vector3, to: THREE.Vector3, home: number, foe: THREE.Vector3 | null, _via?: THREE.Vector3[]) {
    const was = [this.from.clone(), this.to.clone()], { home: h, foe: f, via } = this
    this.via = []
    this.from.copy(from); this.to.copy(to); this.home = home
    const beats = this.plan(foe)
    this.from.copy(was[0]); this.to.copy(was[1]); this.home = h; this.via = via
    this.plan(f) // it may be in the middle of that one
    return beats
  }

  /** Everything at `t` seconds into the move. */
  pose(t: number) {
    const delta = Math.max(0, t - this.clock)
    this.clock = t
    this.act(t, delta)
    if (this.part) this.heart.set(this.body.position.x, 0, this.body.position.z)
    else if (!this.rolls && !this.fate) this.heart.copy(this.body.position)
    this.dress(t, delta)
  }

  /** Light, melting and particles for a moment of the move. */
  private dress(t: number, delta: number) {
    const { glow: g, fx, body, beats: k } = this, out = k.open - k.change, back = k.set - k.fold
    const waking = smoothstep(t, 0, k.change * 0.6), cooling = 1 - smoothstep(t, k.set, k.end)
    // Bright while it changes, a faint edge of light while it moves.
    const change = smoothstep(t, k.change * 0.5, k.change + 0.18 * out) * (1 - smoothstep(t, k.change + 0.64 * out, k.open + 0.55 * out)), home = smoothstep(t, k.fold - 0.25 * back, k.fold + 0.33 * back) * cooling
    g.heat.value = Math.max(waking * 0.6 * (1 - smoothstep(t, k.change + 0.73 * out, Math.max(k.go, k.open + 0.2))), change * 0.85, home * 0.85, this.aura * smoothstep(t, k.change, k.open) * cooling, 0.62 * this.surge(t))
    g.climb.value = Math.min(1, t / (k.change + 0.05))
    g.unfold.value = smoothstep(t, k.change, k.open + 0.05) * (1 - smoothstep(t, k.fold, k.set - 0.08 * back))
    g.melt.value = smoothstep(t, k.change + 0.07 * out, k.change + 0.69 * out) * (1 - smoothstep(t, k.set - 0.6 * back, k.set - 0.07 * back))
    g.dress.value = clamp((t - k.change - 0.58 * out) / out, 0, 1) * (1 - clamp((t - k.fold + 0.23 * back) / (0.6 * back), 0, 1))
    const passing = !!this.fate || !!(this.part && this.lost), lost = g.away.value = passing ? this.fading(t) : this.away(t)
    this.skin.visible = t > k.change && t < k.set && lost < 0.99
    this.skin.castShadow = lost < 0.6
    this.piece.visible = g.melt.value < 1
    for (const m of this.piece.children) if (m.userData.shade ??= m.castShadow) m.castShadow = g.melt.value < 0.5

    const near = this.ground.material.uniforms, { y } = body.position, { x, z } = this.heart, c = MOTES[this.color]
    this.ground.position.x = x; this.ground.position.z = z
    near.time.value = t
    near.glow.value = Math.max(waking * (1 - smoothstep(t, k.go - 0.1, k.go + 0.1)), smoothstep(t, k.land - 0.12, k.land + 0.05) * cooling) * (0.45 + 0.55 * g.heat.value) * clamp(1 - y, 0, 1) + 1.4 * Math.min(1, lost * 2) * (1 - lost * 0.5)
    const ring = (start: number, length = 1.1) => (t < start || t > start + length ? -1 : (t - start) / length)
    near.rings.value.set(t < k.go ? ring(k.change * 0.68) : ring(k.blinks?.findLast((b) => b <= t) ?? Infinity, 0.7), ring(k.change + 0.25 * out), ring(k.land, 0.7), ring(k.set - 0.12))
    this.beams.position.set(x, 0, z)
    this.beams.material.uniforms.time.value = t
    const power = this.beams.material.uniforms.power.value = Math.max(smoothstep(t, k.change * 0.6, k.change + 0.18 * out) * (1 - smoothstep(t, k.change + 0.36 * out, k.open)), smoothstep(t, k.fold + 0.17 * back, k.set - 0.25 * back) * (1 - smoothstep(t, k.set - 0.05, k.end - 0.1)), Math.sin(lost * Math.PI) * 1.3)
    this.beams.visible = power > 0.01

    this.owed += Math.min(delta, 0.1)
    for (; this.owed > 1 / 60; this.owed -= 1 / 60) {
      if (passing && lost > 0.02 && lost < 0.98) fx.ascend(x, body.position.y, z, c)
      if (t < k.change + 0.8 * out) fx.rise(x, z, c, t < k.change * 0.6 ? 2 : 5)
      if (t > k.change && t < k.open) fx.unfurl(x, z, c, 3)
      if (t > k.fold - 0.1 && t < k.set - 0.25 * back) fx.gather(x, z, c, 6)
      if (!this.fate && !this.part) this.shed(t)
    }
  }
}
