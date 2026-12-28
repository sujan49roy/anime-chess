import { create } from 'zustand'
import type { AiRequest, Level } from '../game/ai.worker'
import { Online } from '../game/online'
import type { Clock, MatchState, MatchStatus, TimeControl } from '../game/protocol'
import { Game, other, type Color, type Ending, type Piece, type Promotion, type Result, type Square } from '../game/rules'
import { play as sound } from './sound'

export type { Level }
/** `local` is two people at one screen. */
export type Mode = 'computer' | 'online' | 'local'
export interface Setup { mode: Mode; level: Level; side: Color | 'random'; time: TimeControl | null }
/** What each side has left, in ms, and when the clock of the side to move started. It is null while no clock runs. */
export interface Clocks { left: Clock; since: number | null }
export interface OnlineState { code: string | null; status: MatchStatus | 'reconnecting'; friendStays: boolean; asked: Color | null }

export interface State {
  screen: 'choose' | 'play'
  setup: Setup
  mode: Mode
  level: Level
  time: TimeControl | null
  /** The colour of the player at this screen. When two share it, the one who began with White. */
  you: Color
  view: Color
  pieces: Piece[]
  turn: Color
  /** The moves as players write them down. */
  moves: string[]
  /** How many moves the board shows. Less than all of them while looking back. */
  shown: number
  result: Result | null
  claim: Ending | null
  selected: Square | null
  targets: Square[]
  promoting: { from: Square; to: Square } | null
  thinking: boolean
  clocks: Clocks | null
  /** Points over all games of this match: a win is 1, a draw is a half to each. */
  points: { you: number; them: number }
  /** Who has offered a draw. */
  offer: Color | null
  notice: string | null
  online: OnlineState | null
  sound: boolean
  /** What the player has to confirm first. */
  asking: 'resign' | 'draw' | 'leave' | null
}

const store = {
  get<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem('classic-chess:' + key) ?? 'null') } catch { return null } },
  set(key: string, value: unknown) { try { if (value === null) localStorage.removeItem('classic-chess:' + key); else localStorage.setItem('classic-chess:' + key, JSON.stringify(value)) } catch { /* private mode */ } },
}
/** A game on this device, so that a closed page loses nothing. */
interface Saved { mode: 'computer' | 'local'; level: Level; time: TimeControl | null; you: Color; view: Color; moves: string[]; left: Clock | null; past: Clock[]; points: State['points'] }
export const savedGame = () => store.get<Saved>('game')

let game = new Game()
let worker: Worker | null = null
let request = 0
/** How the computer judged its own position at its last move, in hundredths of a pawn. */
let judged = 0
let net: Online | null = null
let round = 0
let pending: { u: string; n: number; at: number; tries: number } | null = null
let resync: ReturnType<typeof setTimeout> | undefined
let flag: ReturnType<typeof setTimeout> | undefined
/** The clocks after every move, for taking moves back. */
let past: Clock[] = []

const SETUP: Setup = { mode: 'computer', level: 'medium', side: 'w', time: null }
const CLEAR = { selected: null, targets: [] as Square[], promoting: null, asking: null }
const read = () => ({ pieces: game.pieces, turn: game.turn, moves: game.written, shown: game.moves.length, result: game.result, claim: game.claim })

export const useChess = create<State>()(() => ({
  screen: 'choose', setup: { ...SETUP, ...store.get<Setup>('setup') }, mode: 'computer', level: 'medium', time: null, you: 'w', view: 'w', ...read(), ...CLEAR,
  thinking: false, clocks: null, points: { you: 0, them: 0 }, offer: null, notice: null, online: null, sound: store.get<boolean>('sound') ?? true, asking: null,
}))
const set = useChess.setState, get = useChess.getState

