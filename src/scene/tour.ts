import * as THREE from 'three'

/**
 * The flight into the war after a story, as a drone would fly it, in one shot: the two titans first, slowly;
 * then down past the figures of the light side, over the battleground and past the dark side; at last over the
 * wall and down to the player's own seat. The universe is not a mirror image, so both players see the same
 * tour, and only the way down differs.
 */
type Spot = [number, number, number]
/** Seconds into the flight, where the eye is, what it looks at, and how wide the lens is. */
type Mark = [at: number, eye: Spot, aim: Spot, lens: number]

const TOUR: Mark[] = [
  // The titans: drawing nearer over the crown of the arena, first with a narrow look at the blades.
  [0, [30, 47, 4], [-120, 60, 3], 40],
  [4.5, [8, 49, 1], [-140, 62, 1], 37],
  [9, [-16, 46, 1], [-150, 47, 8], 44],
  // Down to the left past the ivory fort, and level with the queen of light on her islet.
  [12.2, [-37, 30, 21], [-60, 13, 48], 48],
  [15.4, [-24, 5, 86], [-46, 1, 64], 47],
  // Round the leaping horse, and close by the ivory king and the bishop at his temple.
  [17.6, [-4, 7, 100], [0, -4, 62], 48],
  [19.8, [27, -2, 74], [13, -8, 45], 46],
  [21.3, [52, 6, 75], [32, 3, 44], 47],
  [22.9, [66, 14, 48], [41, 9, 45], 47],
  // Out over the battleground, where the two hosts meet.
  [24.5, [79, 15, 38], [60, 8, -4], 49],
  [26.2, [86, 15, 20], [106, 4, -16], 50],
  [28.6, [87, 20, -5], [61, 14, -36], 48],
  // Along the midnight court: the queen of storm, and the king looming behind her.
  [31, [46, 10, -27], [24, 0, -72], 48],
]
/** Over the wall and down behind the board, for White and for Black. */
const DOWN: Record<'w' | 'b', Mark[]> = {
  w: [[33.6, [40, 25, 1], [4, 4, -16], 47], [36, [20, 21, 25], [0, 1, 0], 46]],
  b: [[33.6, [33, 25, -26], [0, 4, -4], 47], [36, [9, 19, -30], [0, 1, 0], 46]],
}
/**
 * A picture that is higher than it is wide holds one figure, not three. There the drone flies the same way but turns to
 * whoever it passes, from the queen of light on, so that nobody stands half outside the picture: by the second of the mark.
 */
const UPRIGHT: Record<number, Spot> = {
  12.2: [-54, 5, 52], 15.4: [-47, 0, 70], 17.6: [8, -5, 48], 19.8: [11.5, -9, 46], 21.3: [37, 7, 46], 22.9: [38.5, 9, 47], 31: [26, 1, -67], 33.6: [7, 3, -4],
}
/** The eye reaches the seat a little before the end, and the last of its motion runs out there. */
const THERE = 38.6
export const LONG = 40
/** When the pieces form on the board: the first, and how long until the last. */
export const FORM = 33.6, FORMED = 3.2
/** When the titans strike each other, a moment after the light has cleared. */
export const STRIKE = 1.6
/** Steps a second the flight is worked out in, and over how many seconds a turn is evened out, as the weight of a drone does. */
const STEPS = 60, WEIGHT = 0.62

/** The flight, worked out at once: writes the eye and the aim at `t` seconds, and gives the lens. `seat` is where it comes to rest, `upright` is for a phone held that way. */
export function tour(side: 'w' | 'b', seat: { eye: THREE.Vector3; aim: THREE.Vector3 }, lens: number, upright = false) {
  const marks: Mark[] = [...[...TOUR, ...DOWN[side]].map((m): Mark => [m[0], m[1], (upright && UPRIGHT[m[0]]) || m[2], m[3]]), [THERE, seat.eye.toArray(), seat.aim.toArray(), lens]]
  const flat = marks.map(([, eye, aim, wide]) => [...eye, ...aim, wide]), times = marks.map(([at]) => at), last = marks.length - 1
  // How fast each number changes at each mark, so that the flight never jerks: already moving at the start, at rest in the seat.
  const pace = flat.map((v, i) => v.map((_, k) => {
    if (i === last) return 0
    if (!i) return (flat[1][k] - v[k]) / (times[1] - times[0])
    const a = times[i] - times[i - 1], b = times[i + 1] - times[i], before = (v[k] - flat[i - 1][k]) / a, after = (flat[i + 1][k] - v[k]) / b
    return (before * b + after * a) / (a + b)
  }))
  const count = Math.round(LONG * STEPS) + 1, WIDTH = 8, raw = new Float64Array(count * WIDTH), way = new THREE.Vector3(), reach = Math.round(WEIGHT * STEPS * 2.4)
  for (let n = 0, i = 0; n < count; n++) {
    const t = Math.min(THERE, n / STEPS)
    while (i < last - 1 && t > times[i + 1]) i++
    const long = times[i + 1] - times[i], u = (t - times[i]) / long, v = u * u, w = v * u
    const at = flat[i].map((a, k) => (2 * w - 3 * v + 1) * a + (w - 2 * v + u) * long * pace[i][k] + (3 * v - 2 * w) * flat[i + 1][k] + (w - v) * long * pace[i + 1][k])
    // Kept as a direction and a distance, so that the turn is what gets evened out.
    way.set(at[3] - at[0], at[4] - at[1], at[5] - at[2])
    const far = way.length()
    raw.set([at[0], at[1], at[2], way.x / far, way.y / far, way.z / far, Math.log(far), at[6]], n * WIDTH)
  }
  const even = new Float64Array(raw.length), weights = Array.from({ length: reach * 2 + 1 }, (_, j) => Math.exp(-(((j - reach) / STEPS / WEIGHT) ** 2) / 2)), all = weights.reduce((a, b) => a + b)
  for (let n = 0; n < count; n++) for (let j = -reach; j <= reach; j++) {
    const from = Math.min(count - 1, Math.max(0, n + j)) * WIDTH, share = weights[j + reach] / all
    for (let k = 0; k < WIDTH; k++) even[n * WIDTH + k] += raw[from + k] * share
  }
  return (t: number, eye: THREE.Vector3, aim: THREE.Vector3) => {
    const x = THREE.MathUtils.clamp(t * STEPS, 0, count - 1), n = Math.min(count - 2, Math.floor(x)), f = x - n
    const at = (k: number) => even[n * WIDTH + k] * (1 - f) + even[(n + 1) * WIDTH + k] * f
    eye.set(at(0), at(1), at(2))
    aim.set(at(3), at(4), at(5)).normalize().multiplyScalar(Math.exp(at(6))).add(eye)
    return at(7)
  }
}
