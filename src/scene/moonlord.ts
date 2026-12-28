import * as THREE from 'three'
import { runes, skinned } from './giant'

/**
 * The lord of the moon, the giant bishop who stands beyond the board behind Black. He has a body of his
 * own (`characters/moon-lord.glb`), modelled in this stance and facing the board: his crystal staff in
 * one hand, the other lifted and open.
 */
const { smoothstep } = THREE.MathUtils

/** Skin, velvet, gold and hide under a cold moon, with everything below the belt lost in the bank of cloud. */
const body = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vUv;
uniform sampler2D map, bumps, make; uniform float fade, glow; uniform vec3 crystal;
vec3 heaven(vec3 d){ float up = d.y * .5 + .5; return mix(vec3(.10, .06, .17), mix(vec3(.50, .36, .74), vec3(.30, .30, .60), smoothstep(.50, .95, up)), smoothstep(.30, .56, up)); }
void main(){
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt);
  vec3 paint = texture2D(map, vUv).rgb, kind = texture2D(make, vUv).rgb; float rough = clamp(kind.g, .14, 1.), metal = kind.b;
  // The carved surface of the model, turned with the skin by how the picture lies on it.
  vec3 px = dFdx(vAt), py = dFdy(vAt), cut = texture2D(bumps, vUv).xyz * 2. - 1.; vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, u = a * ux.y + b * uy.y; float s = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-12));
  n = normalize(t * s * cut.x - u * s * cut.y + n * cut.z);
  vec3 lamp = normalize(vec3(.62, .60, .52)), moon = vec3(2.55, 2.30, 2.85), fill = normalize(vec3(-.75, .10, .55));
  vec3 to = crystal - vAt; float far = length(to); to /= far; vec3 spark = vec3(.30, .52, 1.) * glow * 620. / (150. + far * far);
  float view = max(dot(n, eye), 0.), fres = pow(1. - view, 5.);
  vec3 f0 = mix(vec3(.04), paint, metal), skin = paint * (1. - metal), sheen = f0 + (max(vec3(1. - rough), f0) - f0) * fres;
  float tight = mix(260., 5., sqrt(rough)), high = (tight + 8.) / 40.;
  // Light creeps a little way round what is soft.
  vec3 c = skin * (heaven(n) * .58 + moon * max(0., dot(n, lamp) + .12) * .62 + vec3(.55, .32, .85) * max(0., dot(n, fill)) * .30 + spark * max(0., dot(n, to) * .75 + .25));
  c += sheen * (heaven(reflect(-eye, n)) * mix(1.15, .45, rough) + moon * pow(max(0., dot(n, normalize(lamp + eye))), tight) * high * .40 + spark * pow(max(0., dot(n, normalize(to + eye))), tight) * high * .6);
  // The wheel of runes burns behind him and catches every edge.
  c += vec3(.50, .28, .95) * pow(1. - view, 3.5) * smoothstep(-.7, .5, n.y) * .30;
  c += paint * kind.r * (1.7 + glow * .7);
  float lost = smoothstep(-12., 15., vAt.y + sin(vAt.z * .21) * 3. + sin(vAt.z * .53 + 1.) * 1.5);
  c = mix(c, vec3(.030, .010, .055), (1. - lost) * .85 + .05);
  c = c * (1. + c * .12) / (1. + c * .42);
  gl_FragColor = vec4(pow(c, vec3(.4545)), lost * .98 * fade);
}`

/** How the loose parts ride the wind: how far and how fast. Each joint follows the one before it. */
const LOOSE: [name: string, joints: number, far: number, fast: number][] = [['hair', 3, 0.030, 0.8], ['copeL', 3, 0.040, 0.55], ['copeR', 3, 0.040, 0.6], ['sleeveL', 2, 0.050, 0.65], ['sleeveR', 2, 0.035, 0.6]]
/** Where his crystal hangs in the model, and how tall he was modelled from the ground to the point of his hat. */
const CRYSTAL = new THREE.Vector3(-0.82, 2.82, 0.62), TALL = 2.92

export function moonLord(scene: THREE.Object3D, { at, tall, towards, tint }: { at: [number, number, number]; tall: number; towards: [number, number]; tint: [number, number, number] }) {
  const root = new THREE.Group(), figure = new THREE.Group(), bones: Record<string, THREE.Object3D> = {}, skins: THREE.SkinnedMesh[] = [], size = tall / TALL
  root.position.set(...at)
  root.rotation.y = Math.atan2(towards[0] - at[0], towards[1] - at[2])
  figure.scale.setScalar(size); figure.add(scene); root.add(figure)
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.push(o); bones[o.name] = o })
  const uniforms = { map: { value: null as THREE.Texture | null }, bumps: { value: null as THREE.Texture | null }, make: { value: null as THREE.Texture | null }, fade: { value: 0 }, glow: { value: 0.5 }, crystal: { value: new THREE.Vector3() } }
  for (const skin of skins) {
    const own = skin.material as THREE.MeshStandardMaterial
    uniforms.map.value = own.map; uniforms.bumps.value = own.normalMap; uniforms.make.value = own.roughnessMap
    for (const t of [own.map, own.normalMap, own.roughnessMap]) if (t) t.anisotropy = 4
    skin.material = new THREE.ShaderMaterial({ uniforms, vertexShader: skinned, fragmentShader: body, transparent: true, toneMapped: false })
    skin.frustumCulled = false
  }
  const wheel = runes(1, 0, tint)
  wheel.position.set(0, tall * 0.76, -tall * 0.27); wheel.scale.setScalar(tall / 74)
  root.add(wheel)
  root.updateMatrixWorld(true)
  figure.localToWorld(uniforms.crystal.value.copy(CRYSTAL))
  const turn = (name: string, x: number, y = 0, z = 0) => bones[name]?.rotation.set(x, y, z)
  return {
    root, uniforms, sphere: new THREE.Sphere(new THREE.Vector3(at[0], at[1] + tall * 0.62, at[2]), tall * 0.95),
    pictures: [uniforms.map, uniforms.bumps, uniforms.make].flatMap((u) => (u.value ? [u.value] : [])),
    /** `raise` runs from 0, his open hand at rest, to 1, lifted to call the power down. */
    pose(t: number, raise: number) {
      const breath = Math.sin(t * 0.9), call = smoothstep(raise, 0, 1), beat = Math.sin(t * 0.7) + call * 0.6, late = Math.sin(t * 0.7 - 0.9) + call * 0.6
      turn('chest', breath * 0.010 - call * 0.015, Math.sin(t * 0.21) * 0.025, Math.sin(t * 0.17) * 0.008)
      turn('head', breath * 0.008 - call * 0.03, Math.sin(t * 0.23 + 1) * 0.10, Math.sin(t * 0.19) * 0.02)
      turn('armL', -call * 0.06, 0, (call - 0.5) * 0.20 + breath * 0.010); turn('foreL', -call * 0.08, call * 0.05, (call - 0.5) * 0.22); turn('handL', -call * 0.16 + 0.06, 0, (0.5 - call) * 0.22)
      // The staff stays upright while the arm that holds it breathes.
      const lift = breath * 0.012 + call * 0.02
      turn('armR', 0, 0, -lift); turn('foreR', 0, 0, -lift); turn('handR', 0, 0, lift * 2)
      for (const [side, s] of [['L', 1], ['R', -1]] as const) { turn(`wing${side}0`, 0.02, -s * beat * 0.085, s * beat * 0.035); turn(`wing${side}1`, 0, -s * late * 0.10, s * late * 0.045) }
      for (const [name, joints, much, fast] of LOOSE) for (let i = 0; i < joints; i++) {
        const w = t * fast - i * 1.05 + much * 90, k = much * (1 + i * 0.4)
        turn(`${name}${i}`, Math.sin(w) * k, 0, Math.sin(w * 0.8 + 1) * k * 0.7)
      }
      uniforms.glow.value = 0.45 + 0.40 * call + 0.06 * Math.sin(t * 2.3)
    },
  }
}
