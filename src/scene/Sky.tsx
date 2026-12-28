import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { calm } from '../settings'
import { useStore } from '../store'
import { isSmall, live } from './stage'

/** Which way the sun and the eclipsed moon stand, low enough to show over the open ends of the arena. */
export const SUN = new THREE.Vector3(-0.38, -0.19, 1).normalize()
export const MOON = new THREE.Vector3(0.21, -0.12, -1).normalize()

/** Shared by everything that shows how the battle of the skies is going. */
export const heavens = {
  /** From -1 (dark winning) to 1 (light winning). */
  push: 0,
  /** Brightness of the current lightning, 0 to 1. */
  bolt: 0,
  /** Which way the newest lightning stands from the arena. */
  struck: new THREE.Vector3(0, 0.3, -1).normalize(),
  /** The blow between the two colossal figures: 1 as their blades meet, fading to 0. */
  clash: 0,
  /** How much of the battle shows: 0 while playing quietly, 1 when zoomed out or turning the view. */
  battle: 0,
  /** Asks the two giants to strike at once. */
  blow: false,
}

export const NOISE = /* glsl */ `
float hash(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
const mat3 TURN = mat3(.00, .80, .60, -.80, .36, -.48, -.60, -.48, .64);
/** Rounded heaps with creases between them, the way fair weather cloud piles up. */
float heaps(vec3 p){ float a = .56, s = 0.; for (int i = 0; i < 5; i++) { p = TURN * p; s += a * abs(2. * noise(p) - 1.); p = p * 2.03 + 9.3; a *= .46; } return s; }
`
export const paint = /* glsl */ `
varying vec3 vDir;
uniform float dark, contrast;
uniform vec3 lamp;
${NOISE}
vec3 stars(vec3 d, float size, float rare, vec3 tint){
  vec3 g = d * size, id = floor(g);
  return step(rare, hash(id + size)) * tint * smoothstep(.17, 0., length(fract(g) - .5));
}
/** One bank of cloud: x is how thick it is here, y how much light reaches it. */
vec2 bank(vec3 d, float size, float cover, float seed){
  vec3 p = d * size * vec3(1., 1.45, 1.) + seed;
  p += .45 * (vec3(noise(p * .9), noise(p * .9 + 4.), noise(p * .9 + 8.)) - .5);
  vec3 to = lamp + vec3(0., .55, 0.);
  // Large soft shapes decide where cloud lies; the heaps only carve its surface.
  vec3 w = TURN * p, v = TURN * (p + to * .42);
  float wide = noise(w * .62 + 3.) * .8 + noise(TURN * w * 1.35) * .4, over = noise(v * .62 + 3.) * .8 + noise(TURN * v * 1.35) * .4;
  float here = heaps(p * 1.5), near = heaps(p * 1.5 + to * .085), far = heaps(p * 1.5 + to * .22);
  return vec2(wide + (here - .3) * .75 - cover, clamp(.45 + (here - near) * 1.25 + (here - far) * .8 + (wide - over) * .85, 0., 1.));
}
void main(){
  vec3 d = normalize(vDir), q = d * 2.1;
  vec3 warp = vec3(fbm(q), fbm(q + 5.2), fbm(q + 9.7)), c;
  float toLamp = max(0., dot(d, lamp));
  if (contrast > 1.) {
    // Reflections only: broad cream and gold, deep enough for porcelain and metal to keep their shape.
    float a = fbm(q * 1.2 + warp * 2.4), b = fbm(q * 2.2 - warp * 1.8 + 3.);
    c = mix(vec3(1., .925, .80), vec3(1., .80, .52), smoothstep(.36, .64, a) * .8);
    c = mix(c, vec3(.97, .62, .60), smoothstep(.48, .72, b) * .6);
    c = mix(c, vec3(.72, .62, .90), smoothstep(.52, .74, warp.x * .55 + a * .5) * .55);
    c = pow(c, vec3(contrast)); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, .4);
    gl_FragColor = vec4(c, 1.); return;
  }
  // The higher you look, the more open sky there is.
  float open = smoothstep(-.35, .75, d.y);
  vec2 back = bank(d, 2.2, mix(.52, .86, open), 0.), front = bank(d, 3.1, mix(.50, 1.02, smoothstep(-.45, .34, d.y)), 21.);
  float mb = smoothstep(.0, .24, back.x), mf = smoothstep(.0, .17, front.x);
  float edgeB = smoothstep(.34, .06, back.x) * mb, edgeF = smoothstep(.26, .05, front.x) * mf;
  if (dark < .5) {
    // Lilac blue above, rose and cream towards the sun.
    c = mix(vec3(.93, .80, .80), vec3(.60, .64, .87), smoothstep(-.1, .8, d.y + (warp.x - .5) * .5));
    c = mix(c, vec3(.95, .70, .78), smoothstep(.48, .66, warp.y) * .45);
    c = mix(c, vec3(1., .90, .72), pow(toLamp, 3.) * .75);
    c = mix(c, vec3(.78, .60, .84), exp(-pow(dot(d, normalize(vec3(-.45, .74, .28))) - .34 + (warp.z - .5) * .8, 2.) * 14.) * smoothstep(.36, .7, fbm(d * 4.7 + warp * 2.)) * .42);
    c += stars(d, 60., .972, vec3(.4)) * (1. - pow(toLamp, 2.));
    vec3 shade = mix(vec3(.73, .62, .78), vec3(.88, .68, .68), pow(toLamp, 2.)), glow = mix(vec3(1., .89, .84), vec3(1., .95, .84), warp.z);
    c = mix(c, mix(shade * 1.06, glow, smoothstep(.22, .72, back.y)) + vec3(.12, .08, .02) * edgeB, mb * .85);
    c = mix(c, mix(shade * .96, glow * 1.02, smoothstep(.25, .75, front.y)) + vec3(.16, .10, .02) * edgeF * (.4 + toLamp), mf * .95);
  } else {
    // A violet night, with rose glowing through the storm: the quiet complement of the gold across from it.
    float a = fbm(q * 1.2 + warp * 2.4), ember = smoothstep(.46, .66, warp.y);
    c = mix(vec3(.050, .026, .105), vec3(.17, .065, .27), smoothstep(.38, .62, a));
    c = mix(c, vec3(.20, .08, .28), smoothstep(.52, .70, warp.x * .5 + a * .5) * .6);
    // Lit gas and lanes of dust, along one crooked band that crosses only part of the sky.
    vec3 pole = normalize(vec3(.52, .70, -.22)); float lane = dot(d, pole) - .16 + (warp.y - .5) * .75, band = exp(-lane * lane * 16.) * smoothstep(-.75, .35, d.x + warp.z * .5), knot = fbm(d * 5.3 + warp * 3.);
    c += mix(vec3(.46, .10, .40), vec3(.10, .30, .46), smoothstep(.35, .62, warp.x)) * band * smoothstep(.34, .72, knot) * .85;
    c += vec3(.62, .30, .20) * exp(-pow(length(d - normalize(vec3(-.55, .52, -.62))) * 3.4, 2.)) * smoothstep(.38, .74, fbm(d * 7. - warp * 2.)) * .7;
    c *= 1. - .55 * smoothstep(.50, .66, fbm(d * 6.1 + 40.)) * band;
    c += stars(d, 140., .965 - .05 * band, vec3(.75, .68, .85)) * (.25 + band);
    c += (stars(d, 80., .95, vec3(.75, .7, .9)) + stars(d, 36., .972, vec3(1., .85, .9))) * (1. - smoothstep(.45, .6, a) * .7);
    vec3 shade = vec3(.055, .024, .092), glow = mix(vec3(.30, .19, .50), vec3(.52, .24, .46), ember);
    c = mix(c, mix(shade, glow * .78, smoothstep(.36, .92, back.y)) + glow * .16 * edgeB, mb * .88);
    c = mix(c, mix(shade * .8, glow, smoothstep(.40, .95, front.y)) + glow * .24 * edgeF, mf * .92);
    c += vec3(.42, .20, .30) * pow(toLamp, 6.) * .35;
  }
  // The ragged border between the two skies travels in the alpha channel.
  gl_FragColor = vec4(c, clamp(fbm(q * 1.6 + warp) , 0., 1.));
}`

