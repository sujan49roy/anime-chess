import { useRef } from 'react'
import { useAwake, wokenBy } from '../audio/engine'
import { useSettings } from '../settings'
import { useStore } from '../store'
import './sound-button.css'

/**
 * Shows whether the game can be heard, and switches it. Browsers keep a page silent until the first press, and turning
 * the wheel is none, so until then it asks for one.
 */
export function SoundButton() {
  const sound = useSettings((s) => s.sound), awake = useAwake((s) => s.awake), landing = useStore((s) => s.phase === 'landing')
  // The press that wakes the sound must not switch it off as well.
  const woke = useRef(false), press = (e: { nativeEvent: Event }) => { woke.current = sound && (wokenBy(e.nativeEvent) || !useAwake.getState().awake) }
  const waits = sound && !awake, words = waits ? 'Turn on sound' : sound ? 'Sound is on' : 'Sound is off'
  return (
    <button className={`sound-button${landing ? '' : ' in-match'}${waits ? ' waits' : ''}${sound ? '' : ' off'}`} aria-label={words} aria-pressed={sound && awake} title={words}
      onPointerDown={press} onKeyDown={press} onClick={() => { if (woke.current) woke.current = false; else useSettings.setState({ sound: !sound }) }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12.500 19V5L7.500 9.500z" />{waits || !sound ? <path d="M16 9.500l5 5M21 9.500l-5 5" /> : <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" />}</svg>
      {landing && <b>{words}</b>}
    </button>
  )
}
