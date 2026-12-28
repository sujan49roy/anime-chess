import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { FIGURES } from '../characters'
import { calm } from '../settings'
import { live } from './stage'
import { FIRE, glowing, quads, rnd, war } from './rage'

/**
 * A power of its own for each figure of the courts, unlike that of its opposite number. Each swells and fades
 * in its own time, so they are never all awake at once.
 */
const enum Power { Sunbeam, Petals, Rays, Dome, Trail, Void, StormCrown, Moons, Embers, Shades }
interface Look { power: Power; /** Height and width, against the figure's own height. */ tall: number; wide: number; /** Where its middle is, likewise. */ up: number; every: number }
const LOOKS: Record<string, Look> = {
  // The ivory court: a pillar of sun, a turning wreath of blossom, slanting rays, a shield over the fort, dust behind the horse.
  wking: { power: Power.Sunbeam, tall: 3.4, wide: 1.1, up: 1.5, every: 19 },
  wqueen: { power: Power.Petals, tall: 1.5, wide: 2.1, up: 0.55, every: 13 },
  wbishop: { power: Power.Rays, tall: 2.3, wide: 2.3, up: 0.95, every: 11 },
  wrook: { power: Power.Dome, tall: 2, wide: 2, up: 0.45, every: 23 },
  wknight: { power: Power.Trail, tall: 1, wide: 1.9, up: 0.4, every: 7 },
  // The midnight court: a hole in the sky, a crown of storm, captive moons, a rain of embers, shades that run beside the horse.
  bking: { power: Power.Void, tall: 1.9, wide: 1.9, up: 1.05, every: 31 },
  bqueen: { power: Power.StormCrown, tall: 1.7, wide: 2, up: 0.9, every: 8 },
  bbishop: { power: Power.Moons, tall: 1.5, wide: 1.9, up: 0.7, every: 17 },
  brook: { power: Power.Embers, tall: 2.4, wide: 1.8, up: 0.9, every: 14 },
  bknight: { power: Power.Shades, tall: 1.2, wide: 2.2, up: 0.45, every: 9 },
}

