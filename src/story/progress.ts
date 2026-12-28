import { create } from 'zustand'
import type { Color } from '../game/rules'

/** What the story player shows right now. The director writes it and the buttons and subtitles read it. */
export interface Story {
  /** The whole story, the ending after a match, or nothing. */
  open: 'story' | 'ending' | null
  view: 'loading' | 'universe' | 'scene' | 'choice' | /** On the way to the planet of a king. */ 'flight' | 'white'
  /** Whose past the planets tell; before a side is chosen they tell what everyone knows. */ realm: Color | null
  /** The world that the camera is at; before the choice, 8 is the Crown. */ stop: number
  title: string; line: { who?: string; text: string; at: 'bottom' | 'top' | 'left' | 'right' | 'sky' | 'speech' } | null
  card: boolean; paused: boolean
  /** The player moves the camera on a planet. */ free: boolean
  /** The planet's story is over, and life on it goes on. */ ended: boolean
  failed: boolean
  /** The charge has begun: the match comes right after it. */ soon: boolean
  /** The side that waits to be confirmed. */ weighed: Color | null
  /** Whose side of the story the match is being played on. */ side: Color | null
  /** Who has just won: the opening screen still feels it. */ after: Color | null

  // Kept on this device
  /** Which planets have told their story: one bit for each. */ told: number
}
/** The bit of a planet: the first eight belong to everyone, then come King Edward's five and the Black King's five. */
export const bit = (realm: Color | null, stop: number) => 1 << ((realm === 'w' ? 8 : realm === 'b' ? 13 : 0) + stop)

const KEY = 'anime-chess:story'
const saved = (): Partial<Story> => {
  try {
    const { told, seen = 0 } = JSON.parse(localStorage.getItem(KEY) ?? '{}') // `seen` is from when the planets had an order
    return { told: (told ?? (1 << Math.min(8, Math.max(0, seen | 0))) - 1) & 0x3ffff }
  } catch { return {} }
}

export const useStory = create<Story>()(() => ({
  open: null, view: 'loading', realm: null, stop: 0, title: '', line: null, card: false, paused: false, free: false, ended: false, failed: false, soon: false, weighed: null, side: null, after: null,
  told: 0, ...saved(),
}))
useStory.subscribe((s, was) => { if (s.told !== was.told) try { localStorage.setItem(KEY, JSON.stringify({ told: s.told })) } catch { /* private mode */ } })
