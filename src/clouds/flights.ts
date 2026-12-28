/**
 * The two flights through the clouds, drawn on a canvas of their own: `Dive`, whenever the story goes somewhere else,
 * and `Rush`, from the opening into the chess universe. They know nothing of the page, so they can be drawn beside
 * it (worker.ts): then the clouds keep moving however busy the page is with the place that comes next.
 */
type Surface = HTMLCanvasElement | OffscreenCanvas
type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type Order = { to: 0 | 1; at: boolean; still: boolean; id: number } | { begin: true; still: boolean } | { ready: true }
/** What a flight tells the page: how far it has come. */
export type News = { done: number } | { opened: true } | { over: true }
export interface Flight { size(w: number, h: number): void; tell(order: Order): void }

const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const sheet = (w: number, h: number): Surface => typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
const pen = (c: Surface) => c.getContext('2d') as Pen
const now = () => performance.now()

// ---------------------------------------------------------------- deeper into the story

/** Seconds that the clouds take to close or to open. */
export const COVER = 0.8
const CLOUDS = 16, STARS = 70, TINTS = ['#fff1e4', '#e7c9ff', '#b79cf2', '#ffc9d9']

function puff(tint: string) {
  const c = sheet(320, 220), g = pen(c)
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, d = 10 + (i % 10) * 11, x = 160 + Math.cos(a) * d, y = 114 + Math.sin(a) * d * 0.5, r = 26 + ((i * 7) % 28)
    const f = g.createRadialGradient(x, y - 7, 0, x, y, r)
    f.addColorStop(0, `${tint}80`); f.addColorStop(1, `${tint}00`)
    g.fillStyle = f; g.fillRect(0, 0, 320, 220)
  }
  return c
}

/** The flight deeper and deeper into the clouds. It simply flies on for as long as the next place takes to arrive. */
export class Dive implements Flight {
  private art = TINTS.map(puff)
  private want = 0; private now = 0; private last = 0; private clock = 0; private frame = 0
  private id = 0; private still = false
  constructor(private canvas: Surface, private say: (news: News) => void) {}
  size(w: number, h: number) { this.canvas.width = w; this.canvas.height = h; this.wake() }
  tell(o: Order) {
    if (!('to' in o)) return
    this.want = o.to; this.still = o.still; this.id = o.id
    if (o.at) this.now = o.to
    this.wake()
  }
  private wake() { if (!this.frame) { this.last = now(); this.frame = requestAnimationFrame(this.draw) } }
  private draw = (at: number) => {
    this.frame = 0
    const dt = Math.min(0.1, Math.max(0, (at - this.last) / 1000)); this.last = at
    this.now += Math.sign(this.want - this.now) * Math.min(Math.abs(this.want - this.now), dt / COVER)
    this.paint(dt)
    if (this.now === this.want) this.say({ done: this.id })
    if (this.now > 0 || this.want > 0) this.frame = requestAnimationFrame(this.draw)
  }
  private paint(dt: number) {
    const W = this.canvas.width, H = this.canvas.height, g = pen(this.canvas)
    if (this.now <= 0) return g.clearRect(0, 0, W, H)
    if (!this.still) this.clock += dt
    const size = Math.max(W, H), t = this.clock + 20
    // Clouds arrive from the middle and part again from the middle.
    const cover = smooth(0.15, 0.95, this.now), thick = smooth(0, 0.6, this.now)
    g.globalAlpha = 1; g.clearRect(0, 0, W, H)
    g.globalAlpha = cover
    const deep = g.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H * 0.48, size * 0.7)
    deep.addColorStop(0, '#ffe9c9'); deep.addColorStop(0.1, '#e9b9e6'); deep.addColorStop(0.34, '#8a66d0'); deep.addColorStop(0.72, '#3d2a80'); deep.addColorStop(1, '#1b1145')
    g.fillStyle = deep; g.fillRect(0, 0, W, H)
    const order = Array.from({ length: CLOUDS }, (_, i) => ({ i, u: (t * 0.2 + i * 0.618034) % 1 })).sort((a, b) => a.u - b.u)
    for (const { i, u } of order) {
      // Each one is a speck near the light at first and swells past an edge.
      const k = 0.07 + u ** 2.8 * 3.1, turn = i * 2.39996 + Math.floor(t * 0.2 + i * 0.618034) * 1.7, far = 0.04 + u ** 1.9 * 0.95
      g.globalAlpha = smooth(0, 0.22, u) * (1 - smooth(0.8, 1, u)) * thick * 0.95
      g.drawImage(this.art[i % 4], W / 2 + Math.cos(turn) * size * far - (size * k) / 2, H * 0.48 + Math.sin(turn) * size * far * 0.7 - size * k * 0.34, size * k, size * k * 0.69)
    }
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < STARS; i++) {
      const u = (t * (0.24 + (i % 5) * 0.03) + i * 0.7548) % 1, a = i * 2.39996, r = u ** 2.2 * 0.8 * size, x = W / 2 + Math.cos(a) * r, y = H * 0.48 + Math.sin(a) * r * 0.8, s = 0.6 + u * u * 5
      g.globalAlpha = Math.sin(u * Math.PI) * cover * (0.6 + 0.4 * Math.sin(t * 9 + i)); g.fillStyle = i % 3 ? '#ffe2a0' : '#ffffff'
      g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s * 0.5, y); g.lineTo(x, y + s * 2); g.lineTo(x - s * 0.5, y); g.closePath(); g.fill()
      g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x, y + s * 0.5); g.lineTo(x + s * 2, y); g.lineTo(x, y - s * 0.5); g.closePath(); g.fill()
    }
    g.globalCompositeOperation = 'source-over'
  }
}

