import type { ClientMessage, Clock, MatchState, ServerMessage, TimeControl } from './protocol'
import type { Color } from './rules'

/**
 * Where the match server is. A web build served by that server needs nothing;
 * a mobile app or a separately hosted page sets VITE_SERVER_URL (wss://...).
 */
const SERVER = import.meta.env.VITE_SERVER_URL as string | undefined
export const ONLINE_READY = import.meta.env.VITE_ONLINE !== 'off'
const address = () => SERVER ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

const BEAT = 5000
/** Silence for this long means the line is dead, even if the browser has not noticed. */
const DEAD = 12_000

/** This tab's own ticket, or the one an earlier tab in this browser left behind. */
const ticket = {
  get(code: string): { token?: string; fresh: boolean } {
    try {
      const own = sessionStorage.getItem('seat:' + code)
      return { token: own ?? localStorage.getItem('seat:' + code) ?? undefined, fresh: !own }
    } catch { return { fresh: true } }
  },
  set(code: string, token: string) {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('seat:') && k !== 'seat:' + code) localStorage.removeItem(k)
      sessionStorage.setItem('seat:' + code, token)
      localStorage.setItem('seat:' + code, token)
    } catch { /* private mode */ }
  },
}

interface Handlers {
  joined(code: string): void
  /** The full match, sent after joining, reconnecting, or when something other than a move changes. */
  state(s: MatchState): void
  moved(u: string, n: number, clock?: Clock): void
  delay(mine: number, friend: number | null): void
  lost(): void
  failed(message: string): void
}

/** One lasting connection to the match server, which repairs itself. */
export class Online {
  private socket: WebSocket | null = null
  private closed = false
  private tries = 0
  private heard = 0
  private rtt: number | undefined
  private retry: ReturnType<typeof setTimeout> | undefined
  private beat: ReturnType<typeof setInterval>
  private code: string | null
  private on: Handlers
  private wish: { side?: Color; time?: TimeControl }

  /** `wish` is what a new match should be like. Only the 2D board asks for anything. */
  constructor(code: string | null, on: Handlers, wish: { side?: Color; time?: TimeControl } = {}) {
    this.code = code
    this.wish = wish
    this.on = on
    this.beat = setInterval(() => this.check(), BEAT)
    addEventListener('online', this.now)
    document.addEventListener('visibilitychange', this.now)
    this.open()
  }

  /** Back on the network or back on this tab: do not wait for the next try. */
  private now = () => {
    if (this.closed || document.hidden) return
    if (this.socket) this.check()
    else { clearTimeout(this.retry); this.open() }
  }
  private check() {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    if (performance.now() - this.heard > DEAD && !document.hidden) return this.drop(this.socket)
    this.send({ t: 'ping', at: performance.now(), rtt: this.rtt })
  }

  private open() {
    const ws = (this.socket = new WebSocket(address()))
    ws.onopen = () => {
      this.heard = performance.now()
      this.send(this.code ? { t: 'join', code: this.code, ...ticket.get(this.code) } : { t: 'create', ...this.wish })
      this.check()
    }
    ws.onmessage = ({ data }) => {
      if (ws !== this.socket) return
      this.heard = performance.now()
      const m = JSON.parse(data) as ServerMessage
      if (m.t === 'moved') this.on.moved(m.u, m.n, m.clock)
      else if (m.t === 'state') this.on.state(m.state)
      else if (m.t === 'pong') {
        const trip = this.heard - m.at
        this.rtt = this.rtt === undefined ? trip : this.rtt * 0.6 + trip * 0.4
        this.on.delay(Math.round(this.rtt), m.friendRtt)
      } else if (m.t === 'joined') {
        this.tries = 0
        this.code = m.code
        ticket.set(m.code, m.token)
        this.on.joined(m.code)
      } else if (m.t === 'error' && m.code !== 'bad-message') {
        // A busy server is worth another try; the other answers will not change.
        if (m.code === 'busy' && this.code) return this.drop(ws)
        this.close()
        this.on.failed(m.message)
      }
    }
    ws.onclose = (e) => {
      if (ws !== this.socket || this.closed) return
      if (e.code === 4000) { this.close(); return this.on.failed('This match is open in another tab.') }
      this.drop(ws)
    }
  }

  /** Lets go of a broken connection and tries again, waiting longer each time. */
  private drop(ws: WebSocket) {
    this.socket = null
    ws.close()
    if (!this.code && this.tries >= 3) { this.close(); return this.on.failed('The match server can’t be reached. Check your connection and try again.') }
    this.on.lost()
    const wait = Math.min(15_000, 400 * 2 ** this.tries++)
    clearTimeout(this.retry)
    this.retry = setTimeout(() => { if (!this.closed) this.open() }, wait * (0.7 + Math.random() * 0.6))
  }

  send(m: ClientMessage) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)) }
  close() {
    this.closed = true
    clearInterval(this.beat)
    clearTimeout(this.retry)
    removeEventListener('online', this.now)
    document.removeEventListener('visibilitychange', this.now)
    this.socket?.close()
  }
}
