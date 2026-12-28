import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { FIGURES, ISLETS } from '../characters'
import { LONG, tour } from './tour'

const fly = (side: 'w' | 'b', upright: boolean) => {
  const seat = { eye: new THREE.Vector3(0, 6.6, side === 'w' ? 11.1 : -11.1), aim: new THREE.Vector3(0, 0.7, 0) }, along = tour(side, seat, 46, upright)
  return { seat, frames: Array.from({ length: LONG * 30 + 1 }, (_, i) => { const eye = new THREE.Vector3(), aim = new THREE.Vector3(), lens = along(i / 30, eye, aim); return { t: i / 30, eye, look: aim.clone().sub(eye).normalize(), lens } }) }
}

describe.each([['w', false], ['b', false], ['w', true], ['b', true]] as const)('the flight into the arena for %s, upright: %s', (side, upright) => {
  const { seat, frames } = fly(side, upright)
  it('ends at rest in the seat', () => {
    const a = frames.at(-1)!, b = frames.at(-2)!
    expect(a.eye.distanceTo(seat.eye)).toBeLessThan(0.01)
    expect(a.lens).toBeCloseTo(46)
    expect(a.eye.distanceTo(b.eye) * 30).toBeLessThan(0.6)
  })
  it('never rushes or whips round', () => {
    let fast = 0, whip = 0
    frames.slice(1).forEach((f, i) => { fast = Math.max(fast, f.eye.distanceTo(frames[i].eye) * 30); whip = Math.max(whip, THREE.MathUtils.radToDeg(f.look.angleTo(frames[i].look)) * 30) })
    expect(fast).toBeLessThan(40)
    expect(whip).toBeLessThan(48)
  })
  it('keeps clear of the islets, the figures and the walls', () => {
    const near: string[] = []
    for (const { t, eye } of frames) {
      ISLETS.forEach(({ at: [x, y, z], r }, i) => { const flat = Math.hypot(eye.x - x, eye.z - z); if (flat < r + 4 && eye.y < y + 6 && eye.y > y - r * 1.6 - 4) near.push(`${t.toFixed(1)} islet ${i}`) })
      for (const { kind, at: [x, y, z], size } of FIGURES) if (Math.hypot(eye.x - x, eye.z - z) < size * 0.5 + 4 && eye.y > y - 2 && eye.y < y + size + 3) near.push(`${t.toFixed(1)} ${kind}`)
      const out = Math.hypot(eye.x, eye.z)
      // The arena stands open towards both players.
      if (out > 13 && out < 27 && eye.y < 13.5 && Math.abs(eye.z) < Math.abs(eye.x) * 1.2) near.push(`${t.toFixed(1)} wall`)
    }
    expect(near).toEqual([])
  })
})
