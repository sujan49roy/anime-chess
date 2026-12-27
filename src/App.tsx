import { useCallback, useState } from 'react'
import { World } from './scene/World'
import { useStore } from './store'
import { StoryHost } from './story/StoryHost'
import { Hud } from './ui/Hud'
import { Landing } from './ui/Landing'
import { Passage } from './ui/Passage'

export function App() {
  const phase = useStore((s) => s.phase)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  return (
    <>
      <World onReady={onReady} />
      {phase === 'landing' ? <Landing /> : <Hud />}
      <Passage ready={ready} />
      <StoryHost />
    </>
  )
}
