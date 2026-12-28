import { ONLINE_READY } from '../game/online'
import type { TimeControl } from '../game/protocol'
import { actions, savedGame, useChess, type Level, type Mode, type Setup } from './game'

const MODES: [Mode, string, string][] = [
  ['computer', 'Computer', 'Play against the computer.'],
  ['online', 'Friend online', 'Send a link. Each of you plays on your own device.'],
  ['local', 'Friend here', 'Two players take turns on this device.'],
]
const LEVELS: [Level, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]
const SIDES: [Setup['side'], string][] = [['w', 'White'], ['random', 'Random'], ['b', 'Black']]
const TIMES: [string, TimeControl | null, string][] = [['No limit', null, ''], ['3 min', { base: 180, add: 2 }, '+2 s'], ['5 min', { base: 300, add: 0 }, ''], ['10 min', { base: 600, add: 0 }, ''], ['15 min', { base: 900, add: 10 }, '+10 s'], ['30 min', { base: 1800, add: 0 }, '']]
const same = (a: TimeControl | null, b: TimeControl | null) => a?.base === b?.base && a?.add === b?.add

/** Who you play, on which side and for how long. The choice is kept for the next visit. */
export function Choose() {
  const { setup, notice } = useChess(), saved = savedGame()
  const mode = setup.mode === 'online' && !ONLINE_READY ? 'computer' : setup.mode
  return (
    <main className="choose">
      <a className="back" href="./"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Home</a>
      <form onSubmit={(e) => { e.preventDefault(); if (mode !== setup.mode) actions.choose({ mode }); actions.start() }}>
        <h1>Play chess</h1>
        {notice && <p className="notice" role="alert">{notice}</p>}
        {saved && <div className="saved"><p>You have an unfinished game against {saved.mode === 'computer' ? 'the computer' : 'a friend here'}.</p><button type="button" onClick={actions.resume}>Continue</button></div>}
        <fieldset className="modes">
          <legend>Game mode</legend>
          {MODES.map(([m, name, about]) => <label key={m}><input type="radio" name="mode" checked={mode === m} disabled={m === 'online' && !ONLINE_READY} onChange={() => actions.choose({ mode: m })} /><span><b>{name}</b><small>{m === 'online' && !ONLINE_READY ? 'Works once the game server is hosted.' : about}</small></span></label>)}
        </fieldset>
        {mode === 'computer' && <fieldset className="row">
          <legend>Level</legend>
          {LEVELS.map(([l, name]) => <label key={l}><input type="radio" name="level" checked={setup.level === l} onChange={() => actions.choose({ level: l })} /><span>{name}</span></label>)}
        </fieldset>}
        {mode !== 'local' && <fieldset className="row sides">
          <legend>Your side</legend>
          {SIDES.map(([c, name]) => <label key={c}><input type="radio" name="side" checked={setup.side === c} onChange={() => actions.choose({ side: c })} /><span><i aria-hidden="true">{c !== 'b' && <em className="piece-art wk" />}{c !== 'w' && <em className="piece-art bk" />}</i>{name}</span></label>)}
        </fieldset>}
        <fieldset className="row">
          <legend>Time for each player</legend>
          {TIMES.map(([name, t, add]) => <label key={name}><input type="radio" name="time" checked={same(setup.time, t)} onChange={() => actions.choose({ time: t })} /><span>{name}{add && <small>{add}</small>}</span></label>)}
        </fieldset>
        <button className="go">Play game</button>
      </form>
    </main>
  )
}
