import { useState, type CSSProperties } from 'react'
import { canTurnDown } from '../audio/score'
import { useSettings } from '../settings'

export function Switch({ label, on, change }: { label: string; on: boolean; change(on: boolean): void }) {
  return <button className="switch" role="switch" aria-checked={on} onClick={() => change(!on)}><span>{label}</span><i aria-hidden="true" /></button>
}
/** How loud something is. All the way to the right is the mix as it was made. */
function Loudness({ label, value, change }: { label: string; value: number; change(to: number): void }) {
  const full = Math.round(value * 100)
  return <label className="loudness"><span>{label}</span><input type="range" min="0" max="100" step="5" value={full} aria-valuetext={full ? `${full}%` : 'Off'} style={{ '--full': `${full}%` } as CSSProperties} onChange={(e) => change(+e.target.value / 100)} /></label>
}
/** The music and everything else that is heard, each on its own. Where a phone lets no page set how loud its music is, that one is only switched. */
export function SoundMix() {
  const { sound, music, effects } = useSettings(), [turns] = useState(canTurnDown)
  /** Turning one of them up while all sound is off brings back that one alone. */
  const hear = (to: { music?: number; effects?: number }) => useSettings.setState(sound ? to : { music: 0, effects: 0, ...to, sound: true })
  return <>
    {turns ? <Loudness label="Music" value={sound ? music : 0} change={(music) => hear({ music })} /> : <Switch label="Music" on={sound && music > 0} change={(on) => hear({ music: on ? 1 : 0 })} />}
    <Loudness label="Sound effects" value={sound ? effects : 0} change={(effects) => hear({ effects })} />
  </>
}
