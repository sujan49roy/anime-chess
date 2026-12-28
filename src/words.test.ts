import { describe, expect, it } from 'vitest'
import { lineOf, LINES, LONGEST, speaks } from './words'

describe('the lines of a capture', () => {
  it('can be read at a glance, and are nobody else\u2019s', () => {
    const all = Object.values(LINES).flatMap((c) => Object.values(c).flat())
    for (const l of all) expect(l.length, l).toBeLessThanOrEqual(LONGEST)
    expect(new Set(all).size).toBe(all.length)
  })
  it('are heard in about one capture in three, never in two that follow each other', () => {
    const all = Array.from({ length: 3000 }, () => speaks()), often = all.filter(Boolean).length / all.length
    expect(often).toBeGreaterThan(0.29); expect(often).toBeLessThan(0.38)
    for (let i = 1; i < all.length; i++) expect(all[i] && all[i - 1]).toBe(false)
  })
  it('do not come twice in a row', () => {
    for (const part of ['strike', 'answer', 'fall'] as const) {
      const said = Array.from({ length: 40 }, () => lineOf('w', 'p', part, 'b'))
      for (let i = 1; i < said.length; i++) expect(said.slice(Math.max(0, i - 3), i)).not.toContain(said[i])
    }
  })
})
