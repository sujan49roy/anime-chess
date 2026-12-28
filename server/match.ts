import { randomInt, randomUUID } from 'node:crypto'
import { Game, type Color, type Promotion, type Square } from '../src/game/rules.ts'
import type { ClientMessage, Clock, MatchState, ServerMessage, TimeControl } from '../src/game/protocol.ts'
import { Bucket, Buckets, type Tickets } from './limits.ts'
import type { MatchEvent, MatchRecord, Seat, Store } from './store.ts'

export interface Client { send(message: ServerMessage): void; close(reason: 'elsewhere' | 'flood'): void }

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I, O, 0 or 1
const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn]?)$/
/** A seat counts as present only while its server keeps vouching for it. */
const STALE = 50_000
const VACANT = 30_000

const seat = (conn: string): Seat => ({ wins: 0, conn, seen: Date.now(), rtt: null, left: false })
const here = (s?: Seat) => !!s?.conn && Date.now() - s.seen < STALE
const colorOf = (m: MatchRecord, i: number): Color => (m.white === i ? 'w' : 'b')

/** A time control that makes sense, or none. */
function timeOf(t: unknown): TimeControl | undefined {
  const { base, add } = (t ?? {}) as TimeControl
  return Number.isInteger(base) && Number.isInteger(add) && base >= 30 && base <= 10_800 && add >= 0 && add <= 180 ? { base, add } : undefined
}
/** What is left right now. The first move of each side is free, so both have time to arrive. */
function clockNow(m: MatchRecord): Clock | undefined {
  if (!m.clock) return undefined
  const turn: Color = m.moves.length % 2 ? 'b' : 'w'
  return m.since && !m.result ? { ...m.clock, [turn]: Math.max(0, m.clock[turn] - (Date.now() - m.since)) } : m.clock
}

export function stateFor(m: MatchRecord, i: number): MatchState {
  const friend = m.seats[1 - i]
  return {
    round: m.round, moves: m.moves, result: m.result, you: colorOf(m, i),
    status: !friend ? 'waiting' : m.result ? 'finished' : here(friend) && here(m.seats[i]) ? 'playing' : 'paused',
    asked: m.asked === null ? null : colorOf(m, m.asked),
    wins: { you: m.seats[i].wins, friend: friend?.wins ?? 0 }, friendStays: !friend?.left,
    offer: m.offer == null ? null : colorOf(m, m.offer), draws: m.draws ?? 0, time: m.time ?? null, clock: clockNow(m) ?? null,
  }
}

/** Runs matches. It holds no state that matters: that lives in the store, so any number of servers can share the work. */
export class Lobby {
  private readonly store: Store
  private readonly tickets: Tickets
  /** Replayed games, kept so a move does not replay the whole match. */
  private games = new Map<string, { round: number; game: Game }>()
  private sessions = new Set<{ beat(): void }>()
  private creates: Buckets
  private joins: Buckets

  /** `unlimited` lifts the per-address limits, for load tests that come from one machine. */
  constructor(store: Store, tickets: Tickets, unlimited = false) {
    this.store = store
    this.tickets = tickets
    this.creates = new Buckets(1 / 20, unlimited ? Infinity : 12)
    this.joins = new Buckets(1 / 2, unlimited ? Infinity : 30)
  }

  private game(m: MatchRecord): Game {
    let g = this.games.get(m.code)
    if (!g || g.round !== m.round || g.game.moves.length > m.moves.length || g.game.moves.at(-1) !== m.moves[g.game.moves.length - 1]) {
      g = { round: m.round, game: new Game() }
      this.games.set(m.code, g)
    }
    for (const u of m.moves.slice(g.game.moves.length)) play(g.game, u)
    return g.game
  }
  private finish(m: MatchRecord) {
    if (!m.result) return
    m.asked = m.offer = null
    if (!m.result.winner) m.draws = (m.draws ?? 0) + 1
    for (const [i, s] of m.seats.entries()) if (colorOf(m, i) === m.result.winner) s.wins++
  }
  private record(m: MatchRecord) {
    this.store.saveResult({ code: m.code, round: m.round, moves: m.moves.length, ...m.result, at: Date.now() })
  }
  private fresh(m: MatchRecord) {
    if (m.result) m.white = (1 - m.white) as 0 | 1
    m.round++
    m.moves = []
    m.result = m.asked = m.offer = null
    if (m.time) { m.clock = { w: m.time.base * 1000, b: m.time.base * 1000 }; m.since = null }
  }

  /** Vouches for every connected player, and tidies up. Call it every 20 seconds. */
  beat() {
    for (const s of this.sessions) s.beat()
    this.creates.sweep(); this.joins.sweep()
  }

