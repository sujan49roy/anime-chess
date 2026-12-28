/**
 * Keeps the game's files in the browser and brings later ones ahead of time. This only stores them: nothing is unpacked
 * before it is needed, so it costs a phone no memory. What is kept, and for how long, is decided in public/sw.js.
 */
const thrifty = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
let working: Promise<unknown> = Promise.resolve()

/** Opens the page anew, once at most in a minute, so that nothing can make it go round. */
function reopen() {
  try { if (Date.now() - Number(sessionStorage.getItem('anime-chess:reopened')) < 6e4) return; sessionStorage.setItem('anime-chess:reopened', `${Date.now()}`) } catch { return }
  location.reload()
}
/** Starts the keeper beside the page. Where it is not allowed, the browser's usual cache has to do. */
export function startKeeper(idle: () => boolean, landing: () => boolean) {
  // The game was updated while this page stood open, and a part it asks for is gone. The new page has it.
  addEventListener('vite:preloadError', () => void (async () => {
    const own = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').pop()
    // A lost connection looks the same, so the server is asked whether there is a newer one at all.
    const now = own && landing() ? await fetch(location.pathname, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).catch(() => '') : ''
    if (now.includes('id="root"') && !now.includes(own!) && landing()) reopen()
  })())
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !isSecureContext) return
  // The page from last time was shown because the server was slow, and there is a newer one. It is taken at once if the player has not begun yet, otherwise the next time.
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'newer' && idle()) reopen() })
  working = navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).then(() => Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 4000))])).catch(() => {})
}

const waiting: string[] = [], asked = new Set<string>()
let busy = 0
/** Brings these addresses into the browser's store, two at a time and behind everything else. */
export function fetchAhead(urls: string[]) {
  if (thrifty()) return
  for (const u of urls) if (!asked.has(u)) { asked.add(u); waiting.push(u) }
  while (busy < Math.min(2, waiting.length)) { busy++; void bring().finally(() => { busy-- }) }
}
async function bring() {
  await working
  for (let u; (u = waiting.shift()); ) {
    try {
      if ('caches' in window && await caches.match(new URL(u, location.href).href)) continue
      // Read to its end, and dropped piece by piece, so that it is stored without being held here.
      const read = (await fetch(u, { priority: 'low' })).body?.getReader()
      while (read && !(await read.read()).done);
    } catch { asked.delete(u) /* later, when it is needed */ }
  }
}
