import { lazy, Suspense, useEffect } from 'react'
import type { Color } from '../game/rules'
import { live } from '../scene/stage'
import { actions, useStore, type Level } from '../store'
import { useStory } from './progress'

const StoryMode = lazy(() => import('./StoryMode'))
const ALL = 4
/** A memory that nothing has called up comes by itself after this many half-moves. */
const BY = [8, 16, 24, 32]

/** Opens the story over the opening screen. */
export const openStory = () => useStory.setState({ open: 'story' })
/** Fetches the story's code before the button is pressed. */
export const warmStory = () => void import('./StoryMode')

const forget = () => useStory.setState({ memories: { w: 0, b: 0 } })

/** What has happened on the board since the last memory. */
let since = { check: false, queen: false, quiet: false }

const LEVELS: Level[] = ['easy', 'medium', 'hard']

/** Starts the match of a side, told from its beginning. The story picks how strong the other side is. */
export function playSide(side: Color) {
  since = { check: false, queen: false, quiet: false }
  forget()
  actions.start('computer', LEVELS[Math.floor(Math.random() * LEVELS.length)], side)
  useStory.setState({ side })
}

/** Waits until the last move has been acted out. */
const settled = (then: () => void) => setTimeout(then, Math.max(0, live.settled - performance.now()) + 700)

/**
 * The only part of the story that the game itself knows about. It loads the rest when it is opened, starts
 * the match for the side that was chosen, and lets memories and endings come over the board.
 */
export function StoryHost() {
  const open = useStory((s) => s.open)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const watch = () => {
      clearTimeout(timer)
      if (due()) timer = settled(() => { const now = due(); if (now) show(now) })
    }
    const due = (): 'memory' | 'ending' | null => {
      const { side, memories, open } = useStory.getState(), s = useStore.getState()
      if (!side || open || s.phase !== 'play' || s.mode !== 'computer' || s.promoting) return null
      if (s.result) return 'ending'
      const next = memories[side], called = [s.pieces.some((p) => !p.square), since.check, since.queen, since.quiet][next]
      return next < ALL && s.turn === side && !s.thinking && (called || s.moveCount >= BY[next]) ? 'memory' : null
    }
    // The ending brings the memories that are still missing with it.
    const show = (what: 'memory' | 'ending') => {
      const { side, memories } = useStory.getState(), from = memories[side!], to = what === 'memory' ? from + 1 : ALL
      since = { check: false, queen: false, quiet: false }
      useStory.setState({ open: what, recall: [from, to], memories: { ...memories, [side!]: to } })
    }
    let told = false // the ending of this match
    const stop = useStore.subscribe((s, was) => {
      if (s.mode !== was.mode && was.mode === 'computer') useStory.setState({ side: null })
      if (s.move !== was.move && s.moveCount === 0) { forget(); told = false; since = { check: false, queen: false, quiet: false } }
      else if (s.move !== was.move && s.moveCount > was.moveCount) {
        const { event } = s.move, taken = event?.captured && s.pieces.find((p) => p.id === event.captured)
        since.check ||= !!s.check; since.queen ||= !!taken && taken.type === 'q'; since.quiet ||= !!event && !event.captured && !s.check
      }
      if (useStory.getState().side && !told && (s.phase !== was.phase || s.move !== was.move || s.result !== was.result || s.promoting !== was.promoting || s.thinking !== was.thinking)) watch()
    })
    const after = useStory.subscribe((s, was) => {
      if (!was.open || s.open) return
      if (useStore.getState().result) told = true; else watch()
    })
    return () => { clearTimeout(timer); stop(); after() }
  }, [])

  const begin = (side: Color) => {
    playSide(side)
    // The clouds close and open again behind the story, which steps aside when the arena is there.
    const stop = useStore.subscribe((s) => s.phase, (phase) => {
      if (phase === 'landing') return
      stop()
      useStory.setState({ open: null })
      setTimeout(() => live.enterArena(), 500)
    })
    actions.launch()
  }
  return open && <Suspense fallback={<div style={{ position: 'fixed', inset: 0, zIndex: 20, background: '#0c0820' }} />}>
    <StoryMode key={open === 'story' ? 'story' : 'match'} onSide={begin} onClose={() => useStory.setState({ open: null })} />
  </Suspense>
}