const view = /* glsl */ `
varying vec3 vDir;
uniform samplerCube light, night;
uniform vec3 sun, moon, struck;
uniform float push, bolt, time;
vec3 turn(vec3 d, float a){ float c = cos(a), s = sin(a); return vec3(c * d.x + s * d.z, d.y, c * d.z - s * d.x); }
void main(){
  vec3 d = normalize(vDir);
  vec4 l = textureCube(light, turn(d, time * .004)), n = textureCube(night, turn(d, -time * .006));
  float ragged = (l.a - .5) * .75 + (n.a - .5) * .5;
  // The border leans and wanders; neither side holds exactly half.
  float e = d.z + ragged + push * .42 + .13 * d.x + .10 * sin(d.x * 4.1 + d.y * 2.3 + 1.) - .10 * d.y;
  float m = smoothstep(-.16, .16, e);

  float s = acos(clamp(dot(d, sun), -1., 1.));
  vec3 day = l.rgb;
  float rays = .5 + .5 * sin(atan(d.y - sun.y, d.x - sun.x) * 18. + time * .12);
  day = mix(day, vec3(1., .90, .62), exp(-s * 4.2) * (.75 + .25 * rays));
  day = mix(day, vec3(1., .84, .40), smoothstep(.150, .140, s));
  day = mix(day, vec3(1., .985, .86), smoothstep(.126, .02, s));

  float o = acos(clamp(dot(d, moon), -1., 1.));
  // Lightning lights the clouds around it, never the whole sky at once.
  float lit = bolt * exp(-acos(clamp(dot(d, struck), -1., 1.)) * 2.4);
  vec3 dusk = n.rgb * (1. + lit * 1.9) + vec3(.20, .13, .34) * lit * n.a;
  dusk += vec3(.80, .34, .30) * exp(-max(o - .1, 0.) * 7.) * .55;
  float disc = smoothstep(.118, .112, o);
  // The shadow has almost covered the moon, leaving a burning rim.
  float shade = length(d - normalize(moon + vec3(.012, .009, 0.)));
  vec3 face = mix(vec3(.10, .02, .05), vec3(1., .42, .20), smoothstep(.092, .122, shade));
  dusk = mix(dusk, face + (n.a - .5) * .12, disc);
  dusk += vec3(1., .45, .22) * smoothstep(.014, 0., abs(o - .115)) * .8;

  // Where the skies meet, a thin seam of fire and gold.
  vec3 c = mix(dusk, day, m) + vec3(1., .52, .30) * exp(-abs(e) * 13.) * .34;
  gl_FragColor = vec4(c, 1.);
}`
const vertex = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }'
const bakeVertex = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'

