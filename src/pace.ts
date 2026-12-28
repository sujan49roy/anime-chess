/**
 * Large pieces of work, such as building a world, are done a little in every frame, so that the picture never stops
 * for them. Whoever has much to do calls `breathe` between two steps; it only waits once this frame has had its share.
 */
export const share = { /** Milliseconds of each frame that such work may take. More while only clouds are to be seen. */ ms: 5 }

let waiting: (() => void)[] = [], since = -1e9
function open() { since = performance.now(); const all = waiting; waiting = []; for (const go of all) go() }
/** The next frame, or soon, if nobody sees the page. */
export const frame = () => new Promise<void>((done) => {
  waiting.push(done)
  if (waiting.length === 1) { if (document.hidden) setTimeout(open, 16); else requestAnimationFrame(open) }
})
export async function breathe() { while (performance.now() - since > share.ms) await frame() }
