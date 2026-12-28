import { play } from '../audio/engine'
import { calm } from '../settings'

/**
 * The way out of the clash and into the chess universe. The light of the last blow swallows the viewer and becomes a
 * tunnel: gold on White's side of it, violet on Black's, with squares of the broken board flying past. It lies over
 * both worlds, so nothing shows of one taking the place of the other, and it tears open in the middle once the
 * second one is there. The viewer never stops moving forwards.
 */
const STREAKS = 150, TILES = 34, OPEN = 1.35
/** How long the rush swells before it breaks open, in seconds. The sound 'tunnel' is as long. */
const RUSH = 1.7
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const wild = (i: number) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v) }

let canvas: HTMLCanvasElement | null = null, frame = 0, began = 0, opened = 0, last = 0, clock = 0, done: (() => void)[] = []
/** How full of light it is at first, for a blow that is still going on, and which side the player rides on. */
let swell = 0.7, own = 1

function draw(at: number) {
  frame = requestAnimationFrame(draw)
  const c = canvas!, g = c.getContext('2d')!, W = c.width, H = c.height, dt = Math.min(0.1, Math.max(0, (at - last) / 1000)); last = at
  const t = Math.max(0, at - began) / 1000, out = opened ? Math.max(0, at - opened) / 1000 : 0, // a frame can carry an earlier time than the call that opened it
    still = calm(), full = smooth(0, swell, t), k = Math.min(1, out / OPEN)
  if (opened && k >= 1) return end()
  const far = Math.hypot(W, H) / 2, X = W / 2, Y = H / 2
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H)
  if (still) { g.globalAlpha = full * (1 - k); g.fillStyle = '#fff6e0'; g.fillRect(0, 0, W, H); return }
  clock += dt * (0.75 + 0.5 * full + 0.5 * smooth(0, 0.4, out))
  // The two powers, side by side. The player's own spreads over the other while they fly.
  g.globalAlpha = full
  const lean = 0.5 + own * 0.2 * smooth(0.5, 2.2, t), sides = g.createLinearGradient(0, H * 0.3, W, H * 0.7)
  sides.addColorStop(0, '#d9862c'); sides.addColorStop(Math.max(0, lean - 0.2), '#f3b45a'); sides.addColorStop(lean, '#f6d9e4'); sides.addColorStop(Math.min(1, lean + 0.2), '#9a6be0'); sides.addColorStop(1, '#3d2084')
  g.fillStyle = sides; g.fillRect(0, 0, W, H)
  const deep = g.createRadialGradient(X, Y, far * 0.3, X, Y, far)
  deep.addColorStop(0, 'rgba(40,14,60,0)'); deep.addColorStop(1, `rgba(38,12,58,${0.62 * full})`)
  g.globalAlpha = 1; g.fillStyle = deep; g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = 'round'
  for (let i = 0; i < STREAKS; i++) {
    // Each begins as a point far ahead and is drawn out into a line as it passes.
    const u = (clock * (0.75 + 0.6 * wild(i)) + wild(i + 200)) % 1, a = wild(i + 400) * Math.PI * 2, r = (0.05 + u ** 2.6 * 1.15) * far, long = (0.02 + u ** 2 * 0.34) * far, x = Math.cos(a), y = Math.sin(a)
    g.globalAlpha = full * smooth(0, 0.2, u) * (0.25 + 0.55 * wild(i + 600))
    g.strokeStyle = i % 4 === 0 ? '#ffffff' : x < 0 ? '#ffd98a' : '#c9a2ff'; g.lineWidth = 0.6 + u * u * 5 * (0.4 + wild(i + 800))
    g.beginPath(); g.moveTo(X + x * r, Y + y * r); g.lineTo(X + x * (r + long), Y + y * (r + long)); g.stroke()
  }
  g.globalCompositeOperation = 'source-over'
  for (let i = 0; i < TILES; i++) {
    // Squares of the board, ivory and midnight, turning as they fly past.
    const u = (clock * 0.55 + wild(i + 31)) % 1, a = wild(i + 77) * Math.PI * 2, r = (0.06 + u ** 2.4 * 1.2) * far, s = (0.006 + u ** 2.4 * 0.13) * far * (0.6 + wild(i + 5)), turn = clock * (1 + 2 * wild(i + 9)) + i, flat = Math.cos(clock * 2.3 + i * 1.9)
    g.save(); g.translate(X + Math.cos(a) * r, Y + Math.sin(a) * r); g.rotate(turn); g.scale(1, 0.25 + 0.75 * Math.abs(flat))
    g.globalAlpha = full * smooth(0.02, 0.25, u); g.fillStyle = i % 2 ? '#2c1a58' : '#fff3da'; g.fillRect(-s / 2, -s / 2, s, s)
    g.lineWidth = Math.max(0.5, s * 0.05); g.strokeStyle = '#ffcf6a'; g.strokeRect(-s / 2, -s / 2, s, s); g.restore()
  }
  // The light they fly into.
  g.globalAlpha = 1
  const beat = 1 + 0.05 * Math.sin(clock * 9), wide = far * (0.62 + 0.75 * (1 - smooth(0, 0.8, t)) ** 2) * beat, sun = g.createRadialGradient(X, Y, 0, X, Y, wide)
  sun.addColorStop(0, `rgba(255,253,244,${full})`); sun.addColorStop(0.22, `rgba(255,246,224,${0.92 * full})`); sun.addColorStop(0.55, `rgba(255,232,196,${0.4 * full})`); sun.addColorStop(1, 'rgba(255,226,190,0)')
  g.fillStyle = sun; g.fillRect(0, 0, W, H)
  if (!opened) return
  // It tears open from the middle, with a burning edge.
  const r = far * (0.02 + 1.35 * k ** 2.1), soft = far * (0.05 + 0.2 * k), hole = g.createRadialGradient(X, Y, Math.max(0, r - soft * 0.4), X, Y, r + soft)
  hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(0.45, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)')
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = hole; g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  const rim = g.createRadialGradient(X, Y, Math.max(0, r - soft * 0.6), X, Y, r + soft * 2.2), glow = (1 - k * k) * 0.95
  rim.addColorStop(0, 'rgba(255,220,150,0)'); rim.addColorStop(0.3, `rgba(255,240,205,${glow})`); rim.addColorStop(1, 'rgba(190,130,255,0)')
  g.fillStyle = rim; g.fillRect(0, 0, W, H)
}
function end() {
  cancelAnimationFrame(frame); canvas?.remove(); canvas = null; opened = began = 0
  const all = done; done = []; for (const f of all) f()
}

/** The light takes over. `seconds` is how long it takes to fill the picture. */
export function breach(side: 'w' | 'b', seconds = 0.7) {
  if (canvas) return
  own = side === 'w' ? 1 : -1; swell = seconds; clock = 0; opened = 0
  canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true')
  // Half the size is enough for light, and small graphics cards have less to fill.
  canvas.width = Math.ceil(innerWidth / 2); canvas.height = Math.ceil(innerHeight / 2)
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '30', pointerEvents: 'none' })
  play('tunnel', { at: RUSH })
  document.body.append(canvas); began = last = performance.now(); frame = requestAnimationFrame(draw)
}
/** When it may open: at the height of its sound. */
export const ripe = () => (canvas ? began + RUSH * 1000 : 0)
/** Tears it open. Resolves when nothing is left of it. */
export function unbreach() {
  if (!canvas) return Promise.resolve()
  opened ||= performance.now()
  return new Promise<void>((f) => done.push(f))
}
