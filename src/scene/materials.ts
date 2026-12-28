import * as THREE from 'three'
import { file } from '../files'
import { isSmall } from './stage'

/** Distant things fade towards the sky behind them: cream on the light side, dusk on the dark side. */
export const HAZE = /* glsl */ `
vec3 haze(vec3 c, vec3 world, float amount){
  float far = (1. - exp(-max(0., distance(world, cameraPosition) - 46.) / 125.)) * amount;
  vec3 air = mix(vec3(.21, .07, .22), vec3(.98, .88, .82), smoothstep(-22., 22., world.z));
  return mix(c, air, far);
}`
const WORLD = /* glsl */ `
  vec4 wpos = vec4(transformed, 1.); vec3 wnor = objectNormal;
  #ifdef USE_INSTANCING
    wpos = instanceMatrix * wpos; wnor = mat3(instanceMatrix) * wnor;
  #endif
  vWorldAt = (modelMatrix * wpos).xyz; vWorldNormal = mat3(modelMatrix) * wnor;`

/** How far the light side's warmth and the dark side's violet reach over everything built: x is towards the dark. */
const SIDES = /* glsl */ `mix(vec3(.76, .70, 1.02), vec3(1.04, 1.01, .96), smoothstep(-17., 13., vWorldAt.z))`

/** Runs with the arena's own clock, so the magic in the rock breathes. */
export const pulse = { value: 0 }
/** Strength of the violet glow the storm throws on whatever faces it. Worked out here rather than as a second lamp, which would cost far more. */
export const dusk = { value: 0.8 }

type Carving = 'stone' | 'frieze' | 'gold' | 'rock'
const reliefs = new Map<Carving, THREE.Texture>()
const waiting: Promise<unknown>[] = []
/** A picture of a carved surface from public/textures: slope in red and green, tone in blue. */
function relief(kind: Carving) {
  let t = reliefs.get(kind)
  if (t) return t
  let done = () => {}
  waiting.push(new Promise<void>((r) => { done = r }))
  t = new THREE.TextureLoader().load(file(`textures/${kind}.webp`), done, undefined, () => { console.warn(`Could not load the ${kind} texture.`); done() })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = isSmall() ? 2 : 4
  reliefs.set(kind, t)
  return t
}
/** Settles once every texture asked for so far has arrived. */
export const carved = () => Promise.all(waiting)

interface Finish {
  /** How strongly distance fades it into the sky, 0 to 1. */
  haze?: number
  /** Which carving covers it, how deep it is cut, and how many times it repeats per square. */
  carving?: Carving; depth?: number; scale?: number
  /** Strength of the light inside the deepest cracks of rock. */
  glow?: number
}
const SCALE: Record<Carving, number> = { stone: 0.15625, frieze: 1, gold: 0.36, rock: 0.1 }

