import * as THREE from 'three'
import { HAZE } from './materials'
import { FIRE, front, glowing, quads, RIM, rnd, ROADS, war } from './rage'

/**
 * The battleground where the road's two halves meet: a broken island of rock, on which pairs from the two hosts
 * run at each other, trade blows, and one of each pair is struck over the edge and falls into the sky below.
 * Its rock is built in Islets.tsx; here are the fighters. The graphics card moves every one of them.
 */
export interface Body { name: string; geometry: THREE.InstancedBufferGeometry; poses: THREE.DataTexture; frames: number; fight: number; strike: number }
/** Where the battleground's middle is. */
export const FIELD = ROADS.map(([x, y]) => new THREE.Vector3(x, y, front(x)))

interface Pair { road: number; /** From the middle of the ground. */ x: number; z: number; /** How the line between the two is turned. */ turn: number; gap: number; seed: number; white: 'pawn' | 'knight'; black: 'pawn' | 'knight' }
const PAIRS: Pair[] = ROADS.flatMap((_, road) => Array.from({ length: 13 }, (_, i) => {
  // Round the two open sides, away from where the roads come in, each a little out of line.
  const s = i % 2 ? 1 : -1, a = ((i >> 1) / 6 - 0.5) * 2.1 + (rnd(i, 41) - 0.5) * 0.2, r = 6.5 + rnd(i, 42) * 6.5
  const white = i % 5 === 1 ? 'knight' : 'pawn', black = i % 5 === 1 || i === 8 ? 'knight' : 'pawn'
  return { road, x: Math.cos(a) * r * s, z: Math.sin(a) * r, turn: (rnd(i, 43) - 0.5) * 1.3, gap: white === 'knight' || black === 'knight' ? 5.6 : 3.3, seed: rnd(i, 44), white, black } as Pair
}))

/** The course of one fight, the same for both who are in it: seconds since it began, when the last blow lands, and who wins. */
const COURSE = /* glsl */ `
const float RUN = 1.9, BEAT = 1.7;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
/** x: seconds into this round, y: when the last blow lands, z: 1 if White wins it, w: a number of its own. */
vec4 course(float seed, float clock){
  float rounds = 2. + floor(h1(seed * 91.) * 2.), last = RUN + BEAT * rounds + .85, whole = last + 3.4, t = clock + seed * 61., n = floor(t / whole);
  return vec4(t - n * whole, last, step(.5, h1(seed * 17. + n * 3.7)), h1(seed + n * 7.1));
}`

