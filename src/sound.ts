import { audible, Beds, forget, hold, play, startAudio, warm, whenHeard } from './audio/engine'
import { after } from './clock'
import { music, sting, stinging, stopMusic, tension } from './audio/score'
import { heavens } from './scene/Sky'
import { Animator } from './scene/animator'
import { isSmall, live } from './scene/stage'
import { calm, useSettings } from './settings'
import { useStore } from './store'
import { useStory } from './story/progress'

/**
 * What the game sounds like: which sound belongs to what happens on the board, in the arena and in the sky. How sounds
 * are played is in `audio/engine.ts`, how loud in `audio/balance.ts`, the music in `audio/score.ts`, and how each sound was made in `scripts/sounds`.
 */
interface Place { x: number; y: number; z: number }
/** Where a place on the board is heard from: a little to its own side, and softer from far away. */
function from(at?: Place | null) {
  if (!at) return {}
  const { eye, right } = live, x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z, d = Math.hypot(x, y, z) || 1
  return { pan: ((x * right.x + y * right.y + z * right.z) / d) * 0.8, far: Math.min(0.8, Math.max(0, (d - 16) / 90)) }
}
const HOOVES = [0, 0.11, 0.3, 0.41]
let formed = 0, last = 0
/** Names that stand for more than one sound, or for one of the game's own. Every other name is a sound of the book. */
const MADE: Record<string, (at: Place | null | undefined, gain: number, wait: number) => void> = {
  hooves: (at, gain, wait) => HOOVES.forEach((d, i) => play('hoof', { ...from(at), at: wait + d, gain: gain * (i % 2 ? 0.7 : 1) })),
  /** A frightened heart: fast at first, and slower as it finds courage. */
  afraid: () => [0.9, 1.7, 2.6].forEach((at, i) => play('heart', { at, gain: 1 - i * 0.2 })),
  /** Someone speaks in a fight. What would be loudness for others is the pitch here. */
  'say-w': (at, pitch, wait) => play('say-w', { ...from(at), gain: 0.6, rate: pitch, at: wait }), 'say-b': (at, pitch, wait) => play('say-b', { ...from(at), gain: 0.6, rate: pitch, at: wait }),
  /** The pieces form one after another before a match, each a little higher than the ones before it. */
  form: (at, gain, wait) => { const t = performance.now(); formed = t - last > 1500 ? 0 : formed + 1; last = t; play('form', { ...from(at), gain, at: wait, take: Math.min(7, Math.floor(formed / 4)) }) },
  /** What the story calls them by. */
  step: (at, gain, wait) => play('place', { ...from(at), gain, at: wait }), wake: (at, gain, wait) => play('alive', { ...from(at), gain, at: wait }), clash: (at, gain, wait) => play('steel', { ...from(at), gain, at: wait }), take: (at, gain, wait) => play('shatter', { ...from(at), gain, at: wait }),
  soar: (at, gain, wait) => play('soul', { ...from(at), gain, at: wait }), thunder: (at, gain, wait) => play('bolt', { ...from(at), gain, at: wait }), settle: (at, gain, wait) => play('fold', { ...from(at), gain, at: wait }), promote: (at, gain, wait) => play('birth', { ...from(at), gain, at: wait }),
}
const hear: typeof live.hear = (what, at, gain = 1, wait = 0) => {
  if (!audible()) return
  wait /= live.pace
  if (what in MADE) MADE[what](at, gain, wait)
  else play(what, { ...from(at), gain, at: wait })
}

// ---------------------------------------------------------------- the sky

