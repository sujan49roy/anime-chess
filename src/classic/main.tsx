import './classic.css'
import './pieces.css'
import { createRoot } from 'react-dom/client'
import { ONLINE_READY } from '../game/online'
import { Choose } from './Choose'
import { begin, useChess } from './game'
import { Play } from './Play'
import { wake } from './sound'

/** Ordinary chess on a flat board. A page of its own, which shares only the rules, the computer opponent and the match server with the 3D game. */
function Classic() {
  return useChess((s) => s.screen) === 'play' ? <Play /> : <Choose />
}
addEventListener('pointerdown', wake, true)
addEventListener('keydown', wake, true)
begin(ONLINE_READY)
createRoot(document.getElementById('root')!).render(<Classic />)