const put = (g: Game, u: string) => g.move(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
export const lastMove = (shown: number) => { const u = game.moves[shown - 1]; return u ? [u.slice(0, 2), u.slice(2, 4)] as Square[] : [] }
export const piecesAfter = (shown: number) => game.piecesAfter(shown)

/** The colour that the person at this screen may move right now, or null. */
export function movable(s = get()): Color | null {
  if (s.screen !== 'play' || s.result || s.promoting || s.shown < s.moves.length) return null
  if (s.mode === 'local') return s.turn
  if (s.mode === 'online' && !s.online?.friendStays) return null
  if (s.mode === 'online' && s.online?.status !== 'playing' && s.online?.status !== 'paused') return null
  return s.turn === s.you ? s.turn : null
}

// ---- Clocks

export const remaining = (c: Clocks, color: Color, turn: Color) => Math.max(0, c.left[color] - (c.since !== null && color === turn ? performance.now() - c.since : 0))
/** The first move of each side is free. */
const runs = () => game.moves.length >= 2 && !game.result
function setClock(left: Clock | null) {
  clearTimeout(flag)
  if (!left) return set({ clocks: null })
  const on = runs() && get().screen === 'play'
  set({ clocks: { left, since: on ? performance.now() : null } })
  if (on) flag = setTimeout(timeUp, left[game.turn] + (net ? 120 : 0))
}
function timeUp() {
  if (net) return net.send({ t: 'flag' }) // the server's clock decides, and it answers with the truth
  const c = get().clocks
  if (!c || game.result) return
  const left = { ...c.left, [game.turn]: remaining(c, game.turn, game.turn) }
  if (left[game.turn] > 0) return setClock(left)
  game.timeOut(game.turn)
  over(left)
}
/** The clocks right after a move of `mover`. */
function pressed(mover: Color): Clock | null {
  const { clocks, time } = get()
  if (!clocks || !time) return null
  const spent = remaining(clocks, mover, mover)
  return { ...clocks.left, [mover]: spent + (clocks.since === null ? 0 : time.add * 1000) }
}

// ---- Games on this device

function save() {
  const s = get()
  if (s.mode === 'online') return
  if (s.screen !== 'play' || game.result || !game.moves.length) return store.set('game', null)
  const c = s.clocks
  store.set('game', { mode: s.mode, level: s.level, time: s.time, you: s.you, view: s.view, moves: game.moves, past, points: s.points, left: c && { w: remaining(c, 'w', game.turn), b: remaining(c, 'b', game.turn) } } satisfies Saved)
}
/** A local game has ended. The server keeps the points of an online match. */
function over(left: Clock | null = get().clocks?.left ?? null, heard = false) {
  request++
  const { result } = game, { you, points } = get()
  if (result) set({ points: !result.winner ? { you: points.you + 0.5, them: points.them + 0.5 } : result.winner === you ? { ...points, you: points.you + 1 } : { ...points, them: points.them + 1 } })
  set({ ...read(), ...CLEAR, thinking: false, offer: null })
  setClock(left)
  if (get().sound && !heard) sound('over')
  save()
}
function show(quiet = false) {
  set({ ...read(), ...CLEAR })
  if (quiet || !get().sound) return
  const text = game.written.at(-1) ?? ''
  sound(game.result ? 'over' : text.endsWith('+') ? 'check' : text.includes('x') ? 'take' : 'move')
}
function fresh() {
  request++
  game = new Game()
  past = []
  const { time } = get()
  set({ ...read(), ...CLEAR, thinking: false, offer: null, notice: null })
  setClock(time && { w: time.base * 1000, b: time.base * 1000 })
}

function playLocal(from: Square, to: Square, promotion?: Promotion) {
  const mover = game.turn, left = pressed(mover)
  if (left && left[mover] <= 0) { timeUp(); return false }
  if (!game.move(from, to, promotion)) return false
  if (left) past.push(left)
  show()
  set({ offer: null })
  if (game.result) over(left, true)
  else { setClock(left); save(); askComputer() }
  return true
}

function askComputer() {
  const s = get()
  if (s.mode !== 'computer' || s.screen !== 'play' || game.turn === s.you || game.result) return
  worker ??= new Worker(new URL('../game/ai.worker.ts', import.meta.url), { type: 'module' })
  const id = ++request, began = performance.now()
  set({ thinking: true })
  worker.onmessage = ({ data }: MessageEvent<{ id: number; move: string; score: number }>) => {
    if (data.id !== id) return
    // An answer in the same moment would be hard to follow.
    setTimeout(() => {
      if (id !== request) return
      judged = data.score
      set({ thinking: false })
      const u = data.move
      playLocal(u.slice(0, 2) as Square, u.slice(2, 4) as Square, (u[4] as Promotion) || undefined)
    }, Math.max(0, 450 - (performance.now() - began)))
  }
  worker.postMessage({ id, fen: game.fen, moves: game.moves, level: s.level } satisfies AiRequest)
}

// ---- Online matches

const online = (change: Partial<OnlineState>) => { const o = get().online; if (o) set({ online: { ...o, ...change } }) }
/** An out-of-date move number is refused, and the refusal carries the true state. */
const askAgain = () => net?.send({ t: 'move', u: 'a1a1', n: -1 })
function sendMove(u: string, n: number) {
  const again = pending?.u === u && pending.n === n ? pending : null
  pending = { u, n, at: again?.at ?? performance.now(), tries: (again?.tries ?? 0) + 1 }
  net?.send({ t: 'move', u, n })
  clearTimeout(resync)
  resync = setTimeout(() => { if (pending) askAgain() }, 4000)
}
const settled = () => { pending = null; clearTimeout(resync) }

/** One confirmed move from the server: our own, or the friend's. */
function moved(u: string, n: number, clock?: Clock) {
  if (pending?.n === n && pending.u === u) settled()
  else if (n < game.moves.length && game.moves[n] === u) return // already here
  else if (n !== game.moves.length || !put(game, u)) return askAgain()
  else { show(); if (get().offer === get().you) set({ offer: null }) }
  if (n === game.moves.length - 1) setClock(clock ?? null)
}
/** The full match from the server, which always wins over what this device shows. */
function receive(s: MatchState) {
  const before = get(), first = !round, newRound = s.round !== round, mine = game.moves, had = game.result
  round = s.round
  const agree = !newRound && s.moves.slice(0, mine.length).every((u, i) => u === mine[i]) && mine.slice(0, s.moves.length).every((u, i) => u === s.moves[i])
  const ahead = mine.length - s.moves.length
  const waiting = agree && ahead === 1 && !!pending && pending.tries < 3 && !s.result
  if (waiting) {
    // The server has not seen our newest move yet. Sending it twice is harmless.
    if (performance.now() - pending!.at > 700) sendMove(pending!.u, pending!.n)
  } else if (agree && ahead <= 0) {
    settled()
    const missed = s.moves.slice(mine.length)
    for (const u of missed) put(game, u)
    if (missed.length) show()
  } else {
    settled()
    game = new Game()
    for (const u of s.moves) put(game, u)
    show(true)
  }
  game.declared = s.result && !['checkmate', 'stalemate'].includes(s.result.by) ? s.result : null
  const half = s.draws / 2, { shown } = get()
  set({
    ...read(), shown, time: s.time, you: s.you, offer: s.offer, points: { you: s.wins.you + half, them: s.wins.friend + half },
    ...(newRound ? { view: s.you, notice: null } : {}),
    ...(!newRound && before.offer === s.you && !s.offer && !s.result && ahead === 0 ? { notice: 'Your friend declined the draw.' } : {}),
    ...(game.result ? CLEAR : {}),
  })
  online({ status: s.status, asked: s.asked, friendStays: s.friendStays })
  if (!waiting) setClock(s.clock)
  if (game.result && !had && !first && get().sound && !['checkmate', 'stalemate'].includes(game.result.by)) sound('over')
}

const codeInUrl = () => new URLSearchParams(location.search).get('match')
const url = (query: string, hash: string) => location.pathname + query + hash
/** The address says what is on the screen, so that a reload and the back button do what people expect. */
function address(way: 'push' | 'replace', query: string, hash: string) {
  try { history[way === 'push' ? 'pushState' : 'replaceState'](null, '', url(query, hash)) } catch { /* sandboxed page */ }
}
let entered = false
function enter() { if (location.hash !== '#game') { address('push', '', '#game'); entered = true } }
function exit() {
  if (entered && location.hash === '#game') history.back()
  else if (location.hash || location.search) address('replace', '', '')
  entered = false
}

function goOnline(code: string | null, setup?: Setup) {
  leaveOnline()
  round = 0
  settled()
  const side = !setup ? 'w' : setup.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.side
  set({ screen: 'play', mode: 'online', time: setup?.time ?? null, you: side, view: side, points: { you: 0, them: 0 }, online: { code, status: 'waiting', friendStays: true, asked: null } })
  fresh()
  net = new Online(code, {
    joined: (c) => { address('replace', `?match=${c}`, '#game'); online({ code: c }) },
    state: receive, moved, delay: () => {},
    lost: () => { set(CLEAR); online({ status: 'reconnecting' }) },
    failed: (message) => { net = null; leaveOnline(); exit(); set({ screen: 'choose', notice: message }) },
  }, { side, ...(setup?.time ? { time: setup.time } : {}) })
}
function leaveOnline() {
  net?.send({ t: 'leave' })
  net?.close()
  net = null
  settled()
  clearTimeout(flag)
  if (get().online) set({ online: null, clocks: null })
}

export const actions = {
  choose(change: Partial<Setup>) { const setup = { ...get().setup, ...change }; set({ setup, notice: null }); store.set('setup', setup) },
  start() {
    const { setup } = get()
    enter()
    if (setup.mode === 'online') return goOnline(null, setup)
    leaveOnline()
    const you = setup.mode === 'local' ? 'w' : setup.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.side
    set({ screen: 'play', mode: setup.mode, level: setup.level, time: setup.time, you, view: you, points: { you: 0, them: 0 } })
    fresh()
    store.set('game', null)
    askComputer()
  },
  /** Goes on with the game that was left on this device. */
  resume() {
    const g = savedGame()
    if (!g) return
    enter()
    leaveOnline()
    set({ screen: 'play', mode: g.mode, level: g.level, time: g.time, you: g.you, view: g.view, points: g.points })
    fresh()
    for (const u of g.moves) put(game, u)
    past = g.past ?? []
    set(read())
    setClock(g.left)
    askComputer()
  },
  /** Back to the choice of a game. A game on this device can be gone on with later. */
  leave() {
    save()
    request++
    clearTimeout(flag)
    leaveOnline()
    set({ screen: 'choose', thinking: false, notice: null, ...CLEAR })
    exit()
  },
  again() {
    if (get().mode === 'online') return net?.send({ t: 'restart' })
    fresh()
    store.set('game', null)
    askComputer()
  },
  select(square: Square | null) {
    const p = square && game.at(square)
    if (!p || p.color !== movable()) return set({ selected: null, targets: [] })
    set({ selected: square, targets: game.targets(square) })
  },
  /** Returns true if the move was played or waits for the choice of a piece. */
  tryMove(from: Square, to: Square, promotion?: Promotion): boolean {
    if (movable() !== game.at(from)?.color || !game.targets(from).includes(to)) return false
    if (game.needsPromotion(from, to) && !promotion) { set({ promoting: { from, to }, selected: null, targets: [] }); return true }
    if (get().mode !== 'online') return playLocal(from, to, promotion)
    const mover = game.turn, left = pressed(mover)
    if (!game.move(from, to, promotion)) return false
    show()
    if (get().offer !== get().you) set({ offer: null })
    setClock(left)
    sendMove(game.moves.at(-1)!, game.moves.length - 1)
    return true
  },
  promote(p: Promotion | null) {
    const w = get().promoting
    set({ promoting: null })
    if (w && p) actions.tryMove(w.from, w.to, p)
  },
  canUndo() { const s = get(); return s.mode !== 'online' && !s.result && game.moves.length > (s.mode === 'computer' && s.you === 'b' ? 1 : 0) },
  /** Takes the last move back, and the computer's answer with it. */
  undo() {
    if (!actions.canUndo()) return
    request++
    const steps = get().mode === 'computer' && game.turn === get().you ? 2 : 1
    for (let i = 0; i < steps; i++) { game.undo(); past.pop() }
    const { time } = get()
    set({ ...read(), ...CLEAR, thinking: false, offer: null, notice: null })
    setClock(time && (past.at(-1) ?? { w: time.base * 1000, b: time.base * 1000 }))
    save()
  },
  resign() {
    if (get().mode === 'online') return net?.send({ t: 'resign' })
    game.resign(get().mode === 'local' ? game.turn : get().you)
    over()
  },
  draw() {
    const s = get()
    if (s.claim && movable(s)) { if (net) return net.send({ t: 'claim' }); game.claimDraw(); return over() }
    if (net) { set({ notice: null }); return net.send({ t: 'draw' }) }
    // The computer takes a draw only once the game is well on its way and it is not ahead.
    if (s.mode === 'computer' && (game.moves.length < 40 || judged > 20)) return set({ notice: 'The computer wants to play on.' })
    game.agreeDraw()
    over()
  },
  declineDraw() { net?.send({ t: 'no-draw' }); set({ offer: null }) },
  look(shown: number) { set({ shown: Math.max(0, Math.min(game.moves.length, shown)), ...CLEAR }) },
  flip: () => { set({ view: other(get().view) }); save() },
  setSound(on: boolean) { set({ sound: on }); store.set('sound', on) },
  ask: (asking: State['asking']) => set({ ...CLEAR, asking }),
  dismiss: () => set({ notice: null }),
  /** The game in the notation that every chess program can read. */
  pgn() {
    const { result, you, mode, moves } = get(), names = { computer: ['You', 'Computer'], online: ['You', 'Friend'], local: ['White', 'Black'] }[mode], [w, b] = you === 'w' ? names : [names[1], names[0]]
    const end = !result ? '*' : !result.winner ? '1/2-1/2' : result.winner === 'w' ? '1-0' : '0-1', d = new Date()
    const day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
    return `[Event "Casual game"]\n[Date "${day}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${end}"]\n\n${moves.map((m, i) => (i % 2 ? m : `${i / 2 + 1}. ${m}`)).join(' ')} ${end}\n`
  },
}

/** Reads the address: an invitation, a game that was open when the page was reloaded, or neither. */
export function begin(onlineReady: boolean) {
  const code = codeInUrl()
  if (code && onlineReady) goOnline(code)
  else if (location.hash === '#game' && savedGame()) actions.resume()
  else if (location.hash || code) address('replace', '', '')
  addEventListener('pagehide', save)
  addEventListener('popstate', () => {
    const playing = get().screen === 'play', open = location.hash === '#game'
    if (playing && !open) {
      entered = false
      // Walking away from a friend is asked about first. Any other game can be gone on with.
      const { online: o, result } = get()
      if (o?.friendStays && !result && o.status !== 'waiting') { address('push', o.code ? `?match=${o.code}` : '', '#game'); entered = true; actions.ask('leave') }
      else actions.leave()
    } else if (!playing && open) { if (savedGame()) { actions.resume(); entered = true } else address('replace', '', '') }
  })
}
