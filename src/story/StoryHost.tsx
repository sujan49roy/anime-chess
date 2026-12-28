import { lazy, Suspense, useEffect, useState } from 'react'
import { now } from '../clock'
import { filesIn, model } from '../files'
import type { Color } from '../game/rules'
import { fetchAhead } from '../keep'
import { live } from '../scene/stage'
import { actions, useStore, type Level } from '../store'
import { ripe, unbreach } from './breach'
import { Clouds } from './Clouds'
import { clouds } from './dive'
import { useStory } from './progress'

const StoryMode = lazy(() => import('./StoryMode'))

/** Opens the story over the opening screen, as soon as the clouds cover it. */
export const openStory = () => void Promise.race([clouds(true, true), new Promise((r) => setTimeout(r, 400))]).then(() => useStory.setState({ open: 'story' }))
/** Brings what comes after the opening into the browser's store, while the player is still on the road: first the way into the story, then the match. */
export const fetchLater = () => void Promise.all([import('./StoryMode'), import('./universe'), import('./ground'), import('./assets')]).then(([, { around, storeSky, UNIVERSE }, , { store }]) => {
  for (const w of [500, 600]) document.fonts.load(`${w} 1em 'Crimson Pro'`).catch(() => {})
  store(UNIVERSE(null)); storeSky(null)
  store(around(null).slice(0, 2).flatMap((s) => s.needs))
  fetchAhead([...filesIn('models/', 'textures/'), ...filesIn('characters/', 'war/').filter((n) => !n.endsWith('.webp'))].map(model))
  return import('../scene/World')
}).catch(() => {})
/** Fetches the story's code and builds its first islands before the button is pressed, and fetches what comes after them. */
export const warmStory = () => void Promise.all([import('./StoryMode'), import('./assets'), import('./universe'), import('./ground')]).then(async ([, { store }, { around, beginUniverse, forgetUniverse }, { warmGround }]) => {
  if (useStore.getState().phase !== 'landing') return
  const stop = useStore.subscribe((s) => s.phase, () => { stop(); forgetUniverse() })
  await warmGround()
  beginUniverse()
  store(around(null).slice(0, 2).flatMap((s) => s.needs))
}).catch(() => {})

const LEVELS: Level[] = ['easy', 'medium', 'hard']

/** Starts the match of a side, told from its beginning. The story picks how strong the other side is. */
export function playSide(side: Color) {
  actions.start('computer', LEVELS[Math.floor(Math.random() * LEVELS.length)], side)
  useStory.setState({ side, after: null })
}

/**
 * The only part of the story that the game itself knows about. It loads the rest when it is opened, starts the
 * match for the side that was chosen, and shows the ending once that match is over. Nothing of the story comes
 * between the moves.
 */
export function StoryHost() {
  const open = useStory((s) => s.open), [again, setAgain] = useState(0)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined, told = false // the ending of this match
    const over = () => { const { side, open } = useStory.getState(), s = useStore.getState(); return !!side && !open && !told && s.phase === 'play' && s.mode === 'computer' && !!s.result }
    // Waits until the last move, and whatever follows from it, has been acted out.
    const wait = () => {
      if (!over()) return
      const left = live.settled - now()
      if (left > 0) return void (timer = setTimeout(wait, left + 700))
      told = true
      useStory.setState({ open: 'ending' })
    }
    const stop = useStore.subscribe((s, was) => {
      if (s.mode !== was.mode && was.mode === 'computer') useStory.setState({ side: null })
      if (s.move !== was.move && s.moveCount === 0) told = false
      if (s.result !== was.result || s.phase !== was.phase) { clearTimeout(timer); if (over()) timer = setTimeout(wait, 700) }
    })
    return () => { clearTimeout(timer); stop() }
  }, [])

  // The one who won decides how the opening looks when the story returns to it. After a draw the board stays, to be played again.
  const close = () => {
    const { open } = useStory.getState(), winner = open === 'ending' ? useStore.getState().result?.winner : null
    if (winner) { useStory.setState({ after: winner }); actions.quit() }
    useStory.setState({ open: null, soon: false })
  }
  // The match is set up behind the last blow, so that its universe is already there when the light opens.
  const wake = (side: Color) => { playSide(side); actions.launch() }
  const begin = () => {
    const there = () => useStore.getState().phase !== 'landing'
    const enter = () => {
      useStory.setState({ open: null, soon: false })
      // The first pictures of a new place come slowly. The light opens once they flow.
      const since = performance.now()
      let last = since, good = 0
      const look = (at: number) => {
        good = at - last < 60 ? good + 1 : 0; last = at
        if (at < ripe() || (good < 5 && at - since < 1600)) return void requestAnimationFrame(look)
        live.enterArena(); void unbreach()
      }
      requestAnimationFrame(look)
    }
    if (there()) return enter()
    const stop = useStore.subscribe((s) => s.phase, () => { if (there()) { stop(); enter() } })
  }
  // The clouds are already there while the rest of the story is fetched.
  return <>
    {open && <Suspense fallback={open === 'story' ? null : <div style={{ position: 'fixed', inset: 0, zIndex: 20, background: '#0c0820' }} />}>
      <StoryMode key={`${open}${again}`} onLost={() => setAgain((n) => n + 1)} onWake={wake} onSide={begin} onClose={close} />
    </Suspense>}
    <Clouds />
  </>
}
