import { FLIGHTS, type Flight, type News, type Order } from './flights'

type Name = keyof typeof FLIGHTS
let beside: Worker | null = null, here = false
const listeners = new Map<string, (news: News) => void>(), arrived = new Set<() => void>()
/** Safari, and every browser on an iPhone or iPad, which are Safari inside. Its engine often stops the whole page when a canvas is drawn from another thread. */
const safari = /iphone|ipad|ipod|^((?!chrome|chromium|android).)*safari/i.test(navigator.userAgent)
/** Starts the clouds' own thread. Where there is none, or not yet, they are drawn by the page itself. */
function start() {
  if (beside || safari || typeof Worker === 'undefined' || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return
  try {
    beside = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    beside.onmessage = ({ data }: MessageEvent<'here' | { name: Name; news: News }>) => {
      if (data === 'here') { here = true; for (const f of arrived) f(); arrived.clear() } else listeners.get(data.name)?.(data.news)
    }
  } catch { /* the page may not start one: it draws them itself */ }
}

/** Puts a flight on a canvas that covers the page. Drawn at half size: it is soft, and small graphics cards have less to fill. */
export function flight(name: Name, canvas: HTMLCanvasElement, say: (news: News) => void): { tell(order: Order): void; end(): void } {
  start()
  const size = (): [number, number] => [Math.ceil(innerWidth / 2), Math.ceil(innerHeight / 2)]
  let own: Flight | null = null, given = false
  const give = () => {
    if (own) return // it has begun without the thread, and stays as it is
    const c = canvas.transferControlToOffscreen(); given = true
    listeners.set(name, say); beside!.postMessage({ name, canvas: c, size: size() }, [c])
  }
  if (here) give(); else arrived.add(give)
  const tell = (order: Order) => {
    if (given) return beside!.postMessage({ name, order })
    if (!own) { own = new FLIGHTS[name](canvas, say); own.size(...size()) }
    own.tell(order)
  }
  const fit = () => { if (given) beside!.postMessage({ name, size: size() }); else own?.size(...size()) }
  addEventListener('resize', fit)
  return { tell, end() { removeEventListener('resize', fit); arrived.delete(give); if (listeners.get(name) === say) listeners.delete(name) } }
}
