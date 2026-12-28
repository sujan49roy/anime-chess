/** Frames in one look at the speed, the middle frame time that is too slow, and the one that leaves room for more. */
const LOOK = 40, SLOW = 0.0235, FAST = 0.0185
/** A phone that saves its battery shows 30 pictures a second, however little it has to draw. */
const thirty = (middle: number) => middle > 0.0322 && middle < 0.0345

/**
 * Finds the best picture this device can draw smoothly. It steps down when the device falls behind, and up again
 * once it keeps pace. The middle of many frames counts, so a single hitch while something loads never costs
 * quality. A level that proved too much is tried again only later.
 */
export class Pace {
  private times: number[] = []
  private slow = 0; private good = 0; private clock = 0
  private failed = [0, 0, 0, 0]; private again = [0, 0, 0, 0]
  /** Where the steps down from 30 pictures a second began, how many there were, and whether drawing less has proved to be no help. */
  private from = 0; private steps = 0; private capped = false
  skip = 60

  /** Told how long a frame took; answers with the level to draw at. */
  next(delta: number, level: number, hold = false) {
    this.clock += delta
    // A paused tab or the first second after loading says nothing about speed.
    if (this.skip > 0 || delta > 0.4) { this.skip--; return level }
    this.times.push(delta)
    if (this.times.length < LOOK) return level
    const middle = this.times.sort((a, b) => a - b)[LOOK >> 1]
    this.times = []
    const slow = middle > (this.capped ? 0.036 : SLOW)
    if (middle < 0.028) this.capped = false
    if (!thirty(middle)) this.steps = 0
    this.slow = slow ? this.slow + 1 : 0
    this.good = middle < FAST ? this.good + 1 : 0
    if (hold) return level
    const to = (l: number) => { this.slow = this.good = 0; this.skip = 20; return l }
    if (this.slow >= 2) {
      // Two steps down and still exactly 30: the phone holds it there, so the good picture comes back.
      if (thirty(middle) && this.steps >= 2) { this.capped = true; this.steps = 0; return to(this.from) }
      if (level < 3) {
        if (thirty(middle) && !this.steps++) this.from = level
        // Each time a level fails, it waits longer for its next chance.
        this.again[level] = this.clock + 15 * 4 ** this.failed[level]++
        return to(level + 1)
      }
    } else if (this.good >= 3 && level > 0 && this.clock > this.again[level - 1]) return to(level - 1)
    return level
  }
}