/** How much of the sky is heard: all of it out in the open, a breath of it over the board, none under a story or the opening. */
const openAir = () => (!audible() || useStory.getState().open || useStore.getState().phase === 'landing' ? 0 : 0.22 + 0.78 * heavens.battle)
let quiet = 0
const sky: typeof live.sky = (what, at, gain = 1) => {
  const open = openAir()
  if (!open) return
  const { eye, right } = live, x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z, d = Math.hypot(x, y, z) || 1, near = Math.exp(-d / (what === 'titan-blow' || what === 'titan-draw' ? 2900 : what === 'wings' ? 45 : 150))
  const loud = gain * open * (0.25 + 0.75 * near)
  // While the player thinks, only what is great or near is worth hearing.
  if (loud < (heavens.battle < 0.3 ? 0.12 : 0.05)) return
  play(what, { bus: 'air', pan: (x * right.x + y * right.y + z * right.z) / d, far: Math.min(0.75, (1 - near) * 0.6 + (1 - open) * 0.3), gain: loud })
}
/** Thunder for one strike: later, duller and softer the further away it is, and from its own side. */
const thunder: typeof live.thunder = (at, power) => {
  const open = openAir(), t = performance.now() / 1000
  // Never one on top of another: a weak one is lost under the last.
  if (!open || (t < quiet && power < 1.2)) return
  quiet = t + 3 + Math.random() ** 2 * 8
  const { eye, right } = live, x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z, d = Math.hypot(x, y, z) || 1, near = Math.exp(-d / 130)
  play(near > 0.5 && power >= 1 ? 'bolt' : 'thunder', { bus: 'air', at: 0.12 + Math.min(2.6, d / 95), pan: ((x * right.x + y * right.y + z * right.z) / d) * 0.9, far: Math.min(0.8, 1 - near), rate: 0.8 + Math.random() * 0.25, gain: Math.min(1, power * open * (0.35 + 0.65 * near) * (0.75 + Math.random() * 0.4)) })
}
const beds = new Beds('air'), away = (x: number, y: number, z: number) => Math.hypot(live.eye.x - x, live.eye.y - y, live.eye.z - z)
let cries = 0
/** The air of the arena, and of the war around it. */
function breathe() {
  if (useStore.getState().paused) return
  const open = openAir()
  if (!open) return beds.set({}, 0.9)
  const b = heavens.battle, near = Math.max(0, 1 - live.distance / 60)
  beds.set(calm() ? { 'bed-sky': 0.35 } : {
    'bed-sky': 0.3 + 0.7 * b, 'bed-war': 0.12 + 0.88 * b ** 1.4, 'bed-fire': 0.75 * near, 'bed-falls': 0.4 * near + 0.25 * b,
    'bed-crown': live.relics ? Math.max(0, 1 - away(0, 28, 0) / 40) : 0, 'bed-prison': live.relics ? Math.max(0, 1 - away(live.prison.x, live.prison.y, live.prison.z) / 17) * 0.9 : 0,
  })
  const t = performance.now() / 1000
  // Close to the cage the two children are heard, crying very quietly.
  const held = live.relics ? 1 - away(live.prison.x, live.prison.y, live.prison.z) / 15 : 0
  if (held > 0.2 && t > cries && !live.film) { cries = t + 3.5 + Math.random() * 5; hear('sob', live.prison, held) }
}

// ---------------------------------------------------------------- the music

const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
/** How tense the match is: more with every piece that has fallen, most of all while a king is in danger. */
function heat() {
  const { pieces, check, moveCount } = useStore.getState()
  const left = pieces.reduce((n, p) => n + (p.square ? WORTH[p.type] : 0), 0)
  return Math.min(1, Math.min(0.12, moveCount * 0.01) + (1 - left / 78) * 0.62 + (check ? 0.35 : 0) + (live.film ? 0.2 : 0))
}
/** The piece that belongs to where the player is now. The story looks after its own. */
function follow() {
  const { phase, leaving, mode, result, online } = useStore.getState()
  if (useStory.getState().open || stinging()) return
  if (phase === 'landing') { if (!leaving) music('road'); return }
  if (phase === 'play' && mode && !result && online?.status !== 'waiting') { tension(heat()); music('match') } else music('sky')
}

/** How a match ended, for whoever is listening. */
let told = false
function over() {
  const { result, mode, online, side } = useStore.getState()
  if (!result) return
  told = true
  if (!result.winner) sting('draw'); else sting(mode === 'friend' || result.winner === (online?.you ?? side) ? 'win' : 'lose')
}

