import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { Color, PieceSymbol, Promotion, Square } from '../game/rules'
import { actions, lastMove, movable, piecesAfter, useChess } from './game'

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const SIDE = { w: 'white', b: 'black' }
const FILES = 'abcdefgh'
/** Column and row on the screen, from the top left, and back again. The turn is its own opposite. */
const place = (s: Square, view: Color) => { const x = FILES.indexOf(s[0]), y = 8 - +s[1]; return view === 'w' ? [x, y] : [7 - x, 7 - y] }
const squareAt = (x: number, y: number, view: Color) => (view === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1)) as Square
const shift = (s: Square, view: Color) => { const [x, y] = place(s, view); return `translate(${x * 100}%, ${y * 100}%)` }

function Promote({ to, view, color }: { to: Square; view: Color; color: Color }) {
  const [x, y] = place(to, view), first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  const kinds: [Promotion, string][] = [['q', 'Queen'], ['n', 'Knight'], ['r', 'Rook'], ['b', 'Bishop']]
  return (
    <div className="promote" role="dialog" aria-label="Choose the new piece" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) actions.promote(null) }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); actions.promote(null) } }}>
      <div className={y ? 'up' : ''} style={{ left: `${x * 12.5}%` }}>
        {kinds.map(([p, name], i) => <button key={p} ref={i ? undefined : first} aria-label={name} onClick={() => actions.promote(p)}><i className={`piece-art ${color}${p}`} /></button>)}
      </div>
    </div>
  )
}

/** An ordinary chess board. A piece can be tapped and then sent, or dragged; both work with a mouse and with a finger. */
export function Board() {
  const s = useChess(), { view, shown, selected, targets, promoting } = s
  const box = useRef<HTMLDivElement>(null)
  const hold = useRef<{ id: number; from: Square; el: HTMLElement; x: number; y: number; size: number; far: boolean; again: boolean; over: HTMLElement | null } | null>(null)
  const live = shown === s.moves.length, pieces = live ? s.pieces : piecesAfter(shown), last = lastMove(shown)
  const written = s.moves[shown - 1] ?? '', turn: Color = shown % 2 ? 'b' : 'w'
  const checked = /[+#]$/.test(written) ? pieces.find((p) => p.type === 'k' && p.color === turn)?.square : null
  const on = new Map(pieces.filter((p) => p.square).map((p) => [p.square!, p]))
  const mine = movable(s)

  const find = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8)
    return x < 0 || y < 0 || x > 7 || y > 7 ? null : squareAt(x, y, view)
  }
  const down = (e: PointerEvent) => {
    if (e.button || hold.current) return
    e.preventDefault() // no focus ring, no text selection
    if (!live) return actions.look(s.moves.length)
    const square = find(e)
    if (!square) return
    if (selected && targets.includes(square)) return void actions.tryMove(selected, square)
    const p = on.get(square)
    if (!p || p.color !== mine) return actions.select(null)
    const el = box.current!.querySelector<HTMLElement>(`[data-piece="${p.id}"]`)!
    hold.current = { id: e.pointerId, from: square, el, x: e.clientX, y: e.clientY, size: el.offsetWidth, far: false, again: selected === square, over: null }
    try { box.current!.setPointerCapture(e.pointerId) } catch { /* the finger has gone already */ }
    if (selected !== square) actions.select(square)
  }
  const move = (e: PointerEvent) => {
    const h = hold.current
    if (!h || h.id !== e.pointerId) return
    if (!h.far && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 5) return
    if (!h.far) { h.far = true; h.el.classList.add('held') }
    const r = box.current!.getBoundingClientRect(), touch = e.pointerType === 'touch'
    h.el.style.transform = `translate(${e.clientX - r.left - h.size / 2}px, ${e.clientY - r.top - h.size * (touch ? 0.85 : 0.5)}px) scale(${touch ? 1.5 : 1.08})`
    const over = find(e), next = over ? box.current!.querySelector<HTMLElement>(`[data-square="${over}"]`) : null
    if (next !== h.over) { h.over?.classList.remove('over'); next?.classList.add('over'); h.over = next }
  }
  const up = (e: PointerEvent) => {
    const h = hold.current
    if (!h || h.id !== e.pointerId) return
    hold.current = null
    h.over?.classList.remove('over')
    h.el.classList.remove('held')
    h.el.style.transform = shift(h.from, view)
    const to = e.type === 'pointerup' ? find(e) : null
    if (!h.far) { if (h.again) actions.select(null) } // a second tap puts it down again
    else if (to !== h.from && !(to && actions.tryMove(h.from, to))) actions.select(null)
  }

  // By keyboard, the arrows walk over the board and Enter picks up and puts down.
  const press = (square: Square) => {
    if (!live) return actions.look(s.moves.length)
    if (selected && targets.includes(square)) actions.tryMove(selected, square)
    else actions.select(selected === square ? null : square)
  }
  const key = (e: KeyboardEvent) => {
    const at = (e.target as HTMLElement).dataset.square as Square | undefined, step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (e.key === 'Escape') actions.select(null)
    if (!at || !step) return
    e.preventDefault(); e.stopPropagation()
    const [x, y] = place(at, view), next = squareAt(Math.max(0, Math.min(7, x + step[0])), Math.max(0, Math.min(7, y + step[1])), view)
    box.current!.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus()
  }

  return (
    <div className={`board${mine ? ' yours' : ''}`} ref={box} role="group" aria-label="Chess board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
      {Array.from({ length: 64 }, (_, i) => {
        const x = i % 8, y = i >> 3, q = squareAt(x, y, view), p = on.get(q), can = targets.includes(q)
        return (
          <button key={i} data-square={q} tabIndex={i === 56 ? 0 : -1} className={`square ${(x + y) % 2 ? 'dark' : 'light'}${last.includes(q) ? ' last' : ''}${selected === q ? ' chosen' : ''}${checked === q ? ' check' : ''}${can ? (p ? ' take' : ' go') : ''}`}
            aria-label={`${q}${p ? `, ${SIDE[p.color]} ${NAME[p.type]}` : ''}${selected === q ? ', chosen' : can ? ', can move here' : ''}`} onClick={(e) => { if (!e.detail) press(q) }}>
            {x === 0 && <b className="rank" aria-hidden="true">{q[1]}</b>}{y === 7 && <b className="file" aria-hidden="true">{q[0]}</b>}
          </button>
        )
      })}
      {pieces.map((p) => p.square && !(promoting && p.square === promoting.to) && (
        <i key={p.id} data-piece={p.id} className={`piece piece-art ${p.color}${p.type}${p.square === last[1] ? ' moved' : ''}${p.color === mine ? ' mine' : ''}`} style={{ transform: shift(promoting?.from === p.square ? promoting.to : p.square, view) }} />
      ))}
      {promoting && <Promote to={promoting.to} view={view} color={s.turn} />}
    </div>
  )
}
