import { createHmac, timingSafeEqual } from 'node:crypto'

/** Allows `rate` actions per second, with short bursts of up to `burst`. */
export class Bucket {
  private left: number
  private at = Date.now()
  private readonly rate: number
  private readonly burst: number
  constructor(rate: number, burst: number) { this.rate = rate; this.burst = this.left = burst }
  take(now = Date.now()) {
    this.left = Math.min(this.burst, this.left + ((now - this.at) / 1000) * this.rate)
    this.at = now
    if (this.left < 1) return false
    this.left--
    return true
  }
  get full() { return this.left + ((Date.now() - this.at) / 1000) * this.rate >= this.burst }
}

/** One bucket per key, such as an IP address. Idle buckets are dropped. */
export class Buckets {
  private all = new Map<string, Bucket>()
  private readonly rate: number
  private readonly burst: number
  constructor(rate: number, burst: number) { this.rate = rate; this.burst = burst }
  take(key: string) {
    let b = this.all.get(key)
    if (!b) this.all.set(key, (b = new Bucket(this.rate, this.burst)))
    return b.take()
  }
  sweep() { for (const [k, b] of this.all) if (b.full) this.all.delete(k) }
}

/** A signed ticket that proves who holds a seat. It lasts 24 hours and is renewed on every join. */
export class Tickets {
  private readonly secret: string
  constructor(secret: string) { this.secret = secret }
  private sign(body: string) { return createHmac('sha256', this.secret).update(body).digest('base64url') }
  issue(code: string, seat: number, now = Date.now()) {
    const body = `${code}.${seat}.${now + 86_400_000}`
    return `${body}.${this.sign(body)}`
  }
  /** The seat number, or null if the ticket is forged, expired or for another match. */
  read(ticket: unknown, code: string, now = Date.now()): 0 | 1 | null {
    if (typeof ticket !== 'string') return null
    const cut = ticket.lastIndexOf('.'), body = ticket.slice(0, cut)
    const given = Buffer.from(ticket.slice(cut + 1)), real = Buffer.from(this.sign(body))
    if (given.length !== real.length || !timingSafeEqual(given, real)) return null
    const [c, seat, until] = body.split('.')
    return c === code && +until > now && (seat === '0' || seat === '1') ? (+seat as 0 | 1) : null
  }
}
