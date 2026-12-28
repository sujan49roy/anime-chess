import { lazy, Suspense, useCallback, useState } from 'react'
import { isSmall } from './scene/stage'
import { useStore } from './store'
import { useStory } from './story/progress'
import { StoryHost } from './story/StoryHost'
import { Hud } from './ui/Hud'
import { Landing } from './ui/Landing'
import { Passage } from './ui/Passage'
import { Words } from './ui/Words'
import { SoundButton } from './ui/SoundButton'

const World = lazy(() => import('./scene/World'))
/** Runs once somebody looks at the page. */
const whenSeen = (run: () => void) => {
  if (!document.hidden) return run()
  const look = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', look); run() } }
  document.addEventListener('visibilitychange', look)
}

export function App() {
  const phase = useStore((s) => s.phase), leaving = useStore((s) => s.leaving), soon = useStory((s) => s.soon || s.open === 'ending')
  // A phone has no room for the chess universe beside the opening and the story, so there it is built on the way to it.
  const [small] = useState(isSmall), wanted = !small || phase !== 'landing' || leaving || soon
  const [ready, setReady] = useState<number | null>(null), [world, setWorld] = useState(0)
  const onReady = useCallback(() => setReady(world), [world]), onLost = useCallback(() => whenSeen(() => setWorld((n) => n + 1)), [])
  if (!wanted && ready !== null) setReady(null)
  return (
    <>
      {wanted && <Suspense fallback={null}><World key={world} onReady={onReady} onLost={onLost} /></Suspense>}
      {phase === 'landing' ? <Landing /> : <><Hud /><Words /></>}
      <SoundButton />
      <Passage ready={ready === world} />
      <StoryHost />
    </>
  )
}