// ---------------------------------------------------------------- out into the chess universe

const CLOSE = 1.1, CLEAR = 1.5

function tuft(tint: string) {
  const c = sheet(320, 200), g = pen(c)
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, d = 12 + (i % 9) * 11, x = 160 + Math.cos(a) * d, y = 104 + Math.sin(a) * d * 0.48, r = 28 + ((i * 7) % 24)
    const f = g.createRadialGradient(x, y - 5, 0, x, y, r)
    f.addColorStop(0, tint + '8c'); f.addColorStop(1, tint + '00')
    g.fillStyle = f; g.fillRect(0, 0, 320, 200)
  }
  return c
}

/** Clouds rush towards the viewer and close over the page, and part again once the universe is ready. */
export class Rush implements Flight {
  private art = ['#fffdf7', '#ffeeda', '#ffdfd6'].map(tuft)
  private began = 0; private opened = 0; private running = false; private still = false; private ready = false
  constructor(private canvas: Surface, private say: (news: News) => void) {}
  size(w: number, h: number) { this.canvas.width = w; this.canvas.height = h }
  tell(o: Order) {
    if ('ready' in o) this.ready = true
    if (!('begin' in o) || this.running) return
    this.running = true; this.still = o.still; this.opened = 0; this.began = now()
    requestAnimationFrame(this.draw)
  }
  private draw = (at: number) => {
    const t = (at - this.began) / 1000, g = pen(this.canvas), W = this.canvas.width, H = this.canvas.height
    if (!this.opened && t > CLOSE && this.ready) { this.opened = at; this.say({ opened: true }) }
    const out = this.opened ? (at - this.opened) / 1000 : 0
    g.clearRect(0, 0, W, H)
    if (this.opened && out > CLEAR) { this.running = false; return this.say({ over: true }) }
    requestAnimationFrame(this.draw)
    g.globalAlpha = smooth(this.still ? 0 : 0.35, CLOSE * 0.95, t) * (1 - smooth(0.1, CLEAR * 0.75, out))
    g.fillStyle = '#fff6e6'; g.fillRect(0, 0, W, H)
    if (this.still) return
    const size = Math.max(W, H)
    for (let i = 0; i < 14; i++) {
      // Each cloud starts far ahead near the middle and swells past one edge.
      const u = (t * 0.62 + i * 0.618) % 1, k = 0.12 + u ** 2.6 * 3.4, a = i * 2.4
      const x = W / 2 + Math.cos(a) * size * (0.08 + u * u * 0.95), y = H / 2 + Math.sin(a) * size * (0.05 + u * u * 0.62)
      g.globalAlpha = smooth(0, 0.25, u) * (1 - smooth(0.82, 1, u)) * smooth(0, 0.4, t) * (1 - smooth(0.35, CLEAR, out))
      g.drawImage(this.art[i % 3], x - size * k / 2, y - size * k * 0.31, size * k, size * k * 0.62)
    }
  }
}
export const FLIGHTS = { dive: Dive, rush: Rush }
