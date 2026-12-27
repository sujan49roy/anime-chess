import { useEffect, useRef, useState } from 'react'
import { ONLINE_READY } from '../game/online'
import { other, type Color, type PieceSymbol, type Promotion } from '../game/rules'
import { live } from '../scene/stage'
import { actions, useStore, type Level } from '../store'

const GLYPH: Record<PieceSymbol, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }
const SIDE = { w: 'White', b: 'Black' }
const ORDER = 'qrbnp'

function useNames(): Record<Color, string> {
  const mode = useStore((s) => s.mode), you = useStore((s) => s.online?.you ?? 'w')
  if (mode === 'computer') return { w: 'You', b: 'Computer' }
  if (mode === 'online') return you === 'w' ? { w: 'You', b: 'Friend' } : { w: 'Friend', b: 'You' }
  return SIDE
}

function Side({ color, name }: { color: Color; name: string }) {
  const { pieces, score, turn, wins, mode, result } = useStore()
  const taken = pieces.filter((p) => !p.square && p.color !== color).map((p) => p.type).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
  return (
    <div className={`side ${color}${mode && !result && turn === color ? ' active' : ''}`}>
      <div className="who"><b>{name}</b><small>{wins[color] === 1 ? '1 win' : `${wins[color]} wins`}</small></div>
      <output aria-label={`${name}: ${score[color]} points captured`}>{score[color]}</output>
      <div className={`taken ${other(color)}`} aria-hidden="true">{taken.map((t, i) => <i key={i}>{GLYPH[t]}{'\uFE0E'}</i>)}</div>
    </div>
  )
}

function useStatus(names: Record<Color, string>) {
  const { mode, turn, check, result, thinking, online } = useStore()
  if (!mode) return 'Choose a match'
  if (result) return 'Game over'
  if (mode === 'online') {
    if (!online?.connected) return 'Reconnecting'
    if (online.friend === 'waiting') return 'Waiting for your friend'
    if (online.friend === 'away') return 'Your friend dropped out. Waiting for them.'
  }
  const turnText = thinking ? 'Computer is thinking' : names[turn] === 'You' ? 'Your turn' : `${names[turn]} to move`
  return check ? `Check. ${turnText}` : turnText
}

function Score() {
  const names = useNames(), status = useStatus(names)
  const alert = useStore((s) => !!s.check && !s.result)
  return (
    <header className="score">
      <Side color="w" name={names.w} />
      <p className={alert ? 'status alert' : 'status'} role="status">{status}</p>
      <Side color="b" name={names.b} />
    </header>
  )
}

function Start() {
  const [level, setLevel] = useState<Level>(useStore.getState().level)
  const notice = useStore((s) => s.notice)
  return (
    <section className="panel start" aria-label="Choose a match">
      <h2>Choose a match</h2>
      {notice && <p className="notice" role="alert">{notice}</p>}
      <div className="choice">
        <button className="gold" disabled={!ONLINE_READY} onClick={() => actions.goOnline(null)}>Play a friend online</button>
        <p>{ONLINE_READY ? 'You get a link to send them.' : 'Works once the game server is hosted.'}</p>
      </div>
      <div className="choice">
        <button onClick={() => actions.start('computer', level)}>Play the computer</button>
        <fieldset>
          <legend className="hidden">Computer level</legend>
          {(['easy', 'medium', 'hard'] as const).map((l) => (
            <label key={l}><input type="radio" name="level" checked={level === l} onChange={() => setLevel(l)} /><span>{l[0].toUpperCase() + l.slice(1)}</span></label>
          ))}
        </fieldset>
      </div>
      <div className="choice">
        <button onClick={() => actions.start('friend')}>Share this screen</button>
        <p>Two players take turns here.</p>
      </div>
    </section>
  )
}

function Invite({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false)
  const link = code ? `${location.origin}${location.pathname}?match=${code}` : ''
  const field = useRef<HTMLInputElement>(null)
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { field.current?.select() }
  }
  return (
    <section className="panel" aria-label="Invite your friend">
      <h2>Invite your friend</h2>
      {code ? <>
        <p>Send them this link. The match starts when they open it.</p>
        <div className="link"><input id="invite" ref={field} readOnly value={link} aria-label="Match link" onFocus={(e) => e.target.select()} /><button className="gold" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button></div>
      </> : <p>Setting up the match.</p>}
      <button className="plain" onClick={actions.chooseMatch}>Cancel</button>
    </section>
  )
}