function build() {
  const own = FIGURES.flatMap((f, i) => (LOOKS[f.kind] ? [{ f, i, look: LOOKS[f.kind] }] : []))
  const g = quads(own.length, { spot: [3, (n) => own[n].f.at], kind: [2, (n) => [own[n].look.power, rnd(n, 31)]], size: [2, (n) => [own[n].look.wide * own[n].f.size, own[n].look.tall * own[n].f.size]], power: [1, () => [0]] })
  for (const k of ['spot', 'power']) (g.attributes[k] as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage)
  const m = new THREE.Mesh(g, glowing({}, /* glsl */ `attribute vec3 spot; attribute vec2 kind, size; attribute float power; varying vec2 at; varying vec3 look;
    void main(){
      vec3 away = normalize(spot - cameraPosition), right = normalize(cross(away, vec3(0., 1., 0.))), up = kind.x < .5 ? vec3(0., 1., 0.) : cross(right, away);
      at = position.xy * 2.; look = vec3(kind, power);
      // Behind whoever wields it, but for the shield, which closes round him.
      vec3 c = spot + vec3(away.x, 0., away.z) * size.x * (kind.x > 2.5 && kind.x < 3.5 ? -.3 : .16);
      gl_Position = power < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(c + right * position.x * size.x + up * position.y * size.y, 1.);
    }`,
    FIRE + /* glsl */ `varying vec2 at; varying vec3 look; uniform float clock, rage;
    float dot2(vec2 p, float r){ return smoothstep(r, .0, length(p)); }
    vec2 spin(vec2 p, float a){ return mat2(cos(a), sin(a), -sin(a), cos(a)) * p; }
    void main(){
      float k = look.x + .5, t = clock + look.y * 50., w = look.z, r = length(at), a = atan(at.y, at.x), glow = 0., heat = .6, side = step(k, 5.), solid = 0.; if (r > 1.42) discard;
      if (k < 1.) {
        // A pillar of sunlight with motes climbing in it.
        float beam = smoothstep(.55 + .2 * at.y, .0, abs(at.x)), folds = .55 + .45 * fire(vec2(at.x * 7. + sin(t * .3), at.y * .6 - t * .35)); vec2 q = vec2(at.x * 6., at.y * 7. - t * .8), id = floor(q);
        glow = beam * beam * folds * smoothstep(-1., -.8, at.y) * smoothstep(1., -.1, at.y) + dot2(fract(q) - .5 - (h2(id) - .5) * .5, .16) * step(.7, h2(id + 7.)) * beam; heat = .55 + .4 * beam;
      } else if (k < 2.) {
        // A wreath of petals: near ones pass below, far ones above.
        for (int i = 0; i < 11; i++) { float f = float(i), u = f * .77 + t * (.35 + .13 * fract(f * .61)), d = .62 + .25 * fract(f * .37); vec2 c = vec2(cos(u) * d, sin(u) * .26 + sin(t * .7 + f) * .10); vec2 q = spin(at - c, u * 2. + f); glow += smoothstep(.09, .0, length(q * vec2(1., 2.2))) * (.65 - .35 * sin(u)); }
        heat = .85;
      } else if (k < 3.) {
        // Four slanting shafts, no two of one length.
        for (int i = 0; i < 4; i++) { float f = float(i), u = .785 + f * 1.5708 + sin(t * .11) * .16, reach = .55 + .4 * h2(vec2(f, floor(look.y * 90.))); vec2 q = spin(at, -u); glow += smoothstep(.06 + q.x * .10, .0, abs(q.y)) * smoothstep(.10, .3, q.x) * smoothstep(reach, reach * .3, q.x) * (.6 + .4 * sin(t * 1.1 + f * 2.)); }
        glow += .8 * smoothstep(.035, .0, abs(r - .22)); heat = .7;
      } else if (k < 4.) {
        // A dome of cut light; a glint runs over its panes.
        if (r > 1.) discard; float z = sqrt(1. - r * r); vec2 q = at / (.45 + z) * 5.; q.x += floor(q.y) * .5; vec2 e = abs(fract(q) - .5); float pane = smoothstep(.42, .5, max(e.x, e.y)), run = smoothstep(.86, 1., sin(at.y * 3. + at.x * 2. - t * 1.1));
        glow = pow(1. - z, 2.6) * .9 + pane * (.10 + .5 * run) + run * .10; heat = .5 + run * .5; glow *= smoothstep(-.75, -.35, at.y);
      } else if (k < 5.) {
        float n = fire(vec2(at.x * 3. - t * 1.4, at.y * 4. + t * .3)); glow = smoothstep(.35, .85, n + .35 - r * .75) * smoothstep(1., .5, r) * .55; heat = .3 + n * .4;
      } else if (k < 6.) {
        // A hole in the sky: light bends round it and falls in.
        if (r > 1.) discard; vec2 q = spin(at, .35); q.y *= 2.7; float d = length(q), u = atan(q.y, q.x), arms = fire(vec2(u * 1.9099 + 9. / (d + .3) - t * .5, d * 5. + t * .25)), seam = fire(vec2(-u * 1.9099 + 9. / (d + .3) - t * .5, d * 5. + t * .25)); arms = mix(arms, seam, smoothstep(2.5, 3.14, abs(u)) * .5);
        float disc = smoothstep(.98, .55, d) * smoothstep(.30, .46, d), hole = smoothstep(.31, .27, r); solid = hole * .96; glow = disc * smoothstep(.25, .85, arms) * (q.y > 0. ? 1. - hole : 1.) + smoothstep(.05, .0, abs(r - .32)) * .95; heat = .95 - d * .75; if (q.y < 0. && disc * arms > .3) solid *= 1. - disc;
      } else if (k < 7.) {
        // Arcs leap between points of a crooked crown.
        for (int i = 0; i < 5; i++) { float f = float(i), beat = floor(t * 7. + f * 1.7), on = step(.52, h2(vec2(beat, f))), y = .15 + .55 * h2(vec2(f, 3.)) - .5 * at.x * at.x, zig = (fire(vec2(at.x * 6. + f * 9., beat * 3.1)) - .5) * .55; glow += on * (smoothstep(.035, .0, abs(at.y - y - zig)) + .35 * smoothstep(.16, .0, abs(at.y - y - zig))) * smoothstep(.95, .4, abs(at.x)); }
        heat = .9;
      } else if (k < 8.) {
        // Three stolen moons, each of its own size, on slanted paths.
        for (int i = 0; i < 3; i++) { float f = float(i), u = t * (.5 - f * .13) + f * 2.4, s = .15 - f * .035; vec2 c = spin(vec2(cos(u) * (.78 - f * .17), sin(u) * .22), .5 - f * .55), q = at - c; float d = length(q) / s; if (d < 1.) { float l = smoothstep(-.4, .8, dot(q / s, vec2(-.6, .7)) + (fire(q * 22. + f) - .5) * .7); solid = max(solid, .92); glow = max(glow, l * .8); heat = .25 + .5 * l; } glow += .3 * smoothstep(1.9, 1., d) * step(1., d) + .10 * smoothstep(.02, .0, abs(length(spin(at, -.5 + f * .55) * vec2(1., (.78 - f * .17) / .22)) - (.78 - f * .17))); }
      } else if (k < 9.) {
        // Embers fall at a slant, some fast and some slow.
        for (int i = 0; i < 3; i++) { float f = float(i); vec2 q = spin(at, .45 + f * .12) * vec2(5. + f * 2., 1.7 + f * .5) + vec2(f * 3.3, t * (1.5 - f * .35)); vec2 id = floor(q); q = fract(q) - .5; float h = h2(id + f * 11.); q.x += (h - .5) * .6; glow += step(.72, h) * smoothstep(.13, .0, abs(q.x)) * smoothstep(-.45, -.35, q.y) * smoothstep(.45, -.4, q.y); }
        glow *= smoothstep(1., .7, r); heat = .55;
      } else {
        // Shades of the horse's own speed, torn off and left behind.
        float n = fire(vec2(at.x * 2.2 + t * .9, at.y * 5. - t * .2)), wisp = smoothstep(.12, .0, abs(at.y - (n - .5) * .9 - .18 * sin(at.x * 5. + t))); glow = wisp * smoothstep(1., .2, abs(at.x)) * .8; heat = .2 + .5 * wisp;
      }
      glow = clamp(glow, 0., 1.2) * w * (.45 + .55 * rage); float all = clamp(max(glow, solid * w), 0., 1.); if (all < .01) discard;
      gl_FragColor = vec4(flame(clamp(heat, 0., 1.), side) * (solid > 0. ? clamp(glow / max(all, .01), .04, 1.) : 1.), all * .9);
    }`))
  m.frustumCulled = false
  m.renderOrder = 2
  return { mesh: m, own }
}

export function Powers() {
  const { mesh, own } = useMemo(build, [])
  useFrame(() => {
    mesh.visible = live.level < 3
    if (!mesh.visible) return
    const spot = mesh.geometry.attributes.spot as THREE.InstancedBufferAttribute, power = mesh.geometry.attributes.power as THREE.InstancedBufferAttribute, t = war.clock.value
    own.forEach(({ f, i, look }, n) => {
      const p = war.spots[i], k = (t / look.every + rnd(n, 33)) % 1
      spot.setXYZ(n, p.x, p.y + look.up * f.size, p.z)
      // It gathers slowly, holds, and is gone for a while.
      power.setX(n, calm() ? 0.4 : 0.16 + 0.84 * THREE.MathUtils.smoothstep(k, 0.08, 0.3) * (1 - THREE.MathUtils.smoothstep(k, 0.62, 0.85)))
    })
    spot.needsUpdate = power.needsUpdate = true
  })
  return <primitive object={mesh} />
}