/** Both skies are painted once into cube maps; each frame only blends them. */
export function Sky() {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene)
  const dome = useMemo(() => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: view, side: THREE.BackSide, depthWrite: false, toneMapped: false,
      uniforms: { light: { value: null }, night: { value: null }, sun: { value: SUN }, moon: { value: MOON }, push: { value: 0 }, bolt: { value: 0 }, time: { value: 0 }, struck: { value: heavens.struck } },
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = -10
    return mesh
  }, [])
  useLayoutEffect(() => {
    const material = new THREE.ShaderMaterial({ uniforms: { dark: { value: 0 }, contrast: { value: 1 }, lamp: { value: new THREE.Vector3() } }, side: THREE.BackSide, depthWrite: false, toneMapped: false, fragmentShader: paint, vertexShader: bakeVertex })
    const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material), room = new THREE.Scene().add(ball)
    const bake = (size: number, dark: number, contrast: number, type: THREE.TextureDataType) => {
      material.uniforms.dark.value = dark
      material.uniforms.contrast.value = contrast
      // Both skies are lit from a little above their own sun or moon.
      ;(material.uniforms.lamp.value as THREE.Vector3).copy(dark ? MOON : SUN).setY(0.34).normalize()
      const target = new THREE.WebGLCubeRenderTarget(size, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
      new THREE.CubeCamera(0.1, 50, target).update(gl, room)
      return target
    }
    const size = isSmall() ? 512 : 1024
    const light = bake(size, 0, 1, THREE.UnsignedByteType), night = bake(size, 1, 1, THREE.UnsignedByteType)
    dome.material.uniforms.light.value = light.texture
    dome.material.uniforms.night.value = night.texture
    // Reflections use a deeper version of the light sky, so porcelain and gold keep their shape on both sides.
    const mirror = bake(256, 0, 4.2, THREE.HalfFloatType)
    const pmrem = new THREE.PMREMGenerator(gl), env = pmrem.fromCubemap(mirror.texture)
    mirror.dispose(); ball.geometry.dispose(); material.dispose(); pmrem.dispose()
    scene.environment = env.texture
    scene.environmentIntensity = 0.95
    return () => { scene.environment = null; light.dispose(); night.dispose(); env.dispose() }
  }, [gl, scene, dome])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1), u = dome.material.uniforms, { score, phase, result, mode } = useStore.getState()
    // Points decide how far the winning sky has spread; a finished game settles it.
    const lead = !mode ? 0 : result?.winner ? (result.winner === 'w' ? 1 : -1) : THREE.MathUtils.clamp((score.w - score.b) / 14, -0.8, 0.8)
    heavens.push += (lead - heavens.push) * (1 - Math.exp(-dt * 0.45))
    const stirred = performance.now() - live.stirred < 1600 && phase === 'play'
    const wide = phase === 'landing' ? 0 : THREE.MathUtils.smoothstep(live.distance, 16, 30)
    heavens.battle += (Math.max(wide, stirred ? 1 : 0) - heavens.battle) * (1 - Math.exp(-dt * 1.8))
    u.push.value = heavens.push
    u.bolt.value = heavens.bolt
    if (!calm()) u.time.value += dt
  })
  return <primitive object={dome} />
}