function Promote({ color }: { color: Color }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  return (
    <section className="panel" role="dialog" aria-label="Promote your pawn">
      <h2>Promote your pawn</h2>
      <div className={`promote ${color}`}>
        {([['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']] as [Promotion, string][]).map(([p, label], i) => (
          <button key={p} ref={i ? undefined : first} onClick={() => actions.promote(p)}><i aria-hidden="true">{GLYPH[p]}{'\uFE0E'}</i>{label}</button>
        ))}
      </div>
      <button className="plain" onClick={() => actions.promote(null)}>Take the move back</button>
    </section>
  )
}

function Over() {
  const names = useNames()
  const { result, mode, online } = useStore()
  const [seen, setSeen] = useState(false)
  // Let the last move and the falling embers play out first.
  useEffect(() => { const t = setTimeout(() => setSeen(true), 2200); return () => clearTimeout(t) }, [])
  if (!result || !seen) return null
  const by = result.by === 'agreement' ? 'You agreed a draw.' : `By ${result.by}.`
  const title = !result.winner ? 'It’s a draw' : names[result.winner] === 'You' ? 'You win' : `${names[result.winner]} wins`
  const asked = online?.rematch
  return (
    <section className="panel" role="dialog" aria-label="Game over">
      <h2>{title}</h2>
      <p>{by}{asked && asked !== online.you ? ' Your friend wants a rematch.' : ''}</p>
      <button className="gold" disabled={!!asked && asked === online?.you} onClick={actions.again}>
        {asked === online?.you && asked ? 'Waiting for your friend' : mode === 'online' ? 'Rematch' : 'Play again'}
      </button>
      <button className="plain" onClick={actions.chooseMatch}>Choose another match</button>
    </section>
  )
}

function Controls() {
  const { mode, result, moveCount, claim, drawOffer, turn, online, notice, thinking } = useStore()
  const [sure, setSure] = useState(false)
  const names = useNames()
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t) }, [sure])
  useEffect(() => { if (!notice || !mode) return; const t = setTimeout(actions.dismiss, 3500); return () => clearTimeout(t) }, [notice, mode])
  if (!mode || online?.friend === 'waiting') return null
  const me = online ? online.you : mode === 'computer' ? 'w' : turn
  const canClaim = claim && (mode === 'friend' || turn === me)
  const asked = drawOffer && (mode === 'friend' || drawOffer !== me)
  return (
    <footer className="controls">
      {notice && <p className="toast" role="status">{notice}</p>}
      {asked && !result && (
        <p className="toast" role="alert">{mode === 'friend' ? names[drawOffer] : 'Your friend'} offers a draw.
          <button className="gold" onClick={() => actions.draw('accept')}>Accept</button><button onClick={() => actions.draw('decline')}>Decline</button></p>
      )}
      {canClaim && !result && <p className="toast" role="status">You can claim a draw ({claim}). <button className="gold" onClick={() => actions.draw('claim')}>Claim draw</button></p>}
      <div className="row">
        {mode !== 'online' && <button disabled={!moveCount || !!result} onClick={actions.undo}>Undo</button>}
        <button onClick={actions.flip}>Flip board</button>
        <button disabled={!!result || !!drawOffer || thinking || !moveCount} onClick={() => actions.draw('offer')}>{drawOffer && drawOffer === me && mode === 'online' ? 'Draw offered' : 'Offer draw'}</button>
        <button disabled={!!result || !moveCount} className={sure ? 'danger' : ''} onClick={() => { if (sure) { actions.resign(); setSure(false) } else setSure(true) }}>{sure ? 'Press again to resign' : 'Resign'}</button>
        {!result && mode !== 'online' && <button onClick={actions.chooseMatch}>New match</button>}
      </div>
    </footer>
  )
}

export function Hud() {
  const phase = useStore((s) => s.phase), mode = useStore((s) => s.mode), promoting = useStore((s) => s.promoting)
  const result = useStore((s) => s.result), online = useStore((s) => s.online), turn = useStore((s) => s.turn)
  useEffect(() => {
    const code = actions.invitedTo()
    if (code && ONLINE_READY && !useStore.getState().mode) actions.goOnline(code)
  }, [])
  if (phase === 'universe') return (
    <div className="hud universe">
      <p>Drag to look around. Zoom in to land in the arena.</p>
      <button className="gold" onClick={() => live.enterArena()}>Enter the arena</button>
      <button className="plain back" onClick={() => actions.setPhase('landing')}>Back to the start</button>
    </div>
  )
  return (
    <div className="hud">
      <Score />
      <button className="plain back" onClick={() => live.leaveArena()}>Leave the arena</button>
      {!mode && <Start />}
      {mode === 'online' && online?.friend === 'waiting' && <Invite code={online.code} />}
      {promoting && <Promote color={turn} />}
      {result && <Over />}
      <Controls />
    </div>
  )
}
