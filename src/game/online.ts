import type { ClientMessage, MatchState, ServerMessage } from './protocol'

/**
 * Where the match server is. A web build served by that server needs nothing;
 * a mobile app or a separately hosted page sets VITE_SERVER_URL (wss://...).
 */
const SERVER = import.meta.env.VITE_SERVER_URL as string | undefined
export const ONLINE_READY = import.meta.env.VITE_ONLINE !== 'off'
const address = () => SERVER ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

const seat = {
  get: (code: string) => { try { return sessionStorage.getItem('seat:' + code) ?? undefined } catch { return undefined } },
  set: (code: string, token: string) => { try { sessionStorage.setItem('seat:' + code, token) } catch { /* private mode */ } },
}

interface Handlers {
  joined(code: string): void
  /** `fresh` is true for the first state after connecting or reconnecting. */
  state(s: MatchState, fresh: boolean): void
  lost(): void
  failed(message: string): void
}

export class Online {
  private socket: WebSocket | null = null
  private closed = false
  private tries = 0
  private fresh = true
  private code: string | null
  private on: Handlers

  constructor(code: string | null, on: Handlers) {
    this.code = code
    this.on = on
    this.open()
  }

  private open() {
    const ws = (this.socket = new WebSocket(address()))
    ws.onopen = () => {
      this.fresh = true
      this.send(this.code ? { t: 'join', code: this.code, token: seat.get(this.code) } : { t: 'create' })
    }
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data) as ServerMessage
      if (m.t === 'joined') {
        this.tries = 0
        this.code = m.code
        seat.set(m.code, m.token)
        this.on.joined(m.code)
      } else if (m.t === 'state') {
        this.on.state(m.state, this.fresh)
        this.fresh = false
      } else if (m.code !== 'bad-message') {
        this.close()
        this.on.failed(m.message)
      }
    }
    ws.onclose = (e) => {
      if (this.closed) return
      if (e.code === 4000) { this.closed = true; return this.on.failed('This match is open in another tab.') }
      if (!this.code && this.tries >= 2) { this.closed = true; return this.on.failed('The match server can’t be reached. Check your connection and try again.') }
      this.on.lost()
      setTimeout(() => { if (!this.closed) this.open() }, Math.min(8000, 500 * 2 ** this.tries++))
    }
  }

  send(m: ClientMessage) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m)) }
  close() { this.closed = true; this.socket?.close() }
}
