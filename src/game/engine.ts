/**
 * The computer opponent: a small alpha-beta chess engine on a 0x88 board.
 * It only chooses moves. chess.js (see rules.ts) stays the judge of legality.
 */
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6
const CODE: Record<string, number> = { p: P, n: N, b: B, r: R, q: Q, k: K }
const VALUE = [0, 100, 320, 330, 500, 900, 0]

// Middlegame piece-square tables, White's view, a8 first.
const PST: number[][] = [
  [],
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
]
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]

const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33]
const DIAG = [-17, -15, 15, 17]
const ORTH = [-16, -1, 1, 16]
const ALL = [...DIAG, ...ORTH]
// Castling rights: 1 = K, 2 = Q, 4 = k, 8 = q. Index 0 is a8, 0x70 is a1.
const RIGHTS = new Uint8Array(128).fill(15)
RIGHTS[0x74] = 12; RIGHTS[0x77] = 14; RIGHTS[0x70] = 13
RIGHTS[0x04] = 3; RIGHTS[0x07] = 11; RIGHTS[0x00] = 7

// Zobrist keys: two 32-bit halves joined into one exact 53-bit number key.
let seed = 0x9e3779b9
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return t ^ (t >>> 14)
}
const table = (n: number) => Int32Array.from({ length: n }, rnd)
const Z1 = table(13 * 128), Z2 = table(13 * 128)
const ZC1 = table(16), ZC2 = table(16), ZE1 = table(128), ZE2 = table(128)
const ZT1 = rnd(), ZT2 = rnd()

/** from | to << 7 | promotion << 14 | flag << 17 (1 en passant, 2 castling, 3 double push) */
type Move = number
const mk = (f: number, t: number, promo = 0, flag = 0): Move => f | (t << 7) | (promo << 14) | (flag << 17)
const name = (s: number) => 'abcdefgh'[s & 7] + (8 - (s >> 4))
const index = (s: string) => ((8 - +s[1]) << 4) | (s.charCodeAt(0) - 97)
export const toUci = (m: Move) => name(m & 127) + name((m >> 7) & 127) + ['', '', 'n', 'b', 'r', 'q'][(m >> 14) & 7]

interface Undo { move: Move; captured: number; castling: number; ep: number; half: number; h1: number; h2: number }

const TIMEOUT = Symbol('timeout')
const MATE = 30000

export class Engine {
  board = new Int8Array(128)
  side = 1
  castling = 0
  ep = -1
  half = 0
  kings = [0, 0] // white, black
  h1 = 0
  h2 = 0
  stack: Undo[] = []
  keys: number[] = []
  nodes = 0
  private deadline = 0
  private tt = new Map<number, { d: number; s: number; f: number; m: Move }>()
  private killers: Move[] = []
  private history = new Int32Array(128 * 128)

