/** The knock of wood on wood, made on the spot, so that no sound has to be loaded. */
let context: AudioContext | null = null
let noise: AudioBuffer | null = null

/** Browsers keep a page silent until the first press. */
export function wake() {
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume().catch(() => {})
  } catch { /* no sound here */ }
}
function knock(c: AudioContext, at: number, pitch: number, loud: number) {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 0.05, c.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.006))
  }
  const hit = c.createBufferSource(), band = c.createBiquadFilter(), click = c.createGain()
  hit.buffer = noise; band.type = 'bandpass'; band.frequency.value = pitch * 6; band.Q.value = 1.1; click.gain.value = loud * 1.6
  hit.connect(band).connect(click).connect(c.destination); hit.start(at)
  const body = c.createOscillator(), fade = c.createGain()
  body.frequency.setValueAtTime(pitch * 1.25, at); body.frequency.exponentialRampToValueAtTime(pitch, at + 0.03)
  fade.gain.setValueAtTime(loud * 0.7, at); fade.gain.exponentialRampToValueAtTime(0.001, at + 0.11)
  body.connect(fade).connect(c.destination); body.start(at); body.stop(at + 0.13)
}
function tone(c: AudioContext, at: number, pitch: number, long: number, loud: number) {
  const o = c.createOscillator(), g = c.createGain()
  o.type = 'triangle'; o.frequency.value = pitch
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.015); g.gain.exponentialRampToValueAtTime(0.001, at + long)
  o.connect(g).connect(c.destination); o.start(at); o.stop(at + long + 0.02)
}
export type Sound = 'move' | 'take' | 'check' | 'over' | 'low'
export function play(sound: Sound) {
  const c = context
  if (c?.state !== 'running') return
  const t = c.currentTime + 0.005
  if (sound === 'move') knock(c, t, 210, 0.5)
  else if (sound === 'take') { knock(c, t, 260, 0.6); knock(c, t + 0.055, 170, 0.55) }
  else if (sound === 'check') { knock(c, t, 210, 0.5); tone(c, t + 0.05, 740, 0.22, 0.12) }
  else if (sound === 'low') { tone(c, t, 880, 0.12, 0.1); tone(c, t + 0.16, 880, 0.12, 0.1) }
  else { tone(c, t + 0.1, 392, 0.5, 0.12); tone(c, t + 0.24, 523, 0.7, 0.12) }
}
