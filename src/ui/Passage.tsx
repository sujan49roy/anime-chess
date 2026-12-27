import { useEffect, useRef } from 'react'
import { calm } from '../settings'
import { actions, useStore } from '../store'

const COVER = 1.1, CLEAR = 1.5
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

function puff(tint: string) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 200
  const g = c.getContext('2d')!
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, d = 12 + (i % 9) * 11, x = 160 + Math.cos(a) * d, y = 104 + Math.sin(a) * d * 0.48, r = 28 + ((i * 7) % 24)
    const f = g.createRadialGradient(x, y - 5, 0, x, y, r)
    f.addColorStop(0, tint + '8c'); f.addColorStop(1, tint + '00')
    g.fillStyle = f; g.fillRect(0, 0, 320, 200)
  }
  return c
}

/**
 * The flight from the opening into the universe. Clouds rush towards the
 * viewer and close over the page; behind them the 3D camera is already flying,
 * and they part around it. If loading is slow, the clouds simply keep coming.
 */
export function Passage({ ready }: { ready: boolean }) {
  const leaving = useStore((s) => s.leaving)
  const canvas = useRef<HTMLCanvasElement>(null)
  const isReady = useRef(ready)
  isReady.current = ready
  const running = useRef(false)
  useEffect(() => {
    if (!leaving || running.current) return
    running.current = true
    const c = canvas.current!, g = c.getContext('2d')!, art = ['#fffdf7', '#ffeeda', '#ffdfd6'].map(puff)
    c.width = Math.ceil(innerWidth / 2); c.height = Math.ceil(innerHeight / 2)
    c.hidden = false
    const began = performance.now()
    let opened = 0
    const draw = (now: number) => {
      const t = (now - began) / 1000
      if (!opened && t > COVER && isReady.current) { opened = now; actions.setPhase('universe') }
      const out = opened ? (now - opened) / 1000 : 0, W = c.width, H = c.height
      if (opened && out > CLEAR) { c.hidden = true; running.current = false; return }
      requestAnimationFrame(draw)
      g.clearRect(0, 0, W, H)
      g.globalAlpha = smooth(calm() ? 0 : 0.35, COVER * 0.95, t) * (1 - smooth(0.1, CLEAR * 0.75, out))
      g.fillStyle = '#fff6e6'; g.fillRect(0, 0, W, H)
      if (calm()) return
      const size = Math.max(W, H)
      for (let i = 0; i < 14; i++) {
        // Each cloud starts far ahead near the middle and swells past one edge.
        const u = (t * 0.62 + i * 0.618) % 1, k = 0.12 + u ** 2.6 * 3.4, a = i * 2.4
        const x = W / 2 + Math.cos(a) * size * (0.08 + u * u * 0.95), y = H / 2 + Math.sin(a) * size * (0.05 + u * u * 0.62)
        g.globalAlpha = smooth(0, 0.25, u) * (1 - smooth(0.82, 1, u)) * smooth(0, 0.4, t) * (1 - smooth(0.35, CLEAR, out))
        g.drawImage(art[i % 3], x - size * k / 2, y - size * k * 0.31, size * k, size * k * 0.62)
      }
    }
    requestAnimationFrame(draw)
  }, [leaving])
  return <><canvas ref={canvas} className="passage" hidden aria-hidden="true" /><p className="hidden" role="status">{leaving && !ready ? 'Opening the chess universe' : ''}</p></>
}
