import { EventEmitter } from 'node:events'
import { Redis } from 'ioredis'
import type { Clock, TimeControl } from '../src/game/protocol.ts'
import type { Result } from '../src/game/rules.ts'

export interface Seat {
  wins: number
  /** The connection now holding this seat, and when its server last vouched for it. */
  conn: string | null
  seen: number
  rtt: number | null
  left: boolean
}
/** Everything about one match. Plain JSON, so any server can pick it up. */
export interface MatchRecord {
  code: string
  version: number
  round: number
  /** Which seat has White this round. */
  white: 0 | 1
  moves: string[]
  result: Result | null
  asked: 0 | 1 | null
  seats: Seat[]
  touched: number
  /** Only matches of the 2D board have these. `since` is when the clock of the side to move started. */
  offer?: 0 | 1 | null
  draws?: number
  time?: TimeControl
  clock?: Clock
  since?: number | null
}
export type MatchEvent = { k: 'move'; u: string; n: number; clock?: Clock } | { k: 'sync' } | { k: 'took'; seat: number; conn: string }

/** Where live matches are kept. Each match is its own record and its own channel. */
export interface Store {
  create(m: MatchRecord): Promise<boolean>
  read(code: string): Promise<MatchRecord | null>
  /** Applies `change` to the newest record. If it returns false nothing is saved and the answer is null. */
  update(code: string, change: (m: MatchRecord) => boolean): Promise<MatchRecord | null>
  publish(code: string, e: MatchEvent): void
  /** Returns a function that stops listening. */
  listen(code: string, on: (e: MatchEvent) => void): Promise<() => void>
  /** Runs in the background and never delays a move. */
  saveResult(row: object): void
  close(): Promise<void>
}

export class MemoryStore implements Store {
  matches = new Map<string, MatchRecord>()
  results: object[] = []
  private bus = new EventEmitter().setMaxListeners(0)
  private readonly max: number
  constructor(max = 5000) { this.max = max }

  async create(m: MatchRecord) {
    if (this.matches.size >= this.max || this.matches.has(m.code)) return false
    this.matches.set(m.code, m)
    return true
  }
  async read(code: string) { return this.matches.get(code) ?? null }
  async update(code: string, change: (m: MatchRecord) => boolean) {
    const m = this.matches.get(code)
    if (!m || !change(m)) return null
    m.version++
    m.touched = Date.now()
    return m
  }
  publish(code: string, e: MatchEvent) { this.bus.emit(code, e) }
  async listen(code: string, on: (e: MatchEvent) => void) { this.bus.on(code, on); return () => { this.bus.off(code, on) } }
  saveResult(row: object) { this.results.push(row); if (this.results.length > 1000) this.results.shift() }
  async close() {}
  /** Forgets matches that nobody has touched for 6 hours, or 20 minutes if no friend came. */
  sweep(now = Date.now()) {
    for (const [code, m] of this.matches) if (now - m.touched > (m.seats.length === 2 ? 21_600_000 : 1_200_000)) this.matches.delete(code)
  }
}

const TTL = 21_600 // seconds
// Saves only if nobody else changed the match in between.
const SWAP = `local cur = redis.call('GET', KEYS[1])
if not cur then return -1 end
if cjson.decode(cur).version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`

/** Shares matches between servers, and keeps them when a server restarts. */
export class RedisStore implements Store {
  private db: Redis
  private sub: Redis
  private channels = new Map<string, Set<(e: MatchEvent) => void>>()

  constructor(url: string) {
    this.db = new Redis(url, { maxRetriesPerRequest: 3 })
    this.sub = this.db.duplicate()
    for (const c of [this.db, this.sub]) c.on('error', (e) => console.error('Redis:', e.message))
    this.sub.on('message', (channel, text) => { for (const on of this.channels.get(channel) ?? []) on(JSON.parse(text)) })
  }
  async create(m: MatchRecord) { return (await this.db.set('match:' + m.code, JSON.stringify(m), 'EX', TTL, 'NX')) === 'OK' }
  async read(code: string) { const t = await this.db.get('match:' + code); return t ? (JSON.parse(t) as MatchRecord) : null }
  async update(code: string, change: (m: MatchRecord) => boolean) {
    for (let tries = 0; tries < 8; tries++) {
      const m = await this.read(code)
      if (!m) return null
      const before = m.version
      if (!change(m)) return null
      m.version++
      m.touched = Date.now()
      const saved = await this.db.eval(SWAP, 1, 'match:' + code, before, JSON.stringify(m), TTL)
      if (saved === 1) return m
      if (saved === -1) return null
    }
    throw new Error(`Match ${code} is too busy`)
  }
  publish(code: string, e: MatchEvent) { this.db.publish('room:' + code, JSON.stringify(e)).catch(() => {}) }
  async listen(code: string, on: (e: MatchEvent) => void) {
    const channel = 'room:' + code
    const set = this.channels.get(channel) ?? new Set()
    this.channels.set(channel, set.add(on))
    if (set.size === 1) await this.sub.subscribe(channel)
    return () => { set.delete(on); if (!set.size && this.channels.get(channel) === set) { this.channels.delete(channel); this.sub.unsubscribe(channel).catch(() => {}) } }
  }
  saveResult(row: object) { this.db.pipeline().lpush('results', JSON.stringify(row)).ltrim('results', 0, 4999).exec().catch(() => {}) }
  async close() { await Promise.allSettled([this.db.quit(), this.sub.quit()]) }
}