/** Plays every sound on this device from what it sees. Nothing about sound crosses the network. */
export function startSound() {
  startAudio()
  live.hear = (what, at, gain, wait) => { if (what === 'end') { if (audible()) over() } else hear(what, at, gain, wait) }
  live.thunder = thunder; live.sky = sky
  setInterval(breathe, 400); setInterval(follow, 300)
  whenHeard(() => { warm('ui'); if (useStore.getState().phase !== 'landing') warm('match', 'sky'); else if (!isSmall()) setTimeout(() => warm('match'), 4000) /* a phone unpacks them on the way to the match */ })

  // Everything that can be pressed answers. The door of the opening has a voice of its own.
  addEventListener('click', (e) => {
    const on = e.target instanceof Element ? e.target.closest('button, a, label, [role=switch]') : null
    if (!on || on.matches('.thing') || (on as HTMLButtonElement).disabled || ((e as MouseEvent).detail === 0 && on.matches('label'))) return
    const opens = on.getAttribute('aria-expanded')
    play(opens === 'false' ? 'panel' : opens === 'true' || on.matches('.plain') ? 'away' : 'tap', { bus: 'ui' })
  }, true)

  useStore.subscribe((s) => s.paused, (yes) => hold(yes, 'match'))
  useStore.subscribe((s, was) => {
    if (s.phase !== was.phase) {
      if (was.phase === 'landing') { warm('match', 'sky'); hear('arrive', null, 1, 1.6) }
      else if (s.phase === 'universe') hear('gust', null, 0.9)
      if (s.phase === 'landing' && isSmall()) { forget('match'); forget('sky') }
    }
    if (s.leaving && !was.leaving) { hear('flight'); stopMusic(2.5) }
    if (s.selected !== was.selected && s.move === was.move) { if (s.selected) hear('lift'); else if (was.selected && !s.promoting) hear('slide', null, 0.6) }
    if (s.promoting && !was.promoting) play('good', { bus: 'ui' })
    if (s.notice && s.notice !== was.notice) play('trouble', { bus: 'ui' })
    if (s.claim && !was.claim && !s.result) play('panel', { bus: 'ui' })
    const now = s.online, then = was.online
    if (now && then && now.status !== then.status) {
      if (now.status === 'playing') { play('friend', { bus: 'ui' }); if (then.status === 'waiting') sting('begin') } else if (now.status !== 'waiting') play('trouble', { bus: 'ui' })
    }
    if (now?.asked && now.asked !== then?.asked && now.asked !== now.you) play('friend', { bus: 'ui' })
    // A match that ends without a move: given up, agreed or claimed.
    if (s.result && !was.result && s.move === was.move) setTimeout(over, 300)
    // A new match against the computer, or on one screen.
    if (s.mode && s.mode !== 'online' && s.move !== was.move && !s.move.event && s.moveCount === 0 && s.phase === 'play' && !useStory.getState().open) sting('begin')
  })

  useStore.subscribe((s) => s.move, ({ event }) => queueMicrotask(() => { // by now the pieces have begun to move and said when they land
    if (!event || !audible()) return
    const { check, result: ended, replay } = useStore.getState(), slow = (t: number) => t / live.pace, lands = slow(live.lands), alive = live.alive && { ...live.alive, wakes: slow(live.alive.wakes), goes: slow(live.alive.goes), folds: slow(live.alive.folds), steps: live.alive.steps.map(slow), blinks: live.alive.blinks.map(slow), rolls: live.alive.rolls.map((r) => r.map(slow)) }, at = square(event.to)
    const result = replay ? null : ended // how it ended has been told already
    if (alive) {
      const { type } = alive, start = square(event.from)
      if (type !== 'n') play(`wake-${type}`, { ...from(start), at: Math.max(0, alive.wakes) })
      for (const t of alive.steps) if (t > 0) play(type === 'k' ? 'stomp' : 'boot', { ...from(at), at: t, rate: type === 'b' ? 1.15 : 1 })
      for (const [a, b] of alive.rolls) if (b > 0) { play('roll', { ...from(at), at: Math.max(0, a), long: b - Math.max(0, a) }); play('rollstop', { ...from(at), at: b }) }
      alive.blinks.forEach((t, i) => { if (t > 0) play(i % 2 ? 'appear' : 'vanish', { ...from(i % 2 ? at : start), at: t }) })
      play('fold', { ...from(at), at: alive.folds + 0.1 }); play('place', { ...from(at), at: alive.folds + 0.85, gain: 0.8 })
      // The bishop glides on light.
      if (type === 'b' && lands > alive.goes) play('glide', { ...from(at), at: alive.goes, long: Math.max(0.2, (alive.steps.at(-1) ?? lands) - alive.goes), gain: 0.8 })
    } else play('place', { ...from(at), at: lands })
    if (event.rook && !alive) play('castle', { ...from(at), at: lands + 0.7 })
    if (check) play('check', { at: lands + 0.2 })
    if (result?.by === 'checkmate' && !calm()) {
      // The last fight comes, and says `end` when it is over. Should it not come, the music still tells how it ended.
      stopMusic(1.2); told = false
      after((lands + Animator.LAST + 3) * 1000, () => { if (!told && useStore.getState().move.event === event) over() })
      return
    }
    if (result) after((lands + 0.5) * 1000, over)
  }))
  useSettings.subscribe((s, was) => { if (s.sound && !was.sound) setTimeout(() => play('good', { bus: 'ui' }), 60) })
}
const square = (s: string) => ({ x: s.charCodeAt(0) - 97 - 3.5, y: 0, z: 3.5 - (+s[1] - 1) })
