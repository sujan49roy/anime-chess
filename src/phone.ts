import { useStore } from './store'

/** What only a phone or a tablet can do. Every part of it is a bonus: where the device refuses, the game goes on without it. */

const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

/** A short tap that the hand can feel, in milliseconds. iPhones have none for web pages. */
export const buzz = (pattern: number | number[]) => { try { if (coarse) navigator.vibrate?.(pattern) } catch { /* not allowed here */ } }

type Turnable = ScreenOrientation & { lock?: (way: 'landscape') => Promise<void> }
/** Whether this device can fill its screen and turn the picture by itself. Android can; an iPhone has to be turned by hand. */
export const canTurn = () => coarse && document.fullscreenEnabled && typeof (screen.orientation as Turnable | undefined)?.lock === 'function'
/** Fills the screen and turns the picture sideways, whatever the phone's own rotation lock says. */
export async function sideways() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await (screen.orientation as Turnable).lock?.('landscape')
  } catch { /* the player turns the phone instead */ }
}

/** Nobody touches the screen while they think about a move, so it is kept from going dark during a match. */
export function startPhone() {
  if (!coarse) return
  // The bars of the browser take the colour of the place.
  const bar = document.querySelector<HTMLMetaElement>('meta[name=theme-color]'), light = bar?.content ?? ''
  useStore.subscribe((s) => s.phase, (phase) => { if (bar) bar.content = phase === 'landing' ? light : '#1d1236' })
  let lock: WakeLockSentinel | null = null, asking = false
  const keep = async () => {
    const { mode, result, paused } = useStore.getState(), want = !!mode && !result && !paused && document.visibilityState === 'visible'
    if (!want) { void lock?.release().catch(() => {}); lock = null; return }
    if (lock && !lock.released || asking) return
    asking = true
    try { lock = await navigator.wakeLock?.request('screen') ?? null } catch { /* low battery, or not known here */ }
    asking = false
  }
  useStore.subscribe((s, was) => { if (s.mode !== was.mode || s.result !== was.result || s.paused !== was.paused) void keep() })
  document.addEventListener('visibilitychange', () => void keep())
  useStore.subscribe((s) => s.move, ({ event }) => {
    const { result, check } = useStore.getState()
    if (event) buzz(result ? [30, 60, 30, 60, 70] : check ? [25, 50, 25] : 12)
  })
}
