/** The time of the match, in milliseconds. It stands still while the game is paused, and so does whatever waits on it. */
interface Wait { at: number; run: () => void; timer?: ReturnType<typeof setTimeout> }
const waits = new Set<Wait>()
let lost = 0, since: number | null = null

export const now = () => (since ?? performance.now()) - lost
const set = (w: Wait) => { w.timer = setTimeout(() => { waits.delete(w); w.run() }, Math.max(0, w.at - now())) }
/** Like `setTimeout`, but a pause holds it back. Returns how to call it off. */
export function after(ms: number, run: () => void) {
  const w: Wait = { at: now() + ms, run }
  waits.add(w)
  if (since === null) set(w)
  return () => { clearTimeout(w.timer); waits.delete(w) }
}
export function stand(still: boolean) {
  if (still === (since !== null)) return
  if (still) { since = performance.now(); for (const w of waits) clearTimeout(w.timer) }
  else { lost += performance.now() - since!; since = null; for (const w of waits) set(w) }
}