  constructor(fen: string) {
    const [rows, side, castling, ep, half] = fen.split(' ')
    rows.split('/').forEach((row, r) => {
      let f = 0
      for (const c of row) {
        if (c >= '1' && c <= '8') f += +c
        else this.put((r << 4) | f++, CODE[c.toLowerCase()] * (c < 'a' ? 1 : -1))
      }
    })
    this.side = side === 'w' ? 1 : -1
    for (const c of castling) this.castling |= { K: 1, Q: 2, k: 4, q: 8 }[c] ?? 0
    this.ep = ep === '-' ? -1 : index(ep)
    this.half = +half || 0
    if (this.side < 0) this.toggleSide()
    this.h1 ^= ZC1[this.castling]; this.h2 ^= ZC2[this.castling]
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep]; this.h2 ^= ZE2[this.ep] }
    this.keys.push(this.key())
  }

  private toggleSide() { this.h1 ^= ZT1; this.h2 ^= ZT2 }
  private key() { return (this.h1 >>> 0) * 0x200000 + ((this.h2 >>> 0) & 0x1fffff) }
  private put(s: number, p: number) {
    const old = this.board[s]
    if (old) { this.h1 ^= Z1[(old + 6) * 128 + s]; this.h2 ^= Z2[(old + 6) * 128 + s] }
    this.board[s] = p
    if (p) {
      this.h1 ^= Z1[(p + 6) * 128 + s]; this.h2 ^= Z2[(p + 6) * 128 + s]
      if (p === K) this.kings[0] = s
      else if (p === -K) this.kings[1] = s
    }
  }

  attacked(s: number, by: number) {
    const b = this.board
    for (const d of [15, 17]) { const o = s + d * by; if (!(o & 0x88) && b[o] === P * by) return true }
    for (const d of KNIGHT) { const o = s + d; if (!(o & 0x88) && b[o] === N * by) return true }
    for (let i = 0; i < 8; i++) {
      const d = ALL[i], slider = i < 4 ? B : R
      let o = s + d
      if (o & 0x88) continue
      if (b[o] === K * by) return true
      while (!(o & 0x88)) {
        const p = b[o] * by
        if (p) { if (p === slider || p === Q) return true; break }
        o += d
      }
    }
    return false
  }
  inCheck(side = this.side) { return this.attacked(this.kings[side > 0 ? 0 : 1], -side) }

  /** Pseudo-legal moves; make() rejects the ones that leave the king in check. */
  generate(noisy = false): Move[] {
    const out: Move[] = [], b = this.board, side = this.side
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = b[s] * side
      if (p <= 0) continue
      if (p === P) {
        const dir = -16 * side, last = side > 0 ? 0 : 7, start = side > 0 ? 6 : 1
        const add = (t: number, flag = 0) => {
          if (t >> 4 === last) for (const q of noisy ? [Q] : [Q, R, B, N]) out.push(mk(s, t, q))
          else out.push(mk(s, t, 0, flag))
        }
        const one = s + dir
        if (!b[one] && (!noisy || one >> 4 === last)) {
          add(one)
          if (!noisy && s >> 4 === start && !b[one + dir]) out.push(mk(s, one + dir, 0, 3))
        }
        for (const d of [dir - 1, dir + 1]) {
          const t = s + d
          if (t & 0x88) continue
          if (b[t] * side < 0) add(t)
          else if (t === this.ep) out.push(mk(s, t, 0, 1))
        }
      } else {
        const dirs = p === N ? KNIGHT : p === B ? DIAG : p === R ? ORTH : ALL
        for (const d of dirs) {
          let t = s + d
          while (!(t & 0x88)) {
            const o = b[t] * side
            if (o > 0) break
            if (o < 0 || !noisy) out.push(mk(s, t))
            if (o || p === N || p === K) break
            t += d
          }
        }
        if (p === K && !noisy) {
          const [k, q] = side > 0 ? [1, 2] : [4, 8]
          if (this.castling & (k | q) && !this.attacked(s, -side)) {
            if (this.castling & k && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, -side)) out.push(mk(s, s + 2, 0, 2))
            if (this.castling & q && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, -side)) out.push(mk(s, s - 2, 0, 2))
          }
        }
      }
    }
    return out
  }

  make(m: Move): boolean {
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = m >> 17
    const { side, board: b } = this
    const p = b[from]
    this.stack.push({ move: m, captured: b[to], castling: this.castling, ep: this.ep, half: this.half, h1: this.h1, h2: this.h2 })
    this.half = b[to] || Math.abs(p) === P ? 0 : this.half + 1
    this.put(from, 0)
    this.put(to, promo ? promo * side : p)
    if (flag === 1) this.put(to + 16 * side, 0)
    if (flag === 2) {
      const short = to > from
      this.put(short ? to + 1 : to - 2, 0)
      this.put(short ? to - 1 : to + 1, R * side)
    }
    this.h1 ^= ZC1[this.castling]; this.h2 ^= ZC2[this.castling]
    this.castling &= RIGHTS[from] & RIGHTS[to]
    this.h1 ^= ZC1[this.castling]; this.h2 ^= ZC2[this.castling]
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep]; this.h2 ^= ZE2[this.ep] }
    this.ep = -1
    if (flag === 3) {
      // Only record en passant when an enemy pawn could use it, so repetitions compare correctly.
      const l = b[to - 1], r = b[to + 1]
      if ((!((to - 1) & 0x88) && l === -P * side) || (!((to + 1) & 0x88) && r === -P * side)) this.ep = from - 16 * side
    }
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep]; this.h2 ^= ZE2[this.ep] }
    this.side = -side
    this.toggleSide()
    this.keys.push(this.key())
    if (this.inCheck(side)) { this.unmake(); return false }
    return true
  }

  unmake() {
    const u = this.stack.pop()!
    this.keys.pop()
    const m = u.move, from = m & 127, to = (m >> 7) & 127, flag = m >> 17
    this.side = -this.side
    const side = this.side
    this.put(from, (m >> 14) & 7 ? P * side : this.board[to])
    this.put(to, u.captured)
    if (flag === 1) this.put(to + 16 * side, -P * side)
    if (flag === 2) {
      const short = to > from
      this.put(short ? to + 1 : to - 2, R * side)
      this.put(short ? to - 1 : to + 1, 0)
    }
    this.castling = u.castling; this.ep = u.ep; this.half = u.half; this.h1 = u.h1; this.h2 = u.h2
  }

  legal(): Move[] {
    return this.generate().filter((m) => this.make(m) && (this.unmake(), true))
  }

  play(uci: string) {
    const m = this.legal().find((x) => toUci(x) === uci)
    if (m === undefined) throw new Error(`Illegal move ${uci}`)
    this.make(m)
  }

  perft(depth: number): number {
    if (!depth) return 1
    let n = 0
    for (const m of this.generate()) if (this.make(m)) { n += this.perft(depth - 1); this.unmake() }
    return n
  }

  /** Centipawns, from the side to move. */
  evaluate(): number {
    let score = 0, heavy = 0, bishopsW = 0, bishopsB = 0
    const b = this.board
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue }
      const p = b[s]
      if (!p) continue
      const a = Math.abs(p)
      if (a > P && a < K) heavy += VALUE[a]
      if (a === K) continue
      const i = p > 0 ? (s >> 4) * 8 + (s & 7) : (7 - (s >> 4)) * 8 + (s & 7)
      score += Math.sign(p) * (VALUE[a] + PST[a][i])
      if (a === B) p > 0 ? bishopsW++ : bishopsB++
    }
    if (bishopsW > 1) score += 30
    if (bishopsB > 1) score -= 30
    const t = Math.min(1, heavy / 5000)
    const [w, k] = this.kings
    const wi = (w >> 4) * 8 + (w & 7), bi = (7 - (k >> 4)) * 8 + (k & 7)
    score += t * (PST[K][wi] - PST[K][bi]) + (1 - t) * (KING_END[wi] - KING_END[bi])
    // When clearly ahead in an endgame, drive the enemy king to the edge.
    if (t < 0.35 && Math.abs(score) > 300) {
      const loser = score > 0 ? k : w
      const edge = Math.abs((loser & 7) - 3.5) + Math.abs((loser >> 4) - 3.5)
      const near = Math.abs((w & 7) - (k & 7)) + Math.abs((w >> 4) - (k >> 4))
      score += Math.sign(score) * (edge * 10 - near * 6)
    }
    return Math.round(score) * this.side
  }

  private drawn() {
    if (this.half >= 100) return true
    const k = this.keys, now = k[k.length - 1]
    for (let i = k.length - 3; i >= 0 && i >= k.length - 1 - this.half; i -= 2) if (k[i] === now) return true
    return false
  }
  private order(moves: Move[], best: Move, ply: number) {
    const b = this.board
    const score = (m: Move) => {
      if (m === best) return 1e9
      const victim = Math.abs(b[(m >> 7) & 127])
      if (victim) return 1e8 + victim * 100 - Math.abs(b[m & 127])
      if ((m >> 14) & 7) return 9e7
      if (this.killers[ply] === m) return 8e7
      return this.history[(m & 127) * 128 + ((m >> 7) & 127)]
    }
    return moves.map((m) => [score(m), m]).sort((x, y) => y[0] - x[0]).map((x) => x[1])
  }
  private tick() {
    if ((++this.nodes & 1023) === 0 && performance.now() > this.deadline) throw TIMEOUT
  }

  private quiesce(alpha: number, beta: number): number {
    this.tick()
    const stand = this.evaluate()
    if (stand >= beta) return stand
    if (stand > alpha) alpha = stand
    let best = stand
    for (const m of this.order(this.generate(true), 0, 0)) {
      if (stand + VALUE[Math.abs(this.board[(m >> 7) & 127])] + 200 + ((m >> 14) & 7 ? 800 : 0) < alpha) continue
      if (!this.make(m)) continue
      const s = -this.quiesce(-beta, -alpha)
      this.unmake()
      if (s > best) best = s
      if (s > alpha) alpha = s
      if (alpha >= beta) break
    }
    return best
  }

  private search(depth: number, alpha: number, beta: number, ply: number): number {
    this.tick()
    if (ply && this.drawn()) return 0
    const check = this.inCheck()
    if (check) depth++
    if (depth <= 0) return this.quiesce(alpha, beta)
    const key = this.key(), hit = this.tt.get(key)
    if (hit && ply && hit.d >= depth && Math.abs(hit.s) < MATE - 200) {
      if (hit.f === 0 || (hit.f === 1 && hit.s >= beta) || (hit.f === 2 && hit.s <= alpha)) return hit.s
    }
    const a0 = alpha
    let best = -Infinity, bestMove = 0, count = 0
    for (const m of this.order(this.generate(), hit?.m ?? 0, ply)) {
      const quiet = !this.board[(m >> 7) & 127] && !((m >> 14) & 7)
      if (!this.make(m)) continue
      count++
      let s: number
      if (count === 1) s = -this.search(depth - 1, -beta, -alpha, ply + 1)
      else {
        const reduce = quiet && !check && depth > 2 && count > 4 ? 1 : 0
        s = -this.search(depth - 1 - reduce, -alpha - 1, -alpha, ply + 1)
        if (s > alpha && (reduce || s < beta)) s = -this.search(depth - 1, -beta, -alpha, ply + 1)
      }
      this.unmake()
      if (s > best) { best = s; bestMove = m }
      if (s > alpha) alpha = s
      if (alpha >= beta) {
        if (quiet) { this.killers[ply] = m; this.history[(m & 127) * 128 + ((m >> 7) & 127)] += depth * depth }
        break
      }
    }
    if (!count) return check ? -MATE + ply : 0
    if (this.tt.size > 400000) this.tt.clear()
    this.tt.set(key, { d: depth, s: best, f: best >= beta ? 1 : best <= a0 ? 2 : 0, m: bestMove })
    return best
  }

  /**
   * Iterative deepening. `noise` (centipawns) blurs the choice between root
   * moves, which is how the easier levels make human-sized mistakes.
   */
  think({ depth, ms, noise = 0 }: { depth: number; ms: number; noise?: number }) {
    this.deadline = performance.now() + ms
    let moves = this.legal()
    if (!moves.length) return null
    let best = moves[0], score = 0
    const base = this.stack.length
    try {
      for (let d = 1; d <= depth; d++) {
        const scored: [number, Move][] = []
        let alpha = -Infinity
        for (const m of moves) {
          this.make(m)
          const s = -this.search(d - 1, noise ? -Infinity : -Infinity, noise ? Infinity : -alpha, 1)
          this.unmake()
          scored.push([s, m])
          if (s > alpha) alpha = s
        }
        scored.sort((x, y) => y[0] - x[0])
        moves = scored.map((x) => x[1])
        const pick = noise ? scored.map(([s, m]) => [s + Math.random() * noise, m]).sort((x, y) => y[0] - x[0])[0] : scored[0]
        best = pick[1]; score = scored[0][0]
        if (Math.abs(score) > MATE - 200) break
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e
      while (this.stack.length > base) this.unmake()
    }
    return { move: toUci(best), score }
  }
}