  /** Handles one connection. Messages are taken strictly in order. */
  connect(client: Client, ip = 'local') {
    const conn = randomUUID(), { store } = this
    const actions = new Bucket(5, 12), pings = new Bucket(1, 6)
    let code: string | null = null, me = 0, stop: (() => void) | null = null, rtt: number | null = null, friendRtt: number | null = null
    let gone = false, queue: Promise<void> = Promise.resolve()

    const fail = (c: Extract<ServerMessage, { t: 'error' }>['code'], message: string) => client.send({ t: 'error', code: c, message })
    const sync = async () => {
      const m = code && (await store.read(code))
      if (!m || gone) return
      friendRtt = m.seats[1 - me]?.rtt ?? null
      client.send({ t: 'state', state: stateFor(m, me) })
    }
    const hear = (e: MatchEvent) => {
      if (gone) return
      if (e.k === 'move') client.send({ t: 'moved', u: e.u, n: e.n, clock: e.clock })
      else if (e.k === 'sync') void sync().catch(() => {})
      else if (e.seat === me && e.conn !== conn) { gone = true; client.close('elsewhere') }
    }
    const sit = async (c: string, i: number) => {
      code = c; me = i
      stop = await store.listen(c, hear)
      this.sessions.add(session)
      client.send({ t: 'joined', code: c, token: this.tickets.issue(c, i) })
      store.publish(c, { k: 'took', seat: i, conn })
      store.publish(c, { k: 'sync' })
    }
    const change = async (fn: (m: MatchRecord) => boolean) => {
      const m = await store.update(code!, fn)
      if (m) store.publish(code!, { k: 'sync' })
      return m
    }

    const session = {
      beat: () => {
        if (code && !gone) void store.update(code, (m) => { const s = m.seats[me]; if (s?.conn !== conn) return false; s.seen = Date.now(); s.rtt = rtt; return true })
          .then((m) => { if (m) friendRtt = m.seats[1 - me]?.rtt ?? null }).catch(() => {})
      },
    }

    const handle = async (raw: string) => {
      let m: ClientMessage
      try { m = JSON.parse(raw) } catch { return fail('bad-message', 'That message could not be read.') }
      if (!m || typeof m !== 'object') return fail('bad-message', 'That message could not be read.')
      if (m.t === 'ping') {
        if (!pings.take()) return
        if (typeof m.rtt === 'number' && m.rtt >= 0 && m.rtt < 60_000) rtt = Math.round(m.rtt)
        return client.send({ t: 'pong', at: Number(m.at) || 0, friendRtt })
      }
      if (!actions.take()) return client.close('flood')

      if (!code) {
        if (m.t === 'create') {
          if (!this.creates.take(ip)) return fail('slow-down', 'You have started many matches. Wait a minute and try again.')
          const time = timeOf(m.time), clock = time && { w: time.base * 1000, b: time.base * 1000 }, white = m.side === 'b' ? 1 : 0
          for (let tries = 0; tries < 5; tries++) {
            const c = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
            if (await store.create({ code: c, version: 0, round: 1, white, moves: [], result: null, asked: null, seats: [seat(conn)], touched: Date.now(), ...(time ? { time, clock, since: null } : {}) })) return sit(c, 0)
          }
          return fail('busy', 'The server is full. Try again in a few minutes.')
        }
        if (m.t !== 'join') return
        if (!this.joins.take(ip)) return fail('slow-down', 'Too many tries. Wait a minute and try again.')
        const c = String(m.code).toUpperCase().slice(0, 6), held = this.tickets.read(m.token, c), fresh = m.fresh === true
        let taken = -1
        const joined = await store.update(c, (r) => {
          const mine = held !== null && r.seats[held] ? held : -1
          if (mine >= 0 && !(fresh && here(r.seats[mine]) && r.seats.length < 2)) taken = mine
          else if (r.seats.length < 2) taken = r.seats.length
          // Someone who reopens the link in another browser has no ticket, so a seat left empty for a while is theirs to take.
          else taken = r.seats.findIndex((s) => !here(s) && Date.now() - s.seen > VACANT)
          if (taken < 0) return false
          const s = (r.seats[taken] ??= seat(conn))
          s.conn = conn; s.seen = Date.now(); s.left = false
          return true
        })
        if (joined) return sit(c, taken)
        return (await store.read(c))
          ? fail('full', 'Two players are already in this match. If one of them is you, try again in half a minute.')
          : fail('not-found', 'This match has ended or the link is wrong. Start a new match and send a new link.')
      }

      if (m.t === 'move') {
        // Duplicates and late arrivals carry an old move number and are answered with the true state.
        let ended = false, late = false
        const saved = typeof m.u === 'string' && (await store.update(code, (r) => {
          if (r.seats.length < 2 || r.result || m.n !== r.moves.length) return false
          const g = this.game(r)
          const mover = colorOf(r, me), left = clockNow(r)
          if (g.turn !== mover) return false
          if (left && left[mover] <= 0) { g.timeOut(mover); r.clock = left; r.since = null; r.result = g.result; this.finish(r); late = true; return true }
          if (!play(g, m.u)) return false
          if (left) { r.clock = r.since ? { ...left, [mover]: left[mover] + r.time!.add * 1000 } : left; r.since = r.moves.length ? Date.now() : null }
          if (r.offer === 1 - me) r.offer = null // moving on turns the offer down
          r.moves.push(m.u)
          r.asked = null
          r.result = g.result
          ended = !!g.result
          this.finish(r)
          return true
        }))
        if (!saved) return sync()
        if (late) { this.games.delete(code); this.record(saved); return store.publish(code, { k: 'sync' }) }
        store.publish(code, { k: 'move', u: m.u, n: m.n, clock: clockNow(saved) })
        if (ended) { this.record(saved); store.publish(code, { k: 'sync' }) }
      } else if (m.t === 'claim') {
        const done = await change((r) => {
          const g = this.game(r)
          if (r.result || !g.claim || g.turn !== colorOf(r, me)) return false
          r.result = { winner: null, by: g.claim }
          this.finish(r)
          return true
        })
        if (done) this.record(done)
      } else if (m.t === 'resign' || m.t === 'flag') {
        let refused = false
        const done = await change((r) => {
          if (r.result || r.seats.length < 2) return false
          const g = this.game(r), left = clockNow(r)
          if (m.t === 'resign') g.resign(colorOf(r, me))
          else if (left && left[g.turn] <= 0) g.timeOut(g.turn)
          else { refused = true; return false }
          if (left) { r.clock = left; r.since = null }
          r.result = g.result
          this.games.delete(r.code)
          this.finish(r)
          return true
        })
        if (done) this.record(done)
        else if (refused) await sync()
      } else if (m.t === 'draw') {
        let agreed = false
        const done = await change((r) => {
          if (r.result || r.seats.length < 2 || !r.moves.length || r.offer === me) return false
          if (r.offer == null) { r.offer = me as 0 | 1; return true }
          const left = clockNow(r)
          if (left) { r.clock = left; r.since = null }
          r.result = { winner: null, by: 'agreement' }
          this.finish(r)
          return agreed = true
        })
        if (done && agreed) this.record(done)
      } else if (m.t === 'no-draw') {
        await change((r) => { if (r.offer !== 1 - me) return false; r.offer = null; return true })
      } else if (m.t === 'restart') {
        await change((r) => {
          if (r.seats.length < 2 || r.asked === me) return false
          if (r.asked === null) r.asked = me as 0 | 1
          else this.fresh(r) // both asked
          return true
        })
      } else if (m.t === 'answer') {
        await change((r) => {
          if (r.asked === null || r.asked === me) return false
          if (m.yes === true) this.fresh(r)
          else r.asked = null
          return true
        })
      } else if (m.t === 'leave') {
        let resigned = false
        const done = await change((r) => {
          if (r.seats[me]?.conn !== conn) return false
          r.seats[me].left = true
          r.seats[me].conn = null
          if (!r.result && r.seats.length === 2 && r.moves.length) {
            const g = this.game(r)
            g.resign(colorOf(r, me))
            r.result = g.result
            this.games.delete(r.code)
            this.finish(r)
            resigned = true
          }
          return true
        })
        if (done && resigned) this.record(done)
      }
    }

    return {
      message: (raw: string) => {
        queue = queue.then(() => (gone ? undefined : handle(raw))).catch((e) => {
          console.error(e)
          fail('busy', 'The server had a problem. Reconnecting.')
        })
        return queue
      },
      close: () => {
        if (gone && !code) return queue
        queue = queue.then(async () => {
          const moved = gone
          gone = true
          stop?.()
          this.sessions.delete(session)
          if (code && !moved) await change((r) => { const s = r.seats[me]; if (s?.conn !== conn) return false; s.conn = null; s.seen = Date.now(); return true })
          // Drop the replayed game; it is rebuilt from the record if anyone comes back.
          if (code) this.games.delete(code)
        }).catch(() => {})
        return queue
      },
    }
  }
}

function play(g: Game, u: string) {
  const m = UCI.exec(u)
  return m ? g.move(m[1] as Square, m[2] as Square, (m[3] as Promotion) || undefined) : null
}
