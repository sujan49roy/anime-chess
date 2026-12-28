import { FLIGHTS, type Flight, type Order } from './flights'

/** Draws the clouds beside the page, so that they keep moving while the page is busy. See sheet.ts. */
const flights = new Map<string, Flight>()
addEventListener('message', ({ data }: MessageEvent<{ name: keyof typeof FLIGHTS; canvas?: OffscreenCanvas; size?: [number, number]; order?: Order }>) => {
  const { name, canvas, size, order } = data
  if (canvas) flights.set(name, new FLIGHTS[name](canvas, (news) => postMessage({ name, news })))
  const f = flights.get(name)
  if (size) f?.size(...size)
  if (order) f?.tell(order)
})
// Only a browser that can draw in here may hand its canvases over.
if (typeof requestAnimationFrame === 'function' && typeof OffscreenCanvas === 'function' && new OffscreenCanvas(1, 1).getContext('2d')) postMessage('here')