/** Adds the sky-coloured haze to a lit material, and optionally one of the carved surfaces. */
export function weather<T extends THREE.MeshStandardMaterial>(material: T, { haze = 0.75, carving, depth = 1, scale = carving ? SCALE[carving] : 1, glow = 0 }: Finish = {}): T {
  // Asked for now rather than on first draw, so loading can wait for it.
  const map = carving && relief(carving)
  material.onBeforeCompile = (s) => {
    s.uniforms.dusk = dusk
    if (map) { s.uniforms.carving = { value: map }; s.uniforms.pulse = pulse }
    s.vertexShader = `varying vec3 vWorldAt; varying vec3 vWorldNormal;${carving === 'frieze' ? ' varying vec2 vBand;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `${WORLD}${carving === 'frieze' ? ' vBand = uv;' : ''}\n#include <project_vertex>`)
    s.fragmentShader = `uniform float dusk; varying vec3 vWorldAt; varying vec3 vWorldNormal;${carving === 'frieze' ? ' varying vec2 vBand;' : ''}\n${map ? 'uniform sampler2D carving; uniform float pulse; vec3 cut; vec3 cutU, cutV; float split = 0.;' : ''}\n${HAZE}\n` + s.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.20, .10, .62) * dusk * max(0., dot(inverseTransformDirection(normal, viewMatrix), vec3(.40, .34, -.85)));`)
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\ngl_FragColor.rgb = haze(gl_FragColor.rgb, vWorldAt, ${haze.toFixed(2)});`)
    if (!map) return
    const k = depth.toFixed(2)
    // Laid flat against whichever way the face points.
    const lay = carving === 'frieze' ? 'vec2 at = vBand; cutU = normalize(cross(vec3(0., 1., 0.), vWorldNormal)); cutV = vec3(0., 1., 0.);' : `
        vec3 turned = abs(vWorldNormal); vec2 at;
        if (turned.y > max(turned.x, turned.z)) { at = vWorldAt.xz; cutU = vec3(1., 0., 0.); cutV = vec3(0., 0., 1.); }
        else if (turned.x > turned.z) { at = vWorldAt.zy; cutU = vec3(0., 0., 1.); cutV = vec3(0., 1., 0.); }
        else { at = vWorldAt.xy; cutU = vec3(1., 0., 0.); cutV = vec3(0., 1., 0.); }`
    const tone = {
      // A second, much wider reading of the same picture stains the wall in broad patches.
      stone: `float stain = texture2D(carving, at * ${(scale * 0.13).toFixed(4)} + .37).b;
        diffuseColor.rgb *= mix(vec3(1.), cut.b * 1.55 * mix(vec3(.86, .80, .80), vec3(1.08, 1.03, .93), smoothstep(.48, .74, stain)), ${k});`,
      frieze: `diffuseColor.rgb *= cut.b * mix(vec3(1.25, 1.1, 1.05), vec3(1.6), cut.b);`,
      gold: `diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.40, .23, .17), vec3(1.12, 1.10, 1.06), smoothstep(.48, .80, cut.b)), ${k});`,
      rock: `vec3 wide = texture2D(carving, at * ${(scale * 0.31).toFixed(4)} + .21).rgb;
        cut.rg = mix(cut.rg, wide.rg, .4);
        split = max(1. - smoothstep(.06, .27, cut.b), 1. - smoothstep(.03, .24, wide.b));
        diffuseColor.rgb *= mix(vec3(1.), max(cut.b, .25) * max(wide.b, .3) * 2.75 * vec3(1.), ${k}) * (1. - split * .6);`,
    }[carving!]
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${lay}
        cut = texture2D(carving, at${scale === 1 ? '' : ` * ${scale.toFixed(4)}`}).rgb;
        ${tone}
        ${carving === 'gold' ? '' : `diffuseColor.rgb *= ${SIDES};`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * (cutU * (cut.r - .5) + cutV * (cut.g - .5)) * ${(depth * 1.7).toFixed(2)});`)
      .replace('#include <roughnessmap_fragment>', carving === 'gold' ? '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (.72 - cut.b) * 1.1, .12, .8);' : '#include <roughnessmap_fragment>')
    if (glow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float beat = .72 + .28 * sin(pulse * 1.1 + vWorldAt.x * .23 + vWorldAt.y * .5 + vWorldAt.z * .17);
        totalEmissiveRadiance += mix(vec3(.50, .10, 1.), vec3(1., .50, .12), smoothstep(-6., 6., vWorldAt.z)) * split * beat * ${glow.toFixed(2)};`)
  }
  material.customProgramCacheKey = () => `weather${haze}/${carving}/${depth}/${scale}/${glow}`
  return material
}

/** Polished cream marble with soft veins. */
export function marble(base = '#f6ece0', vein = 'rgba(150,112,120,') {
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = base; g.fillRect(0, 0, 1024, 1024)
  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 46; i++) {
    let x = r() * 1024, y = r() * 1024, a = 0.6 + r() * 0.7
    const w = r() ** 3 * 9 + 0.8, alpha = 0.05 + r() * 0.16
    for (const [k, o] of [[4, 0.35], [1, 1]]) {
      g.beginPath(); g.moveTo(x, y); g.lineWidth = w * k; g.strokeStyle = vein + alpha * o + ')'
      let px = x, py = y, pa = a
      for (let j = 0; j < 30; j++) { pa += Math.sin(i * 3.1 + j * 1.7) * 0.32; px += Math.cos(pa) * 26; py += Math.sin(pa) * 26; g.lineTo(px, py) }
      g.stroke()
    }
    x += 1; y += 1; a += 1
  }
  // A few champagne threads run beside the grey veins.
  for (let i = 0; i < 9; i++) {
    let x = r() * 1024, y = r() * 1024, a = 0.5 + r() * 0.8
    g.beginPath(); g.moveTo(x, y); g.lineWidth = 0.8 + r() * 1.8; g.strokeStyle = `rgba(196,150,70,${0.25 + r() * 0.35})`
    for (let j = 0; j < 44; j++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y) }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** Cut gemstone: dark inside, bright along the edges and the tips, without the cost of real glass. */
export function crystal(color: string, lit: string) {
  const m = new THREE.MeshStandardMaterial({ color, emissive: lit, emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.15, envMapIntensity: 1.5, flatShading: true })
  m.onBeforeCompile = (s) => {
    s.uniforms.pulse = pulse
    s.fragmentShader = 'uniform float pulse;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance *= .35 + 2.1 * rim * rim + .25 * sin(pulse * 1.3 + vViewPosition.x * .1);
      diffuseColor.rgb *= .45 + .75 * rim;`)
  }
  m.customProgramCacheKey = () => 'crystal'
  return m
}
