import { play } from '../audio/engine'
import { COVER } from '../clouds/flights'
import { flight } from '../clouds/sheet'
import { calm } from '../settings'

/**
 * The clouds that cover the page whenever the story goes somewhere else. How they are drawn is in `clouds/flights.ts`;
 * they have a thread of their own, so they fly on evenly while the next place is being prepared.
 */
let canvas: HTMLCanvasElement | null = null, sky: ReturnType<typeof flight> | null = null
let want = 0, orders = 0
let waiting: { id: number; done: () => void }[] = []

/** Lets the clouds close (`true`) or open. Resolves once they have. `at` makes them be there at once. */
export function clouds(closed: boolean, at = false) {
  if (closed && !want && !at) play('flight', { gain: 0.6, bus: 'air' })
  want = closed ? 1 : 0
  const id = ++orders
  if (canvas && want) canvas.style.visibility = 'visible'
  return new Promise<void>((done) => { waiting.push({ id, done }); sky?.tell({ to: want as 0 | 1, at, still: calm(), id }); if (document.hidden || !sky) setTimeout(done, COVER * 1000) })
}
/** The canvas that they are drawn on. */
export function cloudsOn(el: HTMLCanvasElement | null) {
  canvas = el
  if (!el) return
  const mine = sky = flight('dive', el, (news) => {
    if (!('done' in news)) return
    if (news.done === orders && !want) el.style.visibility = 'hidden'
    const there = waiting.filter((w) => w.id <= news.done)
    waiting = waiting.filter((w) => w.id > news.done)
    for (const { done } of there) done()
  })
  return () => { mine.end(); canvas = sky = null }
}