export function duel(units: Body[]) {
  const group = new THREE.Group(), meshes: THREE.Mesh[] = []
  for (const { name, geometry, poses, frames, fight, strike } of units) {
    const white = name.startsWith('white'), side = white ? 1 : -1, kind = name.split('-')[1], mine = PAIRS.filter((p) => p[white ? 'white' : 'black'] === kind)
    const g = new THREE.InstancedBufferGeometry()
    g.setIndex(geometry.index)
    for (const k of ['position', 'facing', 'paint']) g.setAttribute(k, geometry.attributes[k])
    g.setAttribute('ground', new THREE.InstancedBufferAttribute(new Float32Array(mine.flatMap((p) => FIELD[p.road].toArray())), 3))
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(mine.flatMap((p) => [p.x, p.z, p.turn, p.gap])), 4))
    g.setAttribute('body', new THREE.InstancedBufferAttribute(new Float32Array(mine.flatMap((p) => [kind === 'knight' ? 6.6 + rnd(p.seed, side) * 1.6 : 4.3 + rnd(p.seed, side) * 1.5, p.seed])), 2))
    g.instanceCount = mine.length
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { clock: war.clock, poses: { value: poses } }, toneMapped: false, side: THREE.DoubleSide,
      defines: { WALK: `${frames}.`, FIGHT: `${fight}.`, SIDE: `${side}.`, STRIKE: strike.toFixed(3), RIM: RIM.toFixed(1) },
      vertexShader: COURSE + /* glsl */ `attribute vec3 paint, facing, ground; attribute vec4 spot; attribute vec2 body; uniform sampler2D poses; uniform float clock; varying vec3 vC, vW, vN; varying float vWhole;
        vec3 pose(float frame, float from, float count, bool round){ int n = int(position.x + .5); float a = floor(frame), b = round ? mod(a + 1., count) : min(a + 1., count - 1.); return mix(texelFetch(poses, ivec2(n, int(from + a)), 0).xyz, texelFetch(poses, ivec2(n, int(from + b)), 0).xyz, frame - a); }
        void main(){
          vec4 c = course(body.y, clock); float t = c.x, last = c.y, own = SIDE > 0. ? c.z : 1. - c.z, tall = body.x;
          // Where it stands to fight, and the end of its road that it comes running from.
          vec2 line = vec2(sin(spot.z), cos(spot.z)) * SIDE, post = spot.xy + line * spot.w * .5, gate = vec2(spot.x * .45, SIDE * RIM);
          float run = clamp(t / RUN, 0., 1.), here = run * (1.6 - .6 * run); vec2 at = mix(gate, post, here), to = normalize(mix(post - gate, -line, smoothstep(.75, 1., run)));
          // Blow for blow: White first, Black in the gaps, and the winner has the last one.
          float s = t - RUN - (SIDE > 0. ? 0. : BEAT * .5), beat = s / BEAT, swing = fract(beat) * BEAT / 1.15; bool free = s > 0. && beat < floor((last - .85 - RUN) / BEAT) - (SIDE > 0. ? 0. : .5) && swing < 1.;
          float final = (t - last) / 1.25 + STRIKE, cheer = (t - last - 1.5) / 1.4; if (own > .5 && final > 0. && final < 1.) { swing = final; free = true; } else if (own > .5 && cheer > 0. && cheer < 1.) { swing = min(cheer * 2., 1.) * STRIKE * .8; free = true; }
          vec3 step1 = pose(fract(clock * 1.7 + body.y * 9.) * WALK, 0., WALK, true), blow = pose(clamp(swing, 0., .999) * (FIGHT - 1.), WALK, FIGHT, false), p;
          float fights = free ? smoothstep(0., .12, swing) * smoothstep(1., .85, swing) : 0.; vec3 rest = pose(0., WALK, FIGHT, false);
          p = mix(mix(step1, rest, smoothstep(.92, 1., run)), blow, fights);
          // It leans into the run, lunges with its own blow, and is thrown back by the other's.
          float foe = fract((t - RUN - (SIDE > 0. ? BEAT * .5 : 0.)) / BEAT) * BEAT - 1.15 * STRIKE, jolt = foe > 0. && t > RUN && t < last ? exp(-foe * 6.) : 0.;
          p.z += p.y * p.y * (.30 * (1. - smoothstep(.8, 1., run)) - .20 * jolt); p.y += abs(sin(clock * 10.7 + body.y * 56.)) * .05 * (1. - run); p *= tall;
          at += to * (fights * sin(swing * 3.14159) * .9 - jolt * .7);
          vec3 ahead = vec3(to.x, 0., to.y), right = cross(vec3(0., 1., 0.), ahead), w = right * p.x + vec3(0., p.y, 0.) + ahead * p.z, n = right * facing.x + vec3(0., facing.y, 0.) + ahead * facing.z;
          vWhole = smoothstep(0., .25, t); float fall = t - last;
          if (own < .5 && fall > 0.) {
            // Struck off its feet, over the edge, and down, turning as it falls.
            vec2 out2 = normalize(at + vec2(sign(at.x) * 5., (c.w - .5) * 9.)); vec3 away = vec3(out2.x, 0., out2.y), axis = normalize(cross(vec3(0., 1., 0.), away) + (c.w - .5) * vec3(.5, .8, .3)); float turn = fall * (3.2 + 2.2 * c.w), mid = tall * .45, co = cos(turn), si = sin(turn);
            w.y -= mid; w = w * co + cross(axis, w) * si + axis * dot(axis, w) * (1. - co); n = n * co + cross(axis, n) * si + axis * dot(axis, n) * (1. - co); w.y += mid;
            float dash = max(7., (RIM + 5. - length(at)) / .72); at += out2 * dash * (fall < .72 ? fall : .72 + (fall - .72) * .45); w.y += 10.5 * fall - 13. * fall * fall; vWhole = smoothstep(3., 2.4, fall);
          } else if (own > .5) vWhole *= smoothstep(3.3, 2.8, fall);
          vW = ground + vec3(at.x, .1, at.y) + w; vN = n; vC = paint; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
        }`,
      fragmentShader: HAZE + /* glsl */ `varying vec3 vC, vW, vN; varying float vWhole;
        void main(){
          if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > vWhole) discard;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), eye = normalize(cameraPosition - vW); if (dot(n, eye) < 0.) n = -n;
          vec3 round = normalize(vN); if (dot(round, n) > -.2) n = normalize(n * .25 + round);
          float l = dot(n, normalize(vec3(.3, .85, SIDE * .4))), rim = pow(1. - max(0., dot(n, eye)), 2.); vec3 fire = SIDE > 0. ? vec3(1., .70, .26) : vec3(.70, .26, 1.);
          vec3 c = vC * mix(SIDE > 0. ? vec3(.42, .37, .40) : vec3(.40, .34, .56), SIDE > 0. ? vec3(1.12, 1.02, .88) : vec3(1.05, .98, 1.12), smoothstep(-.35, .8, l)) + fire * (rim * .22 + (1. - vWhole) * 1.2);
          gl_FragColor = vec4(haze(c, vW, .45), 1.);
        }`,
    }))
    m.frustumCulled = false
    group.add(m); meshes.push(m)
  }
  // Sparks fly from every blow that is met, and a burst of light from the last.
  const sparks = new THREE.Mesh(quads(PAIRS.length, { ground: [3, (i) => FIELD[PAIRS[i].road].toArray()], spot: [4, (i) => [PAIRS[i].x, PAIRS[i].z, PAIRS[i].gap, PAIRS[i].seed]] }), glowing({}, COURSE + /* glsl */ `attribute vec3 ground; attribute vec4 spot; varying vec2 at; varying vec4 look;
      void main(){
        vec4 c = course(spot.w, clock); float t = c.x - RUN - .5, half1 = BEAT * .5, k = mod(t, half1), n = floor(t / half1), end = c.x - c.y; at = position.xy * 2.; bool big = end > 0.;
        look = vec4(big ? end / .7 : k / .4, big ? c.z : mod(n, 2.) < .5 ? 1. : 0., spot.w + n, big ? 1. : 0.);
        if (look.x > 1. || c.x < RUN + .5 || (!big && c.x > c.y - .5)) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 v = viewMatrix * vec4(ground + vec3(spot.x, spot.z * .72, spot.y), 1.); v.xy += position.xy * spot.z * (big ? 3.4 : 1.7); v.z += 1.5; gl_Position = projectionMatrix * v; }`.replace('void main', 'uniform float clock;\nvoid main'),
    FIRE + /* glsl */ `varying vec2 at; varying vec4 look; void main(){
      float r = length(at), a = atan(at.y, at.x), k = look.x, id = floor(a * 3.5 + look.z * 9.), reach = .35 + .6 * h2(vec2(id, look.z)); if (r > 1.) discard;
      float ray = smoothstep(.5, .0, abs(fract(a * 3.5 + look.z * 9.) - .5)) * exp(-pow((r - reach * sqrt(k)) / .13, 2.)) * step(.35, h2(vec2(id, look.z + 3.))), core = exp(-r * (7. + 16. * k)) * 1.5, ring = look.w * exp(-pow((r - .9 * sqrt(k)) / .06, 2.)) * .7;
      float all = clamp(ray + core + ring, 0., 1.) * (1. - k); gl_FragColor = vec4(flame(clamp(core + ray * .8, 0., 1.), look.y), all); }`))
  sparks.frustumCulled = false
  sparks.renderOrder = 4
  group.add(sparks)
  return {
    group,
    step(level: number) { for (const m of meshes) { const g = m.geometry as THREE.InstancedBufferGeometry; g.instanceCount = Math.ceil(g.attributes.body.count * (level < 2 ? 1 : 0.6)) } },
  }
}
