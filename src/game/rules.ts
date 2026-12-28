import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'

export type { Color, PieceSymbol, Square }
export type Promotion = 'q' | 'r' | 'b' | 'n'

/** One physical piece. It keeps its id for the whole game, so the 3D model can follow it. */
export interface Piece { id: string; type: PieceSymbol; color: Color; square: Square | null }

export interface MoveEvent {
  id: string
  type: PieceSymbol
  from: Square
  to: Square
  captured?: string
  capturedOn?: Square
  rook?: { id: string; from: Square; to: Square }
  promotion?: Promotion
}

export type Ending =
  | 'checkmate' | 'stalemate' | 'dead position' | 'fivefold repetition' | '75-move rule'
  | 'repetition' | '50-move rule' | 'resignation' | 'agreement' | 'timeout'
export interface Result { winner: Color | null; by: Ending }

export const POINTS: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

const setup = (chess: Chess): Piece[] =>
  chess.board().flat().flatMap((p) => (p ? [{ id: p.color + p.square, type: p.type, color: p.color, square: p.square }] : []))

/** chess.js decides legality; this class adds the endings and claims it does not separate. */
export class Game {
  private chess: Chess
  private past: Piece[][] = []
  private seen = new Map<string, number>()
  pieces: Piece[]
  moves: string[] = []
  declared: Result | null = null
  readonly fen: string

  constructor(fen = START) {
    this.fen = fen
    this.chess = new Chess(fen)
    this.pieces = setup(this.chess)
    this.count(1)
  }

  private key() { return this.chess.fen().split(' ').slice(0, 4).join(' ') }
  private count(by: number) { const k = this.key(); this.seen.set(k, (this.seen.get(k) ?? 0) + by) }
  private get halfMoves() { return +this.chess.fen().split(' ')[4] }

  get turn(): Color { return this.chess.turn() }
  get inCheck() { return this.chess.inCheck() }
  /** The pieces that attack the king of the side to move. */
  get checkers(): Square[] { return this.inCheck ? this.chess.attackers(this.king(this.turn).square!, other(this.turn)) : [] }
  get repetitions() { return this.seen.get(this.key()) ?? 1 }
  /** The moves as players write them down, such as Nf3 or O-O. */
  get written() { return this.chess.history() }
  /** Where every piece stood after so many moves. */
  piecesAfter(moves: number) { return this.past[moves] ?? this.pieces }
  at(square: Square) { return this.pieces.find((p) => p.square === square) }
  king(color: Color) { return this.pieces.find((p) => p.type === 'k' && p.color === color)! }

  targets(square: Square): Square[] {
    if (this.result) return []
    return [...new Set(this.chess.moves({ square, verbose: true }).map((m) => m.to))]
  }
  needsPromotion(from: Square, to: Square) {
    return this.at(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
  }

  /** Plays a legal move and says what happened, or returns null and changes nothing. */
  move(from: Square, to: Square, promotion?: Promotion): MoveEvent | null {
    if (this.result || !this.targets(from).includes(to)) return null
    if (this.needsPromotion(from, to) && !promotion) return null
    const m = this.chess.move({ from, to, promotion })
    this.past.push(this.pieces)
    const mover = this.at(from)!
    const event: MoveEvent = { id: mover.id, type: mover.type, from, to }
    const capturedOn = m.isEnPassant() ? ((to[0] + from[1]) as Square) : to
    const victim = m.captured ? this.at(capturedOn) : undefined
    if (victim) { event.captured = victim.id; event.capturedOn = capturedOn }
    if (m.isKingsideCastle() || m.isQueensideCastle()) {
      const [a, b] = m.isKingsideCastle() ? ['h', 'f'] : ['a', 'd']
      const rf = (a + from[1]) as Square
      event.rook = { id: this.at(rf)!.id, from: rf, to: (b + from[1]) as Square }
    }
    if (m.promotion) event.promotion = m.promotion as Promotion
    this.pieces = this.pieces.map((p) => {
      if (p === victim) return { ...p, square: null }
      if (p === mover) return { ...p, square: to, type: m.promotion ?? p.type }
      if (p.id === event.rook?.id) return { ...p, square: event.rook.to }
      return p
    })
    this.moves.push(from + to + (m.promotion ?? ''))
    this.count(1)
    return event
  }

  undo() {
    const last = this.past.pop()
    if (!last) return false
    this.count(-1)
    this.chess.undo()
    this.moves.pop()
    this.pieces = last
    this.declared = null
    return true
  }

  /** Checkmate is tested first, because it outranks the 75-move rule. */
  get result(): Result | null {
    if (this.declared) return this.declared
    const c = this.chess
    if (c.isCheckmate()) return { winner: other(c.turn()), by: 'checkmate' }
    if (c.isStalemate()) return { winner: null, by: 'stalemate' }
    if (c.isInsufficientMaterial()) return { winner: null, by: 'dead position' }
    if (this.repetitions >= 5) return { winner: null, by: 'fivefold repetition' }
    if (this.halfMoves >= 150) return { winner: null, by: '75-move rule' }
    return null
  }

  /** The draw the player to move may claim, if any. The game goes on if nobody claims it. */
  get claim(): Ending | null {
    if (this.result) return null
    if (this.repetitions >= 3) return 'repetition'
    if (this.halfMoves >= 100) return '50-move rule'
    return null
  }
  claimDraw() { const by = this.claim; if (by) this.declared = { winner: null, by } }
  agreeDraw() { if (!this.result) this.declared = { winner: null, by: 'agreement' } }
  resign(color: Color) { this.lose(color, 'resignation') }
  /** The clock of this side has run out. */
  timeOut(color: Color) { this.lose(color, 'timeout') }
  /** Nobody wins with a bare king. */
  private lose(color: Color, by: Ending) {
    if (this.result) return
    const rival = other(color)
    const canMate = this.pieces.some((p) => p.color === rival && p.square && p.type !== 'k')
    this.declared = { winner: canMate ? rival : null, by }
  }

  /** Points captured by each side. */
  get score(): Record<Color, number> {
    const s = { w: 0, b: 0 }
    for (const p of this.pieces) if (!p.square) s[other(p.color)] += POINTS[p.id[2] === '2' || p.id[2] === '7' ? 'p' : p.type]
    return s
  }
}
