import { expect, it } from 'vitest'
import { Pace } from './quality'

/** Draws for some seconds on a device that needs `cost(level)` seconds for a frame, and shows each on a 60 Hz screen, at most `most` times a second. */
const run = (cost: (level: number) => number, seconds = 60, level = 0, most = 60) => {
  const pace = new Pace(), seen: number[] = []
  for (let t = 0; t < seconds;) { const d = Math.max(1 / most, Math.ceil(cost(level) * 60 - 1e-6) / 60); t += d; level = pace.next(d, level); seen.push(level) }
  return seen
}
it('keeps the full picture on a fast device', () => expect(new Set(run(() => 0.01))).toEqual(new Set([0])))
it('steps down until it is smooth', () => expect(run((l) => [0.03, 0.02, 0.012, 0.01][l], 12).at(-1)).toBe(2))
it('comes back up from a careful start', () => expect(run(() => 0.012, 20, 1).at(-1)).toBe(0))
it('gives a phone that saves its battery the good picture back', () => expect(run(() => 0.012, 60, 1, 30).at(-1)).toBe(1))
it('draws less where even 30 a second is too much', () => expect(run((l) => [0.09, 0.07, 0.06, 0.045][l]).at(-1)).toBe(3))
